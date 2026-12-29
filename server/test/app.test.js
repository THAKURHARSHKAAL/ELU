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

test('home: country, new and following lists, and friends in rooms', async () => {
  const hana = await person('Hana'), ivo = await person('Ivo');
  await call(hana.token, 'PUT', '/me', { name: 'Hana', avatar: '🦊', country: 'Japan' });
  const open = (await hana.post('/rooms', { title: 'Tokyo night', category: 'music', emoji: '🎵' })).body.id;
  const locked = (await hana.post('/rooms', { title: 'Private', category: 'chat', emoji: '🎵', password: 'x' })).body.id;
  await hana.emit('room:join', { roomId: open });
  const ids = async (q) => (await ivo.get(`/rooms?${q}`)).body.map((r) => r.id);
  assert.deepEqual(await ids('country=Japan'), [open]);
  assert.deepEqual(await ids('country=Brazil'), []);
  assert.deepEqual(await ids('following=1'), []);
  assert.equal((await ids('sort=new'))[0], open);
  assert.deepEqual((await ivo.get('/home')).body.friends, []);
  await ivo.post(`/users/${hana.id}/follow`);
  assert.deepEqual(await ids('following=1'), [open]);
  const h = (await ivo.get('/home')).body;
  assert.deepEqual(h.friends.map((f) => [f.user.id, f.roomId]), [[hana.id, open]]);
  assert.ok(h.countries.includes('Japan'));
  await hana.emit('room:join', { roomId: locked });
  assert.deepEqual((await ivo.get('/home')).body.friends, [], 'a locked room is not given away');
  hana.close(); ivo.close();
});

test('profile: username, profession, link and the paid verified badge', async () => {
  const pia = await person('Pia'), quin = await person('Quin');
  const save = (p, b) => call(p.token, 'PUT', '/me', { name: 'X', avatar: '🦊', ...b });
  const ok = await save(pia, { handle: 'Pia.Sings', profession: 'Singer', link: 'example.com/pia', cover: 'sunset' });
  assert.deepEqual([ok.body.handle, ok.body.profession, ok.body.link, ok.body.cover], ['pia.sings', 'Singer', 'https://example.com/pia', 'sunset']);
  assert.equal((await save(pia, {})).body.handle, 'pia.sings', 'fields left out stay as they were');
  assert.equal((await save(quin, { handle: 'pia.sings' })).status, 400, 'taken');
  for (const handle of ['a', 'has space', 'elu_support', 'admin', 'x..y']) assert.equal((await save(quin, { handle })).status, 400, handle);
  for (const link of ['javascript:alert(1)', 'ftp://example.com', 'nonsense', 'https://bank.com@evil.com']) assert.equal((await save(quin, { link })).status, 400, link);
  assert.equal((await quin.get('/users?q=@pia.sings')).body[0].id, pia.id);

  assert.equal((await save(pia, { avatar: 'c:nova' })).status, 403, 'premium character needs the badge');
  assert.equal((await pia.post('/store/buy', { id: 'verified30' })).status, 402);
  move(pia.id, 'diamonds', 2000, 'admin');
  const buy = await pia.post('/store/buy', { id: 'verified30' });
  assert.deepEqual([buy.body.verified, buy.body.diamonds], [true, 1100]);
  assert.equal((await quin.get(`/users/${pia.id}`)).body.verified, true);
  assert.equal((await save(pia, { avatar: 'c:nova' })).status, 200);
  await admin.post(`/admin/users/${pia.id}`, { verifyBlocked: true });
  assert.equal((await quin.get(`/users/${pia.id}`)).body.verified, false);
  assert.equal((await pia.post('/store/buy', { id: 'verified30' })).status, 403);
  assert.equal(pia.bal().diamonds, 1100, 'a refused purchase costs nothing');
  pia.close(); quin.close();
});

test('sign-up: gender and invitation code', async () => {
  const host = await person('Inviter');
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name: 'Newt' }), form = { name: 'Newt', avatar: 'c:miko', birthdate: '1995-01-01', gender: 'male' };
  assert.equal((await call(token, 'PUT', '/me', { ...form, inviteCode: '0000000' })).status, 400);
  assert.equal((await call(token, 'GET', '/me')).body.onboarded, false, 'a wrong code changes nothing');
  const before = host.bal().coins, { body } = await call(token, 'PUT', '/me', { ...form, inviteCode: host.eluId });
  assert.deepEqual([body.gender, body.coins, host.bal().coins - before], ['male', 1200, 200]);
  await call(token, 'PUT', '/me', { ...form, inviteCode: host.eluId });
  assert.equal(host.bal().coins - before, 200, 'only once');
  host.close();
});

test('photos: only your own real JPEGs, and admins can remove them', async () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]).toString('base64');
  assert.equal((await ana.post('/photos', { data: Buffer.from('<script>alert(1)</script>').toString('base64') })).status, 400);
  const { id } = (await ana.post('/photos', { data: jpg })).body;
  const img = await fetch(`${base}/img/${id}`);
  assert.deepEqual([img.status, img.headers.get('content-type'), (await img.arrayBuffer()).byteLength], [200, 'image/jpeg', 204]);
  const wear = (p) => call(p.token, 'PUT', '/me', { name: 'N', avatar: `p:${id}` });
  assert.equal((await wear(ben)).status, 400);
  assert.equal((await wear(ana)).body.avatar, `p:${id}`);
  assert.equal((await ben.post('/rooms', { title: 'T', category: 'chat', emoji: '🎵', photo: id })).status, 400);
  await admin.post(`/admin/users/${ana.id}`, { removePhotos: true });
  assert.equal((await fetch(`${base}/img/${id}`)).status, 404);
  assert.equal((await ana.get('/me')).body.avatar, 'c:miko');
});

test('families, couples and room heat', async () => {
  const [lea, max, zed] = [await person('Lea'), await person('Max'), await person('Zed')];
  const { id } = (await lea.post('/family/create', { name: 'Stars', emoji: '⭐' })).body;
  assert.equal(lea.bal().coins, 500);
  assert.equal((await max.post('/family/create', { name: 'stars', emoji: '⭐' })).status, 400, 'names are unique');
  assert.equal(max.bal().coins, 1000);
  await max.post(`/family/${id}/join`);
  assert.equal((await max.get('/me')).body.family, null, 'waits for the leader');
  assert.equal((await zed.post(`/family/${id}/member`, { userId: max.id, accept: true })).status, 403);
  await lea.post(`/family/${id}/member`, { userId: max.id, accept: true });
  assert.equal((await max.get('/me')).body.family.name, 'Stars');

  await lea.post('/cp/ask', { userId: max.id });
  const ask = (await max.get('/cp/home')).body.received[0];
  assert.equal((await zed.post('/cp/answer', { id: ask.id, yes: true })).status, 404);
  assert.equal((await lea.post('/cp/answer', { id: ask.id, yes: true })).status, 404, 'you can’t accept for them');
  await max.post('/cp/answer', { id: ask.id, yes: true });
  assert.equal((await zed.post('/cp/ask', { userId: max.id })).status, 400, 'already taken');

  move(lea.id, 'diamonds', 500, 'admin');
  const room = (await lea.post('/rooms', { title: 'Hot room', category: 'chat', emoji: '🔥' })).body.id;
  await lea.emit('room:join', { roomId: room }); await max.emit('room:join', { roomId: room });
  assert.ok((await lea.emit('room:gift', { toId: max.id, giftId: 'ring', qty: 1 })).ok);
  assert.equal((await zed.get('/rooms')).body.find((r) => r.id === room).heat, 120);
  assert.equal((await zed.get('/rooms?sort=top')).body[0].id, room);
  assert.equal((await lea.get('/cp/home')).body.mine.points, 100);
  assert.equal((await zed.get(`/family/${id}/info`)).body.points, 100);
  assert.equal((await zed.get('/home')).body.families[0].name, 'Stars');

  await lea.post('/family/leave');
  assert.equal((await max.get('/family/mine')).body.family.ownerId, max.id, 'the family passes on');
  await max.post('/family/leave');
  assert.equal((await zed.get(`/family/${id}/info`)).status, 404);
  await max.post('/cp/end');
  assert.equal((await lea.get('/cp/home')).body.mine, null);
  lea.close(); max.close(); zed.close();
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
