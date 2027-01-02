// Room admins, gifts to many, photos and videos in Moments, things added in the admin panel, and coins in games.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3196'; process.env.NODE_ENV = 'test';
await import('../src/index.js');
(await import('../src/config.js')).economy.welcomeCoins = 0; // so the sums below are easy to read
const { all, one, run } = await import('../src/db.js');
const { move } = await import('../src/wallet.js');
const slash = await import('../src/games/slash.js'), match = await import('../src/games/match.js');
await sleep(200);
const base = 'http://localhost:3196/api';
after(() => setTimeout(() => process.exit(), 50));
const call = async (token, method, path, body) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name }), { body: me } = await call(token, 'PUT', '/me', { name, avatar: 'c:meera', birthdate: '1995-01-01' });
  const s = io('http://localhost:3196', { auth: { token }, transports: ['websocket'] }); await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  const seen = {}, msgs = []; s.onAny((e, d) => { seen[e] = d; if (e === 'room:message') msgs.push(d); });
  return { id: me.id, token, seen, msgs, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}), del: (p) => call(token, 'DELETE', p), emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)), bal: () => one('SELECT coins FROM users WHERE id = ?', me.id) };
}
const [ana, ben, cy, dee, admin] = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee', 'admin'].map(person));
const { body: { id: roomId } } = await ana.post('/rooms', { title: 'Team' });
for (const p of [ana, ben, cy, dee]) await p.emit('room:join', { roomId });
await ben.emit('room:sit', { seat: 1 }); await cy.emit('room:sit', { seat: 2 }); await dee.emit('room:sit', { seat: 5 });

test('room admins: made by the host only, with powers over guests but not over the host or each other', async () => {
  assert.match((await ben.emit('room:admin', { userId: cy.id, on: true })).error, /Only the host/);
  assert.match((await ben.emit('room:hostMute', { userId: dee.id, muted: true })).error, /room admins/);
  for (const p of [ben, cy]) assert.ok((await ana.emit('room:admin', { userId: p.id, on: true })).ok);
  await sleep(30);
  assert.deepEqual(ana.seen['room:state'].admins, [ben.id, cy.id]);
  assert.ok((await ben.emit('room:hostMute', { userId: dee.id, muted: true })).ok);
  assert.ok((await ben.emit('room:stand', { userId: dee.id })).ok);
  assert.ok((await ben.emit('room:pk', { start: true })).ok); assert.ok((await ben.emit('room:pk', { start: false })).ok);
  for (const [e, target] of [['room:kick', cy], ['room:stand', cy], ['room:hostMute', ana], ['room:kick', ana]]) assert.match((await ben.emit(e, { userId: target.id, muted: true })).error, /to an admin/);
  for (const e of ['room:settings', 'room:close', 'room:admin', 'room:admins']) assert.match((await ben.emit(e, { title: 'x', userId: dee.id, on: true })).error, /Only the host/);
  assert.ok((await ana.emit('room:admin', { userId: cy.id, on: false })).ok);
  assert.ok((await ben.emit('room:stand', { userId: cy.id })).ok, 'no longer an admin');
  assert.deepEqual((await ana.emit('room:admins')).data.map((u) => u.id), [ben.id]);
  assert.match((await ana.emit('room:admin', { userId: ana.id, on: true })).error, /someone else/);
  await cy.emit('room:sit', { seat: 2 });
});

test('gifts: any quantity, several people at once, yourself, and all or nothing', async () => {
  move(ana.id, 'coins', 1000, 'admin');
  const gift = (toIds, qty, giftId = 'rose') => ana.emit('room:gift', { toIds, giftId, qty });
  for (const q of [0, -1, 1.5, 1000, '3', null]) assert.match((await gift([ben.id], q)).error, /quantity/);
  assert.match((await gift([], 1)).error, /who gets/); assert.match((await gift([ben.id, admin.id], 1)).error, /left the room/);
  assert.equal((await gift([ben.id, cy.id], 7)).data.total, 7);
  assert.deepEqual([ana.bal().coins, ben.bal().coins, cy.bal().coins], [860, 35, 35]);
  // More than she can pay for everyone: nobody gets anything.
  assert.match((await gift([ben.id, cy.id, dee.id], 40)).error, /Not enough/);
  assert.deepEqual([ana.bal().coins, ben.bal().coins], [860, 35]);
  // The same thing again grows one line in the chat.
  assert.equal((await gift([ben.id, cy.id], 3)).data.total, 10);
  await sleep(30);
  const [a, b] = dee.msgs.filter((m) => m.gift);
  assert.deepEqual([a.id === b.id, b.gift.qty, b.gift.add, b.others], [true, 10, 3, 1]);
  const before = one('SELECT gift_sent AS n FROM users WHERE id = ?', ana.id).n, board = (await ana.get('/top/send/day')).body.mine.score;
  assert.ok((await gift([ana.id], 10)).ok);
  assert.deepEqual([ana.bal().coins], [750]);
  assert.deepEqual([one('SELECT gift_sent AS n FROM users WHERE id = ?', ana.id).n, (await ana.get('/top/send/day')).body.mine.score, all('SELECT 1 FROM gifts WHERE from_id = to_id').length], [before, board, 0], 'gifts to yourself don’t count');
});

const jpeg = `/9j/${'A'.repeat(200)}`, mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251))]);
test('moments: photos, one video, a room, and only your own files', async () => {
  assert.equal((await fetch(`${base}/media`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: jpeg }) })).status, 401);
  assert.match((await ana.post('/media', { data: Buffer.from('<script>alert(1)</script>'.repeat(5)).toString('base64') })).body.error, /photo or a video/);
  assert.match((await ana.post('/media', { data: `/9j/${'A'.repeat(2_000_000)}` })).body.error, /too big/);
  const p = (await ana.post('/media', { data: jpeg })).body, v = (await ana.post('/media', { data: mp4.toString('base64') })).body;
  assert.deepEqual([p.kind, v.kind], ['photo', 'video']);
  assert.match((await ben.post('/moments', { text: 'mine now', media: [p.id] })).body.error, /again/);
  assert.match((await ana.post('/moments', { text: '', media: [p.id, v.id] })).body.error, /One video/);
  assert.match((await ana.post('/moments', { text: '' })).body.error, /Write something/);
  assert.ok((await ana.post('/moments', { media: [p.id] })).body.ok); assert.ok((await ana.post('/moments', { text: 'clip', media: [v.id], roomId })).body.ok);
  const [clip, pic] = (await ben.get('/moments')).body;
  assert.deepEqual([clip.media, clip.room.title, pic.media, pic.room], [[v], 'Team', [p], null]);
  assert.equal((await ben.get('/moments')).body.filter((m) => m.media.length).length, 2);
  const get = (range) => fetch(`${base}/media/${v.id}`, { headers: range ? { Range: range } : {} });
  const whole = await get(), part = await get('bytes=10-19'), tail = await get('bytes=-5');
  assert.deepEqual([whole.status, whole.headers.get('content-type'), Buffer.from(await whole.arrayBuffer()).equals(mp4)], [200, 'video/mp4', true]);
  assert.deepEqual([part.status, part.headers.get('content-range'), Buffer.from(await part.arrayBuffer()).equals(mp4.subarray(10, 20))], [206, `bytes 10-19/${mp4.length}`, true]);
  assert.ok(Buffer.from(await tail.arrayBuffer()).equals(mp4.subarray(-5))); assert.equal((await get('bytes=99999-')).status, 416);
  await ben.del(`/moments/${clip.id}`); assert.equal((await get()).status, 200, 'someone else can’t delete it');
  await ana.del(`/moments/${clip.id}`); assert.equal((await get()).status, 404, 'its file goes too');
  await admin.post('/reports', { type: 'moment', id: pic.id, reason: 'Spam' });
  const rep = (await admin.get('/admin/reports')).body.find((r) => r.targetId === pic.id); assert.deepEqual(rep.media, [p]);
  await admin.post(`/admin/reports/${rep.id}`, { remove: true }); assert.equal(one('SELECT COUNT(*) AS n FROM media').n, 0);
});

test('admin adds gifts and store items; people can buy, wear and send them', async () => {
  const add = (b) => admin.post('/admin/inventory', b);
  assert.equal((await ana.post('/admin/inventory', { kind: 'gift', name: 'Free', icon: '🎈', price: 1 })).status, 404);
  for (const b of [{ kind: 'gift', name: 'Kite', icon: '🪁' }, { kind: 'gift', name: 'Rose', icon: '🌹', price: 5 }, { kind: 'vip', name: 'VIP 9', prices: { 30: 1 } }, { kind: 'frame', name: 'Bad', prices: { 30: 5 }, a: 'red;}body{' }, { kind: 'frame', name: 'No price' }, { kind: 'entry', name: 'Quiet', prices: { 7: 5 } }]) assert.equal((await add(b)).status, 400, b.name);
  const pic = (await admin.post('/media', { data: jpeg })).body.id;
  assert.ok((await add({ kind: 'gift', name: 'Kite', icon: '🪁', price: 30, picture: pic })).body.some((x) => x.name === 'Kite'));
  for (const b of [{ kind: 'frame', name: 'Lotus', a: '#ff88aa', b: '#22aa66', icon: '🪷', prices: { 7: 40, 0: 300 } }, { kind: 'entry', name: 'Dhol', line: 'comes with a dhol', a: '#aa3300', b: '#ffcc00', prices: { 7: 50 } }, { kind: 'theme', name: 'Diwali', a: '#330011', b: '#aa5500', prices: { 30: 90 } }]) assert.equal((await add(b)).status, 200);
  await sleep(30); assert.ok('config:changed' in ana.seen);
  const { economy } = (await ana.get('/config')).body, find = (n) => [...economy.store, ...economy.gifts].find((x) => x.name === n);
  const kite = find('Kite'), lotus = find('Lotus'), dhol = find('Dhol'), diwali = find('Diwali');
  assert.deepEqual([kite.price, kite.picture, lotus.plans], [30, pic, [{ days: 7, price: 40 }, { days: 0, price: 300 }]]);
  assert.ok((await ana.emit('room:gift', { toIds: [ben.id], giftId: kite.id, qty: 2 })).ok);
  assert.equal((await ana.post('/store/buy', { id: lotus.id, days: 7, price: 40 })).body.frame, lotus.id);
  assert.equal((await ana.post('/store/buy', { id: dhol.id })).body.entry, dhol.id);
  assert.match((await ana.emit('room:settings', { title: 'Team', theme: diwali.id.slice(6) })).error, /in the store/);
  await ana.post('/store/buy', { id: diwali.id });
  assert.ok((await ana.emit('room:settings', { title: 'Team', theme: diwali.id.slice(6) })).ok); await sleep(30);
  assert.equal(ben.seen['room:state'].theme, diwali.id.slice(6));
  // Prices and "on sale" work for gifts too. Things people already have can't be deleted.
  await admin.post(`/admin/inventory/${kite.id}`, { off: true, prices: { 0: 45 } });
  assert.match((await ana.emit('room:gift', { toIds: [ben.id], giftId: kite.id, qty: 1 })).error, /available/);
  assert.match((await admin.del(`/admin/inventory/${kite.id}`)).body.error, /already have/); assert.match((await admin.del('/admin/inventory/rose')).body.error, /added here/);
  await add({ kind: 'bubble', name: 'Oops', prices: { 7: 5 } });
  const oops = (await admin.get('/admin/inventory')).body.find((x) => x.name === 'Oops'); assert.ok(!(await admin.del(`/admin/inventory/${oops.id}`)).body.some((x) => x.name === 'Oops'));
});

test('games run on coins alone, and extras never pay more coins', async () => {
  const { MOVES, MORE, newBoard, swap, hint } = match;
  const start = async (type) => (await ana.post('/arcade/start', { type })).body, boost = (id) => ana.post('/arcade/boost', { id });
  const g = await start('match'), d = ana.bal();
  for (let i = 0; i < 3; i++) assert.equal((await boost(g.id)).body.boosts, i + 1);
  assert.match((await boost(g.id)).body.error, /all the extras/); assert.equal(ana.bal().coins, d.coins - 15);
  assert.match((await ben.post('/arcade/boost', { id: g.id })).body.error, /over/);
  const b = newBoard(g.seed), moves = []; b.left += 3 * MORE; let free = 0;
  while (b.left) { if (moves.length === MOVES) free = b.score; const m = hint(b.cells); swap(b, ...m); moves.push(m); }
  assert.equal(moves.length, MOVES + 15); assert.equal(match.tally(g.seed, moves), null, 'not without the extras');
  run('UPDATE arcade SET created_at = created_at - 60000 WHERE id = ?', g.id);
  const coins = ana.bal().coins, r = (await ana.post('/arcade/finish', { id: g.id, moves })).body;
  assert.deepEqual([r.score, r.coins], [b.score, Math.min(6, Math.floor(free / 400))]); assert.equal(ana.bal().coins, coins + r.coins);
  // Slash: with one more heart, the fourth cloud ends the run. The free score stops at the third.
  const list = slash.flights(7), clouds = list.filter((f) => f.kind === 'cloud'), fruit = list.find((f) => f.kind !== 'cloud' && f.t0 > clouds[2].t0);
  const cuts = [...clouds.slice(0, 3), fruit].map((f, i) => [f.i, f.t0 + 1, i]);
  assert.equal(slash.tally(7, cuts), null); const t = slash.tally(7, cuts, 1); assert.deepEqual([t.hearts, t.free, t.score > 0], [1, 0, true]);
  // Things thrown for fun in a table game.
  const id = (await ana.emit('game:create', { type: 'ludo', size: 2, practice: true })).data, had = ana.bal();
  assert.ok((await ana.emit('game:toss', { id, to: -1, what: 'tomato' })).ok); await sleep(30);
  assert.equal(ana.seen['game:toss'].icon, '🍅'); assert.equal(ana.bal().coins, had.coins - 1);
  assert.match((await ana.emit('game:toss', { id, to: ana.id, what: 'rose' })).error, /Pick a player/); assert.match((await ben.emit('game:toss', { id, to: -1, what: 'rose' })).error, /over/);
  await ana.emit('game:leave', { id });
});

test('every balance equals the sum of its ledger', () => {
  for (const c of ['coins']) for (const u of all(`SELECT id, ${c} AS bal FROM users`)) assert.equal(one('SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND currency = ?', u.id, c).n, u.bal);
});

test('videos stop at 60 seconds, and a song from a phone plays for the room and is gone after', async () => {
  const ana = await person('Songana'), ben = await person('Songben');
  const box = (type, body) => { const b = Buffer.alloc(8 + body.length); b.writeUInt32BE(b.length, 0); b.write(type, 4, 'latin1'); body.copy(b, 8); return b; };
  const clip = (seconds) => { const h = Buffer.alloc(100); h.writeUInt32BE(1000, 12); h.writeUInt32BE(seconds * 1000, 16); return Buffer.concat([box('ftyp', Buffer.from('isom\0\0\0\0isom')), box('mdat', Buffer.alloc(40)), box('moov', box('mvhd', h))]).toString('base64'); };
  assert.equal((await ana.post('/media', { data: clip(60) })).status, 200);
  assert.match((await ana.post('/media', { data: clip(75) })).body.error, /60 seconds/);

  const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(300, 7)]).toString('base64');
  assert.match((await ana.post('/media', { data: mp3 })).body.error, /photo or a video/, 'a song is not a moment');
  assert.match((await ana.post('/media', { data: Buffer.from('<html>'.repeat(20)).toString('base64'), song: true })).body.error, /isn’t a song/);
  const up = async (p) => (await p.post('/media', { data: mp3, song: true })).body, s1 = await up(ana), s2 = await up(ana), bens = await up(ben);
  assert.equal(s1.kind, 'song'); assert.match((await ana.post('/moments', { text: 'x', media: [s1.id] })).body.error, /again/);
  const room = (await ana.post('/rooms', { title: 'Songs', emoji: '🎵' })).body.id;
  await ana.emit('room:join', { roomId: room }); await ben.emit('room:join', { roomId: room });
  const there = (id) => fetch(`${base}/media/${id}`).then((r) => r.status);
  assert.equal((await ben.emit('room:music', { track: 'phone', song: bens.id, name: 'No' })).ok, false, 'only from a seat');
  assert.equal((await ana.emit('room:music', { track: 'phone', song: bens.id, name: 'Not mine' })).ok, false);
  assert.equal((await ana.emit('room:music', { track: 'phone', song: s1.id, name: ' My song ' })).ok, true);
  const now = async () => (await ben.emit('room:join', { roomId: room })).data.state.music;
  assert.deepEqual((await now()).song, { id: s1.id, name: 'My song' });
  const r = await fetch(`${base}/media/${s1.id}`); assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  await ana.emit('room:music', { track: 'phone', song: s2.id, name: 'Two' }); assert.deepEqual([await there(s1.id), await there(s2.id)], [404, 200]);
  await ana.emit('room:music', { track: 'lofi' }); assert.equal(await there(s2.id), 404); assert.equal((await now()).song, undefined);
});
