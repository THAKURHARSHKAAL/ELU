import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3199'; process.env.NODE_ENV = 'test';
process.env.STRIPE_SECRET_KEY = 'sk_test_x'; process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
await import('../src/index.js');
const { db, one, run } = await import('../src/db.js');
const { move } = await import('../src/wallet.js');
const { default: Stripe } = await import('stripe');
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

test('stripe webhook credits once, rejects forgeries, and refunds claw back', async () => {
  run("INSERT INTO orders (id,user_id,pack_id,diamonds,price,currency,provider,created_at) VALUES ('o1',?,'p1',100,99,'usd','stripe',0)", ana.id);
  const stripe = new Stripe('sk_test_x');
  const hook = async (type, object, secret = 'whsec_test') => {
    const payload = JSON.stringify({ id: 'evt', object: 'event', type, data: { object } });
    return (await fetch(`${base}/pay/stripe-webhook`, { method: 'POST', body: payload, headers: { 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret }) } })).status;
  };
  const paid = { client_reference_id: 'o1', payment_status: 'paid', payment_intent: 'pi_1' };
  assert.equal(await hook('checkout.session.completed', paid, 'whsec_wrong'), 400);
  assert.equal(ana.bal().diamonds, 0);
  await hook('checkout.session.completed', paid); await hook('checkout.session.completed', paid);
  assert.equal(ana.bal().diamonds, 100);
  await hook('charge.refunded', { payment_intent: 'pi_1', refunded: true });
  assert.equal(ana.bal().diamonds, 0);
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
  assert.equal((await ben.post('/wallet/withdraw', { beans: 100, method: 'UPI', account: 'x' })).status, 400);
  assert.equal((await ben.post('/wallet/withdraw', { beans: 3000, method: 'UPI', account: 'ben@bank' })).status, 200);
  assert.equal(ben.bal().beans, 100);
  assert.equal((await ben.get('/admin/withdrawals')).status, 404);
  const [w] = (await admin.get('/admin/withdrawals')).body;
  assert.equal(w.cents, 1500);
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
