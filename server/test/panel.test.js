// Hash IDs, the admin panel, and databases from before them.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import Database from 'better-sqlite3';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3197'; process.env.NODE_ENV = 'test';
await import('../src/index.js');
(await import('../src/config.js')).economy.welcomeCoins = 0; // so the sums below are easy to read
const { db, one, run } = await import('../src/db.js');
const { move } = await import('../src/wallet.js');
await sleep(200);
const base = 'http://localhost:3197/api';
after(() => setTimeout(() => process.exit(), 50));

const call = async (token, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name });
  const { body: me } = await call(token, 'PUT', '/me', { name, avatar: '🦊', birthdate: '1995-01-01' });
  const s = io('http://localhost:3197', { auth: { token }, transports: ['websocket'] });
  await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  const seen = {}; s.onAny((e, d) => { seen[e] = d; });
  return { id: me.id, eluId: me.eluId, token, s, seen, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}),
    emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)), close: () => s.close(), bal: () => one('SELECT coins, stock FROM users WHERE id = ?', me.id) };
}

const DAY = 864e5, days = (t) => Math.round((t - Date.now()) / DAY);

test('hash IDs: unique, easy to type, and the old numbers still work', async () => {
  const { cleanId, newHashId } = await import('../src/ids.js');
  assert.match(newHashId(), /^[1-9][0-9]{7}$/);
  // Two in 5,000 can match by chance (about one run in seven), so accounts draw again until the ID is free.
  assert.ok(new Set(Array.from({ length: 5000 }, newHashId)).size > 4990);
  assert.equal(cleanId(' #4829-1057 '), '48291057');
  const ada = await person('Ada'), bo = await person('Bo');
  assert.match(ada.eluId, /^#[1-9][0-9]{7}$/);
  const old = one('SELECT elu_id AS id FROM users WHERE id = ?', ada.id).id;
  for (const q of [ada.eluId, ada.eluId.toLowerCase().slice(1), old]) assert.equal((await bo.get(`/search?q=${encodeURIComponent(q)}`)).body.people?.[0]?.id, ada.id, q);
  // Invitations take either kind.
  for (const [name, code] of [['Cam', ada.eluId], ['Dee', old]]) {
    const { body: { token } } = await call('', 'POST', '/auth/dev', { name });
    assert.equal((await call(token, 'PUT', '/me', { name, avatar: 'c:sana', birthdate: '1995-01-01', inviteCode: '#00000000' })).status, 400);
    assert.equal((await call(token, 'PUT', '/me', { name, avatar: 'c:sana', birthdate: '1995-01-01', inviteCode: code })).status, 200);
  }
  assert.equal(one('SELECT COUNT(*) AS n FROM users WHERE invited_by = ?', ada.id).n, 2);
});

test('an ID with letters from before becomes a number, once', async () => {
  const eva = await person('Eva');
  run('UPDATE users SET hash_id = ? WHERE id = ?', 'K7M2P9XQ', eva.id);
  const { numberIds } = await import('../src/db.js');
  numberIds();
  const id = () => one('SELECT hash_id AS id FROM users WHERE id = ?', eva.id).id, now = id();
  assert.match(now, /^[1-9][0-9]{7}$/);
  numberIds();
  assert.equal(id(), now);
});

test('admin panel: only for admins, on every route', async () => {
  const eve = await person('Eve');
  for (const [m, p] of [['GET', '/admin/stats'], ['GET', '/admin/users'], ['GET', `/admin/users/${eve.id}`], ['POST', `/admin/users/${eve.id}`], ['GET', '/admin/inventory'], ['POST', '/admin/inventory/frame-mint'], ['GET', '/admin/rooms'], ['POST', '/admin/rooms/1'], ['GET', '/admin/posts'], ['DELETE', '/admin/posts/1'], ['POST', '/admin/announce']])
    assert.equal((await call(eve.token, m, p, m === 'GET' ? undefined : { adjust: { currency: 'coins', amount: 5 }, text: 'hello', off: true, prices: {} })).status, 404, p);
  assert.equal(eve.bal().coins, 0);
});

test('admin panel: people, VIP, inventory, badge and pass', async () => {
  const boss = await person('admin'), fay = await person('Fay'), at = `/admin/users/${fay.id}`;
  const found = (await boss.get(`/admin/users?q=${encodeURIComponent(fay.eluId)}`)).body;
  assert.deepEqual([found.users.length, found.users[0].id, found.more], [1, fay.id, false]);
  const d = (await boss.get(at)).body;
  assert.ok(d.age >= 31 && d.birthdate === undefined && d.ledger.length === 1);
  // VIP: a higher level pauses the lower one, and removing it gives the time back.
  await boss.post(at, { vip: { level: 1, days: 30 } });
  let { body: v } = await boss.post(at, { vip: { level: 3, days: 10 } });
  assert.deepEqual([v.vip, days(v.vipUntils[2]), days(v.vipUntils[0])], [3, 10, 40]);
  v = (await boss.post(at, { vip: { level: 3, days: 0 } })).body;
  assert.deepEqual([v.vip, v.vipUntils[2], days(v.vipUntils[0])], [1, 0, 30]);
  assert.equal((await boss.post(at, { vip: { level: 2, days: 0 } })).status, 400);
  assert.equal((await boss.get('/admin/users?filter=vip')).body.users.some((u) => u.id === fay.id), true);
  // Inventory.
  v = (await boss.post(at, { give: { id: 'frame-star', days: 7 } })).body;
  assert.equal(days(v.items.find((x) => x.id === 'frame-star').until), 7);
  assert.equal((await fay.post('/store/wear', { kind: 'frame', id: 'frame-star' })).status, 200);
  v = (await boss.post(at, { take: 'frame-star' })).body;
  assert.deepEqual([v.items.length, v.wearing.frame, one('SELECT frame FROM users WHERE id = ?', fay.id).frame], [0, null, null]);
  assert.equal((await boss.post(at, { take: 'frame-star' })).status, 400);
  assert.equal((await boss.post(at, { give: { id: 'vip3', days: 7 } })).status, 400);
  await boss.post(at, { give: { id: 'frame-mint', days: 0 } });
  assert.match((await boss.post(at, { give: { id: 'frame-mint', days: 7 } })).body.error, /already/);
  // Badge and pass.
  assert.equal((await boss.post(at, { verifyDays: 5 })).body.verified, true);
  assert.equal((await boss.post(at, { verifyBlocked: true })).body.verified, false);
  assert.equal((await boss.post(at, { verifyDays: 5 })).status, 400);
  assert.equal((await boss.post(at, { passPlus: true })).body.pass.hasPlus, true);
  // Balances go through the ledger and never below zero.
  assert.equal((await boss.post(at, { adjust: { currency: 'coins', amount: 70 }, reason: 'Contest prize' })).body.coins, 70);
  assert.equal((await boss.post(at, { adjust: { currency: 'coins', amount: -71 } })).status, 402);
  v = (await boss.post(at, { message: 'Well done' })).body;
  assert.match(one('SELECT text FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 1', fay.id).text, /Well done/);
  assert.ok(v.log.some((l) => l.action.includes('Contest prize')) && v.ledger[0].kind === 'admin');
  assert.equal((await boss.post(at, { clearText: true })).body.name, 'ELU member');
});

test('admin panel: the store, rooms, posts and notices', async () => {
  const boss = await person('admin'), gus = await person('Gus');
  move(gus.id, 'coins', 1000, 'admin');
  assert.equal((await boss.post('/admin/inventory/frame-mint', { off: false, prices: { 0: 55 } })).status, 200);
  assert.equal((await gus.post('/store/buy', { id: 'frame-mint', price: 80 })).status, 409, 'an old price is refused');
  assert.equal((await gus.post('/store/buy', { id: 'frame-mint', price: 55 })).body.coins, 945);
  assert.equal((await boss.post('/admin/inventory/frame-gold', { off: true, prices: {} })).body.find((x) => x.id === 'frame-gold').off, true);
  assert.match((await gus.post('/store/buy', { id: 'frame-gold' })).body.error, /on sale/);
  for (const [id, b] of [['frame-vip1', { off: true, prices: {} }], ['frame-mint', { off: false, prices: { 7: 5 } }], ['frame-mint', { off: false, prices: { 0: 0 } }]]) assert.equal((await boss.post(`/admin/inventory/${id}`, b)).status, 400, id);
  // The change is still there after a restart.
  const { loadStore } = await import('../src/panel.js'), { itemOf } = await import('../src/catalog.js');
  itemOf('frame-mint').plans[0].price = 1; loadStore();
  assert.equal(itemOf('frame-mint').plans[0].price, 55);
  const { body: made } = await gus.post('/rooms', { title: 'Quiet corner', category: 'chat', emoji: '🌙' });
  await gus.emit('room:join', { roomId: made.id });
  assert.equal((await boss.get('/admin/rooms')).body.find((r) => r.id === made.id).live, 1);
  await boss.post(`/admin/rooms/${made.id}`, { close: true });
  assert.equal(one('SELECT closed FROM rooms WHERE id = ?', made.id).closed, 1);
  await gus.post('/moments', { text: 'Hello all' });
  const [post] = (await boss.get('/admin/posts')).body;
  assert.equal(post.text, 'Hello all');
  assert.equal((await call(boss.token, 'DELETE', `/admin/posts/${post.id}`)).status, 200);
  assert.equal((await boss.get('/admin/posts')).body.some((p) => p.id === post.id), false);
  const { body: { sent } } = await boss.post('/admin/announce', { text: 'New rooms tonight' });
  assert.equal(sent, one('SELECT COUNT(*) AS n FROM users WHERE onboarded = 1 AND deleted = 0 AND banned = 0').n);
});

test('a database from before hash IDs gets them, and cartoon avatars become people', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), { execFileSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'elu-')), file = join(dir, 'old.db'), old = new Database(file);
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, auth_uid TEXT NOT NULL UNIQUE, elu_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '🙂', gift_sent INTEGER NOT NULL DEFAULT 0, vip_until INTEGER NOT NULL DEFAULT 0, frame TEXT, created_at INTEGER NOT NULL);
    INSERT INTO users (auth_uid, elu_id, avatar, created_at) VALUES ('a', '1234567', 'c:draco', 1), ('b', '7654321', 'c:nova', 1), ('c', '1111111', '🦊', 1);
    CREATE TABLE admin_log (id INTEGER PRIMARY KEY, admin_id INTEGER NOT NULL, action TEXT NOT NULL, created_at INTEGER NOT NULL);`);
  old.close();
  for (let i = 0; i < 2; i++) execFileSync(process.execPath, ['--input-type=module', '-e', "await import('./src/db.js')"], { cwd: new URL('..', import.meta.url), env: { ...process.env, DB_PATH: file } });
  const now = new Database(file), rows = now.prepare('SELECT * FROM users ORDER BY id').all();
  now.close(); rmSync(dir, { recursive: true });
  assert.deepEqual(rows.map((u) => u.avatar), ['c:rayan', 'c:nova', '🦊']);
  assert.equal(new Set(rows.map((u) => u.hash_id)).size, 3);
  assert.deepEqual(rows.map((u) => u.elu_id), ['1234567', '7654321', '1111111']);
});

test('admin login: only admins get in, and they need no profile', async () => {
  const no = await call('', 'POST', '/auth/dev', { name: 'Sneaky', admin: true });
  assert.equal(no.status, 403);
  assert.equal(one("SELECT 1 FROM users WHERE auth_uid = 'dev:sneaky'"), undefined, 'no account is made');
  run("DELETE FROM users WHERE auth_uid = 'dev:admin' AND onboarded = 0");
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name: 'admin', admin: true });
  run("UPDATE users SET onboarded = 0 WHERE auth_uid = 'dev:admin'");
  assert.equal((await call(token, 'GET', '/admin/stats')).status, 200);
  assert.equal((await call(token, 'GET', '/rooms')).status, 403, 'the app itself still wants a profile');
  const ned = await person('Ned');
  assert.equal((await ned.get('/admin/stats')).status, 404);
  for (const p of ['/admin/orders', '/admin/families', '/admin/events']) assert.equal((await ned.get(p)).status, 404);

  run("INSERT INTO orders (id, user_id, pack_id, coins, price, currency, provider, provider_ref, status, created_at) VALUES ('o-paid', ?, 'p1', 100, 8900, 'INR', 'razorpay', 'order_1', 'paid', 1), ('o-wait', ?, 'p1', 100, 8900, 'INR', 'razorpay', 'order_2', 'pending', 2)", ned.id, ned.id);
  const sales = (await call(token, 'GET', '/admin/orders')).body;
  assert.ok(sales.some((o) => o.id === 'o-paid' && o.user.id === ned.id)); assert.ok(!sales.some((o) => o.id === 'o-wait'));

  run('UPDATE users SET coins = 500 WHERE id = ?', ned.id);
  const fam = (await ned.post('/family/create', { name: 'Ned Clan', emoji: '⭐' })).body.id, room = (await ned.post('/rooms', { title: 'Ned room', emoji: '🎵' })).body.id;
  const evs = (await ned.post('/events', { roomId: room, title: 'Ned party', about: '', at: Date.now() + 2 * 864e5 })).body;
  assert.ok((await call(token, 'GET', '/admin/families')).body.some((f) => f.id === fam && f.members === 1));
  assert.ok((await call(token, 'GET', '/admin/events')).body.some((e) => e.title === 'Ned party' && e.room === 'Ned room'));
  assert.equal((await call(token, 'DELETE', `/admin/families/${fam}`)).status, 200);
  assert.equal((await call(token, 'DELETE', `/admin/events/${evs[0].id}`)).status, 200);
  assert.equal((await ned.get('/family/mine')).body?.id, undefined);
  assert.deepEqual((await ned.get('/events')).body, []);
  ned.close();
});
