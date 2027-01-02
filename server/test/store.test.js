// The store, VIP, the ELU Pass and solo games.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3198'; process.env.NODE_ENV = 'test';
await import('../src/index.js');
(await import('../src/config.js')).economy.welcomeCoins = 0; // so the sums below are easy to read
const { db, one, run } = await import('../src/db.js');
const { coinsFor } = await import('../src/config.js');
const { move } = await import('../src/wallet.js');
await sleep(200);
const base = 'http://localhost:3198/api';
after(() => setTimeout(() => process.exit(), 50));

const call = async (token, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name });
  const { body: me } = await call(token, 'PUT', '/me', { name, avatar: '🦊', birthdate: '1995-01-01' });
  const s = io('http://localhost:3198', { auth: { token }, transports: ['websocket'] });
  await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  const seen = {}; s.onAny((e, d) => { seen[e] = d; });
  return { id: me.id, eluId: me.eluId, token, s, seen, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}),
    emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)), close: () => s.close(), bal: () => one('SELECT coins, stock FROM users WHERE id = ?', me.id) };
}

test('store: durations, gifts to friends, the shown price, and things that run out', async () => {
  const gil = await person('Gil'), hana = await person('Hana');
  move(gil.id, 'coins', 5000, 'admin');
  assert.match((await gil.post('/store/buy', { id: 'frame-petal', days: 7, price: 1 })).body.error, /price has changed/);
  assert.equal((await gil.post('/store/buy', { id: 'frame-petal', days: 8 })).status, 400);
  assert.match((await gil.post('/store/buy', { id: 'frame-pass' })).body.error, /on its own/);
  const { body: me } = await gil.post('/store/buy', { id: 'frame-petal', days: 7, price: 60 });
  assert.deepEqual([me.coins, me.frame], [4940, 'frame-petal']);
  await gil.post('/store/buy', { id: 'frame-petal', days: 7 });
  const until = one("SELECT until FROM owned_items WHERE user_id = ? AND item_id = 'frame-petal'", gil.id).until;
  assert.ok(Math.abs(until - Date.now() - 14 * 864e5) < 60_000);
  // A gift is paid by the giver, kept by the friend, and not put on for them.
  assert.equal((await gil.post('/store/buy', { id: 'bubble-candy', days: 30, toId: hana.id })).body.coins, 4760);
  assert.deepEqual([(await hana.get('/me')).body.items.map((x) => x.id), (await hana.get('/me')).body.bubble], [['bubble-candy'], null]);
  assert.match((await hana.get('/notifications')).body[0].text, /Gil gave you Candy for 30 days/);
  assert.equal((await hana.post('/store/wear', { id: 'bubble-candy' })).body.bubble, 'bubble-candy');
  assert.match((await hana.post('/store/wear', { id: 'frame-petal' })).body.error, /don’t own/);
  assert.match((await gil.post('/store/buy', { id: 'verified30', toId: hana.id })).body.error, /can’t be a gift/);
  await hana.post(`/users/${gil.id}/block`);
  assert.equal((await gil.post('/store/buy', { id: 'frame-mint', toId: hana.id })).status, 403);
  // Bought for good can't be bought twice.
  await gil.post('/store/buy', { id: 'frame-mint' });
  assert.match((await gil.post('/store/buy', { id: 'frame-mint' })).body.error, /already own/);
  await gil.post('/store/wear', { id: 'frame-petal' });
  run("UPDATE owned_items SET until = 1 WHERE item_id = 'frame-petal'");
  const { body: later } = await gil.get('/me');
  assert.deepEqual([later.frame, later.items.map((x) => x.id)], [null, ['frame-mint']]);
  assert.equal((await hana.post('/store/wear', { id: null, kind: 'bubble' })).body.bubble, null);
  gil.close(); hana.close();
});
test('VIP: levels bring their own things, and no paid days are lost', async () => {
  const ivy = await person('Ivy'), day = 864e5, left = (m) => m.vipUntils.slice(0, 3).map((t) => Math.max(0, Math.round((t - Date.now()) / day)));
  move(ivy.id, 'coins', 20000, 'admin');
  const one1 = (await ivy.post('/store/buy', { id: 'vip30' })).body;
  assert.deepEqual([one1.vip, one1.frame, one1.entry, left(one1)], [1, 'frame-vip1', null, [30, 0, 0]]);
  assert.match((await ivy.post('/store/wear', { id: 'entry-nova' })).body.error, /don’t own/);
  const three = (await ivy.post('/store/buy', { id: 'vip3', days: 30, price: 4000 })).body;
  assert.deepEqual([three.vip, three.frame, three.entry, three.bubble, left(three)], [3, 'frame-vip3', 'entry-nova', 'bubble-gold', [60, 0, 30]]);
  const two = (await ivy.post('/store/buy', { id: 'vip2', days: 30 })).body; // starts when level 3 ends
  assert.deepEqual([two.vip, left(two)], [3, [90, 60, 30]]);
  assert.equal((await ivy.post('/rooms', { title: 'Galaxy', theme: 'galaxy' })).status, 200);
  const { body: room } = await ivy.post('/rooms', { title: 'Galaxy two', theme: 'galaxy' });
  assert.equal((await ivy.emit('room:join', { roomId: room.id })).data.state.theme, 'galaxy');
  assert.equal(ivy.seen['room:message'].entry.id, 'entry-nova');
  run('UPDATE users SET vip3_until = 1, vip2_until = 1, vip_until = 1 WHERE id = ?', ivy.id);
  const { body: over } = await ivy.get('/me');
  assert.deepEqual([over.vip, over.frame, over.entry, over.bubble], [0, null, null, null]);
  assert.equal((await ivy.emit('room:join', { roomId: room.id })).data.state.theme, 'ocean');
  assert.match((await ivy.post('/rooms', { title: 'No', theme: 'galaxy' })).body.error, /store first/);
  ivy.close();
});
test('ELU Pass: daily limits, rewards once, and Plus pays out what was already reached', async () => {
  const { progress } = await import('../src/pass.js'), jo = await person('Jo');
  assert.equal((await jo.get('/pass')).body.points, 0);
  await jo.post('/me/daily'); await jo.post('/moments', { text: 'hi' }); await jo.post('/moments', { text: 'hi again' });
  assert.equal((await jo.get('/pass')).body.points, 30);
  progress(jo.id, 'game'); progress(jo.id, 'game'); progress(jo.id, 'game');
  const p = (await jo.get('/pass')).body;
  assert.deepEqual([p.points, p.level, p.hasPlus, jo.bal().coins], [60, 1, false, 5 + coinsFor()]);
  assert.equal((await jo.post('/pass/buy')).status, 402);
  move(jo.id, 'coins', 1000, 'admin');
  assert.equal((await jo.post('/pass/buy', { price: 1 })).status, 409);
  assert.equal((await jo.post('/pass/buy', { price: 500 })).body.hasPlus, true);
  assert.deepEqual([(await jo.get('/me')).body.items.map((x) => x.id), jo.bal().coins], [['bubble-star'], 505 + coinsFor()]);
  assert.equal((await jo.post('/pass/buy')).status, 400);
  // The paid side never holds coins, so nobody buys coins with coins.
  assert.ok(Object.values(p.plus).every((r) => r.item && !r.coins));
  jo.close();
});
test('solo games: the server works out the score, checks the clock and caps the coins', async () => {
  const slash = await import('../src/games/slash.js'), match = await import('../src/games/match.js'), kim = await person('Kim');
  const start = async (type) => (await kim.post('/arcade/start', { type })).body, age = (id, ms) => run('UPDATE arcade SET created_at = created_at - ? WHERE id = ?', ms, id);
  const cutsFor = (seed) => slash.flights(seed).filter((f) => f.kind !== 'cloud').map((f) => [f.i, f.t0 + 1200]).sort((a, b) => a[1] - b[1]).map(([i, t], k) => [i, t, k]);
  let g = await start('slash');
  assert.match((await kim.post('/arcade/finish', { id: g.id, moves: cutsFor(g.seed) })).body.error, /couldn’t be checked/); // a minute of play in no time
  g = await start('slash'); age(g.id, 61_000);
  const cuts = cutsFor(g.seed);
  assert.equal(slash.tally(g.seed, [...cuts, cuts[0]]), null);
  assert.equal(slash.tally(g.seed, [[0, 5, 0]]), null); // before it flew
  const r = (await kim.post('/arcade/finish', { id: g.id, moves: cuts })).body;
  assert.deepEqual([r.combo, r.best], [1, r.score]);
  assert.deepEqual([r.score, r.coins, r.record], [slash.tally(g.seed, cuts).score, Math.min(6, Math.floor(r.score / 150)), true]);
  assert.equal((await kim.post('/arcade/finish', { id: g.id, moves: cuts })).status, 404);
  // Three clouds end the run.
  const clouds = slash.flights(g.seed).filter((f) => f.kind === 'cloud').slice(0, 3).map((f, k) => [f.i, f.t0 + 100, k]);
  assert.equal(slash.tally(g.seed, clouds).hearts, 0);
  g = await start('match'); age(g.id, 60_000);
  const board = match.newBoard(g.seed), moves = [];
  while (board.left) { const m = match.hint(board.cells); moves.push(m); match.swap(board, ...m); }
  assert.equal(match.tally(g.seed, [[0, 9]]), null);
  assert.equal((await kim.post('/arcade/finish', { id: g.id, moves })).body.score, board.score);
  for (let i = 0; i < 6; i++) { g = await start('slash'); age(g.id, 61_000); await kim.post('/arcade/finish', { id: g.id, moves: cutsFor(g.seed) }); }
  const b = (await kim.get('/arcade/slash')).body;
  assert.equal((await kim.get('/arcade/slash')).body.today, 30);
  assert.equal(b.top[0].user.id, kim.id);
  assert.equal((await kim.post('/arcade/start', { type: 'constructor' })).status, 404);
  kim.close();
});
test('every balance equals the sum of its ledger', () => {
  for (const c of ['coins', 'stock']) {
    assert.deepEqual(db.prepare(`SELECT u.id FROM users u WHERE u.${c} != (SELECT COALESCE(SUM(delta),0) FROM ledger WHERE user_id = u.id AND currency = ?)`).all(c), []);
  }
});
