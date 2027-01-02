// One currency: buying coins through Google Play, turning old balances into coins, and games that never take a bet.
import { generateKeyPairSync, createVerify } from 'node:crypto';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';
import Database from 'better-sqlite3';

const dir = mkdtempSync(join(tmpdir(), 'elu-')), file = join(dir, 'elu.db');
// A database from before, with diamonds, beans and play coins.
const old = new Database(file);
old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, auth_uid TEXT NOT NULL UNIQUE, elu_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '🙂', bio TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', birthdate TEXT, onboarded INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'user', banned INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, diamonds INTEGER NOT NULL DEFAULT 0 CHECK (diamonds >= 0), beans INTEGER NOT NULL DEFAULT 0 CHECK (beans >= 0), coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0), stock INTEGER NOT NULL DEFAULT 0, gift_sent INTEGER NOT NULL DEFAULT 0, vip_until INTEGER NOT NULL DEFAULT 0, frame TEXT, last_daily TEXT, created_at INTEGER NOT NULL);
  CREATE TABLE ledger (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, currency TEXT NOT NULL, delta INTEGER NOT NULL, balance INTEGER NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
  CREATE TABLE orders (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, pack_id TEXT NOT NULL, diamonds INTEGER NOT NULL, price INTEGER NOT NULL, currency TEXT NOT NULL, provider TEXT NOT NULL, provider_ref TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL);
  CREATE TABLE withdrawals (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, beans INTEGER NOT NULL, paise INTEGER NOT NULL, method TEXT NOT NULL, account TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL);
  CREATE TABLE games (id TEXT PRIMARY KEY, type TEXT NOT NULL, stake INTEGER NOT NULL, players TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL);
  INSERT INTO users (id, auth_uid, elu_id, name, diamonds, beans, coins, created_at) VALUES (1, 'dev:old', 'AAAAAA', 'Old', 500, 40, 1050, 1);
  INSERT INTO ledger (user_id, currency, delta, balance, kind, created_at) VALUES (1, 'diamonds', 520, 520, 'purchase', 1), (1, 'diamonds', -20, 500, 'gift_sent', 1), (1, 'beans', 40, 40, 'gift_received', 1), (1, 'coins', 1050, 1050, 'welcome', 1);
  INSERT INTO orders VALUES ('o1', 1, 'p2', 520, 44900, 'INR', 'razorpay', 'order_old', 'paid', 1);
  INSERT INTO withdrawals VALUES (1, 1, 2000, 80000, 'UPI', 'a@b', 'pending', 1);
  INSERT INTO games VALUES ('g', 'ludo', 50, '[1]', 'playing', 1);`);
old.close();

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.DB_PATH = file; process.env.PORT = '3186'; process.env.NODE_ENV = 'test';
process.env.PLAY_SERVICE_ACCOUNT = JSON.stringify({ client_email: 'elu@example.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
// Stand-in for Google; every other request is real.
const realFetch = globalThis.fetch, g = { bought: {}, voided: [], logins: 0, consumed: [], down: false };
globalThis.fetch = async (url, o) => {
  const u = String(url);
  if (u.startsWith('https://oauth2.googleapis.com')) {
    const [head, body, sig] = o.body.get('assertion').split('.'); g.logins++;
    assert.ok(createVerify('RSA-SHA256').update(`${head}.${body}`).verify(publicKey, sig, 'base64url'));
    return Response.json({ access_token: 'tok', expires_in: 3600 });
  }
  if (!u.startsWith('https://androidpublisher.googleapis.com')) return realFetch(url, o);
  assert.equal(o.headers.Authorization, 'Bearer tok'); assert.ok(u.includes('/applications/com.elu.app/purchases/'));
  if (g.down) return new Response('no', { status: 500 });
  if (u.includes('/voidedpurchases')) return Response.json({ voidedPurchases: g.voided });
  const [, product, token, consume] = /products\/([^/]+)\/tokens\/([^:]+)(:consume)?$/.exec(u), p = g.bought[token];
  if (!p || p.product !== product) return new Response('no', { status: 404 });
  if (consume) { if (g.noConsume) return new Response('no', { status: 503 }); p.consumptionState = 1; g.consumed.push(token); return new Response(''); }
  return Response.json(p);
};
await import('../src/index.js');
const { all, one, run } = await import('../src/db.js'), { playRefunds } = await import('../src/payments.js'), { economy } = await import('../src/config.js');
await sleep(200);
after(() => { rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 50); });
const call = async (token, method, path, body) => { const r = await fetch(`http://localhost:3186/api${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name }), { body: me } = await call(token, 'PUT', '/me', { name, avatar: '🦊', birthdate: '1995-01-01' });
  const s = io('http://localhost:3186', { auth: { token }, transports: ['websocket'] }); await new Promise((ok) => s.on('connect', ok));
  return { id: me.id, first: me, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}), coins: () => one('SELECT coins FROM users WHERE id = ?', me.id).coins, emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)) };
}
const ana = await person('Ana'), ben = await person('Ben');

test('old diamonds, beans and play coins become coins once', () => {
  // (1050 + the 50 in a running game) / 10 + 500 diamonds + (40 + 2000 beans on their way out) / 2
  assert.equal(one('SELECT coins FROM users WHERE id = 1').coins, 110 + 500 + 1020);
  const cols = all("SELECT name FROM pragma_table_info('users')").map((c) => c.name); assert.ok(!cols.includes('diamonds') && !cols.includes('beans'));
  assert.deepEqual([one('SELECT status FROM withdrawals').status, one('SELECT coins FROM orders').coins, one('SELECT recharged FROM users WHERE id = 1').recharged], ['rejected', 520, 520]);
  assert.deepEqual(all("SELECT kind, delta FROM ledger WHERE user_id = 1 AND currency = 'coins'"), [{ kind: 'merged', delta: 1630 }]);
});

test('nobody can turn coins into money, and there is only one balance', async () => {
  assert.equal(ana.first.coins, 100); assert.ok(!('diamonds' in ana.first) && !('beans' in ana.first));
  for (const p of ['/wallet/withdraw', '/wallet/exchange']) assert.equal((await ana.post(p, { beans: 1, coins: 1 })).status, 404);
  const { economy: e } = (await ana.get('/config')).body; assert.ok(!('stakes' in e) && e.packs.every((p) => p.coins && p.play === `coins_${p.coins}`));
});

test('Google Play: coins come once, only for the buyer, and go back with the money', async () => {
  const mine = (await ana.get('/wallet')).body.playAccount, start = ana.coins();
  g.bought['token-ana-0001'] = { product: 'coins_520', purchaseState: 2, consumptionState: 0, obfuscatedExternalAccountId: mine };
  const buy = (p, productId = 'coins_520', token = 'token-ana-0001') => p.post('/pay/play', { productId, token });
  assert.deepEqual((await buy(ana)).body, { paid: false }); assert.equal(ana.coins(), start, 'still waiting for the cash');
  g.bought['token-ana-0001'].purchaseState = 0;
  assert.match((await buy(ben)).body.error, /another ELU account/); assert.match((await buy(ana, 'coins_12500')).body.error, /couldn’t confirm/);
  assert.match((await buy(ana, 'coins_999999')).body.error, /Unknown pack/); assert.match((await buy(ana, 'coins_520', 'made-up-token')).body.error, /couldn’t confirm/);
  g.down = true; assert.equal((await buy(ana)).status, 502); g.down = false; assert.equal(ana.coins(), start);
  g.noConsume = true; assert.deepEqual((await buy(ana)).body, { paid: true }); assert.deepEqual(g.consumed, []); g.noConsume = false;
  await Promise.all([buy(ana), buy(ana)]); assert.ok(g.consumed.includes('token-ana-0001')); assert.equal(ana.coins(), start + 520); assert.equal(g.logins, 1);
  const w = (await ana.get('/wallet')).body; assert.deepEqual(w.orders.map((o) => [o.coins, o.price, o.status, o.provider]), [[520, 44900, 'paid', 'play']]);
  assert.equal((await ana.get('/me')).body.vip, 1, 'the first purchase gift');
  g.voided = [{ purchaseToken: 'token-ana-0001' }, { purchaseToken: 'someone-else' }]; await playRefunds(); await playRefunds();
  assert.equal(ana.coins(), start); assert.equal((await ana.get('/wallet')).body.orders[0].status, 'refunded'); await buy(ana); assert.equal(ana.coins(), start, 'not again after a refund');
});

test('free prizes stop at the day’s limit, and bots pay nothing', async () => {
  const from = ana.coins();
  for (let i = 0; i < 7; i++) { const id = (await ana.emit('game:create', { type: 'ludo', size: 2 })).data; await ben.emit('game:join', { id }); await ben.emit('game:leave', { id }); }
  assert.equal(ana.coins() - from, economy.win.daily); assert.equal(one('SELECT COUNT(*) AS n FROM game_wins WHERE user_id = ?', ana.id).n, 7);
  assert.equal((await ben.get('/top/games/day')).body.list[0].user.name, 'Ana');
  const had = ben.coins(), id = (await ben.emit('game:create', { type: 'ludo', size: 2, practice: true })).data; await ben.emit('game:leave', { id }); assert.equal(ben.coins(), had);
});

test('Fruit Spin: a few free spins a day, and never for coins', async () => {
  let have = ben.coins();
  for (let i = economy.spin.free; i > 0; i--) { const r = (await ben.post('/games/spin', { bet: 500 })).body; have += r.win; assert.deepEqual([r.coins, r.left], [have, i - 1]); }
  assert.match((await ben.post('/games/spin')).body.error, /tomorrow/); assert.equal(ben.coins(), have);
  assert.equal(one("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'spin_win' AND delta < 0").n, 0);
});

test('every balance equals the sum of its ledger', () => {
  for (const u of all('SELECT id, coins FROM users')) assert.equal(one("SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND currency = 'coins'", u.id).n, u.coins);
});
