import { createHmac } from 'node:crypto';
import test, { after } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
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
  assert.equal((await ben.emit('room:kick', { userId: cy.id })).error, 'Only the host and room admins can do this');
  await ana.emit('room:hostMute', { userId: ben.id, muted: true });
  assert.match((await ben.emit('room:mic', { muted: false })).error, /muted by the host/);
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
  assert.deepEqual((await ivo.get('/rooms/mine')).body.following.map((r) => r.id), []);
  assert.equal((await ids('sort=new'))[0], open);
  assert.deepEqual((await ivo.get('/home')).body.friends, []);
  await ivo.post(`/users/${hana.id}/follow`);
  assert.deepEqual((await ivo.get('/rooms/mine')).body.following.map((r) => r.id), [open, locked]);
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
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name: 'Newt' }), form = { name: 'Newt', avatar: 'c:meera', birthdate: '1995-01-01', gender: 'male' };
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
  assert.equal((await ana.get('/me')).body.avatar, 'c:meera');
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

test('home: recent, joined and following rooms, sorting and heat', async () => {
  const [hal, ivy, joe] = [await person('Hal'), await person('Ivy'), await person('Joe')];
  assert.equal((await hal.post('/rooms', { title: 'x'.repeat(25) })).status, 400);
  assert.equal((await hal.post('/rooms', { title: 'Tea', rules: 'x'.repeat(101) })).status, 400);
  assert.equal((await hal.post('/rooms', { title: 'Tea', theme: 'nope' })).status, 400);
  const tea = (await hal.post('/rooms', { title: 'Tea house', rules: 'Be kind', country: 'Iceland', theme: 'dusk' })).body.id;
  const den = (await joe.post('/rooms', { title: 'Den' })).body.id;
  await hal.emit('room:join', { roomId: tea }); await joe.emit('room:join', { roomId: den });
  const seen = await ivy.emit('room:join', { roomId: tea });
  assert.deepEqual([seen.data.member, seen.data.state.rules, seen.data.state.theme, seen.data.state.level], [false, 'Be kind', 'dusk', 1]);
  assert.equal((await hal.emit('room:member')).ok, false, 'hosts can’t join their own room');
  assert.equal((await ivy.emit('room:member')).data.member, true);

  const ids = (l) => l.map((r) => r.id), heat = async () => (await joe.get('/rooms?country=Iceland')).body[0].heat;
  assert.deepEqual(ids((await joe.get('/rooms?country=Iceland')).body), [tea]);
  const before = await heat();
  await ivy.emit('room:chat', { text: 'hi' }); await ivy.emit('room:chat', { text: 'hi again' });
  assert.equal(await heat() - before, 2, 'one person chatting fast counts once');
  move(ivy.id, 'diamonds', 2000, 'test');
  await ivy.emit('room:gift', { toId: hal.id, giftId: 'car', qty: 1 });
  assert.equal(await heat(), before + 502);
  assert.equal((await joe.get('/rooms')).body.find((r) => r.id === tea).level, 2);
  run('UPDATE gifts SET created_at = created_at - 432e5 WHERE room_id = ?', tea);
  await ivy.emit('room:gift', { toId: hal.id, giftId: 'rose', qty: 1 });
  assert.ok(Math.abs(await heat() - (before + 2 + 250 + 10)) <= 1, 'gifts fade');
  const at = (l, id) => ids(l).indexOf(id);
  const fresh = (await ivy.get('/rooms?sort=new')).body, best = (await ivy.get('/rooms?sort=top')).body;
  assert.ok(at(fresh, den) < at(fresh, tea) && at(best, tea) < at(best, den));

  await ivy.emit('room:leave'); await ivy.post(`/users/${joe.id}/follow`);
  const m = (await ivy.get('/rooms/mine')).body;
  assert.deepEqual([ids(m.own), ids(m.recent), ids(m.joined), ids(m.following)], [[], [tea], [tea], [den]]);
  assert.ok(ids((await ivy.get('/rooms/suggested')).body).includes(den));
  assert.deepEqual(ids((await hal.get('/rooms/mine')).body.own), [tea]);
  assert.equal((await hal.get('/rooms/mine')).body.recent.length, 0, 'your own room is not a visit');

  // Older rooms may have longer names.
  run('UPDATE rooms SET title = ? WHERE id = ?', 'A name from before the limit was set', tea);
  assert.ok((await hal.emit('room:settings', { title: 'A name from before the limit was set', rules: 'New rules' })).ok);
  assert.equal((await hal.emit('room:settings', { title: 'Another name that is far too long' })).ok, false);
  assert.equal(one('SELECT rules FROM rooms WHERE id = ?', tea).rules, 'New rules');

  await ivy.post('/reports', { type: 'room', id: tea, reason: 'Spam' });
  const rep = (await admin.get('/admin/reports')).body.find((x) => x.type === 'room' && x.targetId === tea);
  assert.match(rep.content, /New rules/);
  await admin.post(`/admin/reports/${rep.id}`, { clean: true });
  assert.deepEqual(one("SELECT rules, title LIKE 'Room %' AS plain, closed FROM rooms WHERE id = ?", tea), { rules: '', plain: 1, closed: 0 });
  await hal.emit('room:close');
  assert.equal((await ivy.get('/rooms/mine')).body.joined.length, 0);
  await joe.emit('room:close'); hal.close(); ivy.close(); joe.close();
});

test('friends, World, search and blocks', async () => {
  const [kai, lou, mia] = [await person('Kai Search'), await person('Lou Search'), await person('Mia Search')];
  for (const p of [kai, lou, mia]) run("UPDATE users SET country = 'Fiji' WHERE id = ?", p.id);
  await kai.post(`/users/${lou.id}/follow`);
  const friends = async (p) => (await p.get(`/users/${p.id}`)).body.friends;
  assert.equal(await friends(kai), 0);
  await lou.post(`/users/${kai.id}/follow`);
  assert.deepEqual([await friends(kai), await friends(lou)], [1, 1]);
  assert.deepEqual((await kai.get(`/users/${kai.id}/friends`)).body.map((u) => u.id), [lou.id]);
  assert.equal((await kai.get(`/users/${kai.id}/secrets`)).status, 404);

  move(kai.id, 'diamonds', 9000, 'test');
  const play = async (extra, gift) => {
    const id = (await kai.post('/rooms', { title: 'Fiji nights', ...extra })).body.id;
    await kai.emit('room:join', { roomId: id }); await lou.emit('room:join', { roomId: id, password: extra.password });
    await kai.emit('room:gift', { toId: lou.id, giftId: gift, qty: 1 });
    return id;
  };
  const open = await play({}, 'castle'), shut = await play({ password: 'pw' }, 'rocket');
  const w = (await mia.get('/world?country=Fiji')).body;
  assert.deepEqual(w.people.map((x) => [x.user.id, x.score]), [[kai.id, 6000]]);
  const mineOnly = (l) => l.filter((h) => h.from.id === kai.id).map((h) => [h.roomId, h.gift]);
  assert.deepEqual(mineOnly(w.highlights), [[open, 'castle']], 'gifts in locked rooms stay private');
  assert.ok(!(await mia.get('/rooms/suggested')).body.some((r) => r.id === shut));

  const find = async (p, q) => { const { body } = await p.get(`/search?q=${encodeURIComponent(q)}`); return [body.people.map((x) => x.id), body.rooms.map((x) => x.id)]; };
  assert.deepEqual(await find(mia, kai.eluId), [[kai.id], []]);
  assert.deepEqual(await find(mia, one('SELECT code FROM rooms WHERE id = ?', open).code), [[], [open]], 'a room ID finds an empty room');
  assert.deepEqual(await find(mia, '%'), [[], []]);
  await kai.post(`/users/${mia.id}/block`);
  assert.deepEqual(await find(mia, 'Kai Search'), [[], []]);
  const hid = (await mia.get('/world?country=Fiji')).body;
  assert.deepEqual([hid.people.length, mineOnly(hid.highlights).length], [0, 0]);
  await kai.emit('room:close'); kai.close(); lou.close(); mia.close();
});

test('a database from the first release still opens', () => {
  const dir = mkdtempSync(join(tmpdir(), 'elu-')), path = join(dir, 'old.db'), old = new Database(path);
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, auth_uid TEXT NOT NULL UNIQUE, elu_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '🙂', gift_sent INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE rooms (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, category TEXT NOT NULL, emoji TEXT NOT NULL, host_id INTEGER NOT NULL, password TEXT, closed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE gifts (id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, room_id INTEGER, cost INTEGER NOT NULL, created_at INTEGER NOT NULL);
    INSERT INTO users (id, auth_uid, elu_id, name) VALUES (1, 'a', '1', 'Old'); INSERT INTO rooms VALUES (1, '123456', 'A long room name from the first release', 'chat', 'x', 1, NULL, 0, 1); INSERT INTO gifts VALUES (1, 1, 1, 1, 50, 1);
    CREATE TABLE owned_items (user_id INTEGER NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY (user_id, item_id)); INSERT INTO owned_items VALUES (1, 'frame-gold');`);
  old.close();
  const code = `const { one } = await import(${JSON.stringify(new URL('../src/db.js', import.meta.url).href)}); await import(${JSON.stringify(new URL('../src/db.js?again', import.meta.url).href)});
    console.log(JSON.stringify([one('SELECT title, rules, theme, country FROM rooms'), one('SELECT gift, qty, cost FROM gifts'), one('SELECT * FROM owned_items'), one('SELECT vip2_until, entry FROM users')]));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, DB_PATH: path }, encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) }));
  assert.deepEqual(out, [{ title: 'A long room name from the first release', rules: '', theme: '', country: '' }, { gift: '', qty: 1, cost: 50 }, { user_id: 1, item_id: 'frame-gold', until: 0 }, { vip2_until: 0, entry: null }]);
  rmSync(dir, { recursive: true });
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

test('room music: the host and people on seats choose it, and late guests get the same start', async () => {
  const dj = ana, fan = cy, late = admin;
  const { body: { id } } = await dj.post('/rooms', { title: 'Tunes', category: 'music', emoji: '🎵' });
  const enter = async (p) => (await p.emit('room:join', { roomId: id })).data.state.music;
  assert.equal(await enter(dj), null); await enter(fan);
  assert.match((await fan.emit('room:music', { track: 'lofi' })).error, /Take a seat/);
  assert.match((await dj.emit('room:music', { track: 'nope' })).error, /Pick a kind/);
  assert.equal((await dj.emit('room:music', { track: 'lofi' })).ok, true);
  const first = await enter(late);
  assert.equal(first.track, 'lofi'); assert.ok(first.by); assert.ok(Math.abs(Date.now() - first.at) < 5000);
  await fan.emit('room:sit', { seat: 2 }); await fan.emit('room:music', { track: 'party' });
  assert.equal((await enter(late)).track, 'party');
  await fan.emit('room:music', { track: null });
  assert.equal(await enter(late), null);
});
