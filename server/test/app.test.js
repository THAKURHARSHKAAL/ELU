import { createHmac } from 'node:crypto';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3199'; process.env.NODE_ENV = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_x'; process.env.RAZORPAY_KEY_SECRET = 'key_secret'; process.env.RAZORPAY_WEBHOOK_SECRET = 'hook_secret';
// Stand-in for Razorpay's API; every other request is real.
const realFetch = globalThis.fetch, rzp = { orders: [], payments: {} };
globalThis.fetch = async (url, o) => {
  if (!String(url).startsWith('https://api.razorpay.com/v1')) return realFetch(url, o);
  assert.equal(o.headers.Authorization, `Basic ${btoa('rzp_test_x:key_secret')}`);
  if (url.endsWith('/orders')) { const b = JSON.parse(o.body); rzp.orders.push(b); return Response.json({ id: `order_${rzp.orders.length}`, ...b }); }
  return Response.json(rzp.payments[url.split('/').pop()]);
};
await import('../src/index.js');
const { db, one, run } = await import('../src/db.js');
const { move } = await import('../src/wallet.js');
await sleep(200);
const base = 'http://localhost:3199/api';
after(() => setTimeout(() => process.exit(), 50));

const call = async (token, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name });
  const { body: me } = await call(token, 'PUT', '/me', { name, avatar: '🦊', birthdate: '1995-01-01' });
  const s = io('http://localhost:3199', { auth: { token }, transports: ['websocket'] });
  await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  const seen = {}; s.onAny((e, d) => { seen[e] = d; });
  return { id: me.id, eluId: me.eluId, token, s, seen, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}),
    emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)), close: () => s.close(), bal: () => one('SELECT diamonds, beans, coins, stock FROM users WHERE id = ?', me.id) };
}
const ana = await person('Ana'), ben = await person('Ben'), cy = await person('Cy'), admin = await person('admin');

test('under-18s and unfinished profiles are refused', async () => {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name: 'Kid' });
  assert.equal((await call(token, 'GET', '/rooms')).status, 403);
  assert.equal((await call(token, 'PUT', '/me', { name: 'Kid', avatar: '🙂', birthdate: '2015-01-01' })).status, 403);
  assert.equal((await call('garbage', 'GET', '/me')).status, 401);
});

const sign = (secret, data) => createHmac('sha256', secret).update(data).digest('hex');
const hook = async (event, payment, secret = 'hook_secret') => {
  const body = JSON.stringify({ event, payload: { payment: { entity: payment } } });
  return (await fetch(`${base}/pay/razorpay-webhook`, { method: 'POST', body, headers: { 'x-razorpay-signature': sign(secret, body) } })).status;
};
test('razorpay: pays in rupees, credits once, rejects forgeries, refunds claw back', async () => {
  const { body } = await ana.post('/pay/checkout', { packId: 'p1' });
  const order = body.razorpay.order_id;
  assert.deepEqual([rzp.orders[0].amount, rzp.orders[0].currency, body.razorpay.key], [8900, 'INR', 'rzp_test_x']);
  assert.ok(!JSON.stringify(body).includes('key_secret'));
  const pay = { id: 'pay_1', order_id: order, amount: 8900, currency: 'INR', status: 'authorized' };
  rzp.payments.pay_1 = pay;
  const good = { orderId: order, paymentId: 'pay_1', signature: sign('key_secret', `${order}|pay_1`) };
  assert.equal((await ana.post('/pay/confirm', { ...good, signature: sign('wrong', `${order}|pay_1`) })).status, 400);
  assert.equal((await ben.post('/pay/confirm', good)).status, 400, 'someone else’s order');
  assert.equal((await ana.post('/pay/confirm', good)).body.paid, false, 'not captured yet');
  assert.equal(await hook('payment.captured', pay, 'wrong'), 400);
  assert.equal(await hook('payment.captured', { ...pay, amount: 100 }), 200);
  assert.equal(ana.bal().diamonds, 0);
  pay.status = 'captured';
  assert.equal((await ana.post('/pay/confirm', good)).body.paid, true);
  await hook('payment.captured', pay); await ana.post('/pay/confirm', good);
  assert.equal(ana.bal().diamonds, 100);
  await hook('refund.processed', { ...pay, amount_refunded: 4000 });
  assert.equal(ana.bal().diamonds, 100, 'partial refund keeps the diamonds');
  await hook('refund.processed', { ...pay, amount_refunded: 8900 }); await hook('payment.captured', pay);
  assert.equal(ana.bal().diamonds, 0);
});
test('razorpay: the webhook alone is enough if the app was closed, and disputes reverse it', async () => {
  const order = (await cy.post('/pay/checkout', { packId: 'p2' })).body.razorpay.order_id, pay = { id: 'pay_2', order_id: order, amount: 44900, currency: 'INR' };
  await hook('payment.captured', pay);
  assert.equal(cy.bal().diamonds, 520);
  await hook('payment.dispute.created', pay);
  assert.equal(cy.bal().diamonds, 0);
});

let roomId;
test('rooms: password, seats, host controls and kick', async () => {
  roomId = (await ana.post('/rooms', { title: 'Chai time', category: 'chat', emoji: '☕', password: 'abc' })).body.id;
  assert.ok((await ana.emit('room:join', { roomId })).ok);
  assert.equal((await ben.emit('room:join', { roomId })).error, 'PASSWORD_REQUIRED');
  assert.equal((await ben.emit('room:join', { roomId, password: 'no' })).error, 'Wrong password');
  assert.ok((await ben.emit('room:join', { roomId, password: 'abc' })).ok);
  await cy.emit('room:join', { roomId, password: 'abc' });
  assert.match((await ben.emit('room:sit', { seat: 0 })).error, /host/);
  assert.ok((await ben.emit('room:sit', { seat: 1 })).ok);
  assert.match((await cy.emit('room:sit', { seat: 1 })).error, /already/);
  assert.match((await cy.emit('room:mic', { muted: false })).error, /seat/);
  assert.equal((await ben.emit('room:kick', { userId: cy.id })).error, 'Only the host can do this');
  await ana.emit('room:hostMute', { userId: ben.id, muted: true });
  assert.match((await ben.emit('room:mic', { muted: false })).error, /host muted/);
  await ana.emit('room:kick', { userId: cy.id });
  assert.match((await cy.emit('room:join', { roomId, password: 'abc' })).error, /removed you/);
});

test('gifts move money exactly and cannot overspend', async () => {
  const gift = (giftId, qty) => ana.emit('room:gift', { toId: ben.id, giftId, qty });
  assert.equal((await gift('ring', 1)).error, 'Not enough diamonds');
  move(ana.id, 'diamonds', 250, 'test');
  await ana.emit('room:pk', { start: true });
  const r = await Promise.all([gift('ring', 1), gift('ring', 1), gift('ring', 1)]);
  assert.equal(r.filter((x) => x.ok).length, 2);
  assert.equal((await gift('rose', -5)).ok, false);
  assert.deepEqual([ana.bal().diamonds, ben.bal().beans], [50, 100]);
  assert.equal(ana.seen['room:state'].pk.a, 200);
});

test('withdrawals hold beans, and rejection returns them once', async () => {
  move(ben.id, 'beans', 3000, 'test');
  assert.equal((await ben.post('/wallet/withdraw', { beans: 100, method: 'UPI', account: 'x@ybl' })).status, 400);
  assert.equal((await ben.post('/wallet/withdraw', { beans: 3000, method: 'UPI', account: 'not a upi id' })).status, 400);
  assert.equal((await ben.post('/wallet/withdraw', { beans: 3000, method: 'Bank transfer', account: 'Ben 12345' })).status, 400);
  assert.equal((await ben.post('/wallet/withdraw', { beans: 3000, method: 'UPI', account: 'ben@bank' })).status, 200);
  assert.equal(ben.bal().beans, 100);
  assert.equal((await ben.get('/admin/withdrawals')).status, 404);
  const [w] = (await admin.get('/admin/withdrawals')).body;
  assert.equal(w.paise, 120000);
  assert.equal((await admin.post(`/admin/withdrawals/${w.id}`, { paid: false })).status, 200);
  assert.equal((await admin.post(`/admin/withdrawals/${w.id}`, { paid: false })).status, 409);
  assert.equal(ben.bal().beans, 3100);
});

test('only approved sellers can transfer, and only from stock', async () => {
  assert.equal((await cy.post('/wallet/transfer', { eluId: ben.eluId, diamonds: 10 })).status, 403);
  await admin.post(`/admin/users/${cy.id}`, { role: 'seller', adjust: { currency: 'stock', amount: 500 } });
  assert.equal((await cy.post('/wallet/transfer', { eluId: ben.eluId, diamonds: 501 })).status, 402);
  assert.equal((await cy.post('/wallet/transfer', { eluId: ben.eluId, diamonds: -5 })).status, 400);
  assert.equal((await cy.post('/wallet/transfer', { eluId: ben.eluId, diamonds: 200 })).status, 200);
  assert.deepEqual([cy.bal().stock, ben.bal().diamonds], [300, 200]);
});

test('staked game: both pay, leaver loses, winner takes the pot', async () => {
  const id = (await ana.emit('game:create', { type: 'ludo', stake: 50, size: 2 })).data;
  assert.ok((await ben.emit('game:join', { id })).ok);
  assert.deepEqual([ana.bal().coins, ben.bal().coins], [950, 950]);
  await ben.emit('game:leave', { id });
  assert.deepEqual([ana.bal().coins, ben.bal().coins], [1050, 950]);
  assert.match((await ana.emit('game:act', { id, action: { type: 'roll' } })).error, /over/);
});

test('blocking stops messages both ways', async () => {
  assert.equal((await ana.post(`/chats/${ben.id}`, { text: 'hi' })).status, 200);
  await ben.post(`/users/${ana.id}/block`);
  assert.equal((await ana.post(`/chats/${ben.id}`, { text: 'hi' })).status, 403);
  assert.equal((await ben.post(`/chats/${ana.id}`, { text: 'hi' })).status, 403);
});

test('suspended users are cut off immediately', async () => {
  await admin.post(`/admin/users/${ben.id}`, { banned: true });
  assert.equal((await ben.get('/me')).status, 403);
  await sleep(50);
  assert.equal(ben.s.connected, false);
});

test('every balance equals the sum of its ledger', () => {
  for (const c of ['diamonds', 'beans', 'coins', 'stock']) {
    assert.deepEqual(db.prepare(`SELECT u.id FROM users u WHERE u.${c} != (SELECT COALESCE(SUM(delta),0) FROM ledger WHERE user_id = u.id AND currency = ?)`).all(c), []);
  }
});
