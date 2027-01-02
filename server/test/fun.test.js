// Everything the rooms learned for version 1.4, the new games, events, comments, sharing and agencies.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3191'; process.env.NODE_ENV = 'test';
await import('../src/index.js');
(await import('../src/config.js')).economy.welcomeCoins = 0; // so the sums below are easy to read
const { all, one, run } = await import('../src/db.js');
const { move } = await import('../src/wallet.js');
const { economy } = await import('../src/config.js');
const { split } = await import('../src/roomfun.js');
const discs = await import('../src/games/discs.js'), carrom = await import('../src/games/carrom.js'), pool = await import('../src/games/pool.js'), climb = await import('../src/games/climb.js');
await sleep(200);
const base = 'http://localhost:3191/api';
after(() => setTimeout(() => process.exit(), 50));
const call = async (token, method, path, body) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name }), { body: me } = await call(token, 'PUT', '/me', { name, avatar: 'c:meera', birthdate: '1995-01-01' });
  const s = io('http://localhost:3191', { auth: { token }, transports: ['websocket'] }); await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  const seen = {}, got = []; s.onAny((e, d) => { seen[e] = d; got.push([e, d]); });
  return { id: me.id, eluId: me.eluId, token, seen, got, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}), del: (p) => call(token, 'DELETE', p), emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)), bal: (k = 'coins') => one(`SELECT ${k} AS n FROM users WHERE id = ?`, me.id).n, room: () => seen['room:state'] };
}
const [ana, ben, cy, dee, eve, admin] = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'admin'].map(person));
const { body: { id: roomId } } = await ana.post('/rooms', { title: 'Fun' });
for (const p of [ana, ben, cy, dee, eve]) assert.ok((await p.emit('room:join', { roomId })).ok);
const JPG = `/9j/${'A'.repeat(96)}`, photo = async (p) => (await p.post('/media', { data: JPG })).body.id;
const fails = async (promise, re) => { const r = await promise; assert.equal(r.ok ?? false, false); assert.match(r.error || r.body.error, re); };

test('seats: every layout keeps people seated, and the last ones are asked to stand only when it is full', async () => {
  await ben.emit('room:sit', { seat: 8 }); await cy.emit('room:sit', { seat: 2 });
  await fails(dee.emit('room:look', { seats: 5 }), /room admins/); await fails(ana.emit('room:look', { seats: 7 }), /how many/);
  assert.ok((await ana.emit('room:look', { seats: 5 })).ok); await sleep(30);
  assert.deepEqual(ana.room().seats.map((x) => x?.userId ?? null), [ana.id, ben.id, cy.id, null, null]);
  assert.ok((await ana.emit('room:look', { seats: 15 })).ok); await dee.emit('room:sit', { seat: 14 }); await sleep(30);
  assert.equal(ana.room().seats.length, 15); assert.equal(ana.room().seats[14].userId, dee.id);
  assert.ok((await ana.emit('room:look', { seats: 9 })).ok); assert.equal(one('SELECT layout FROM rooms WHERE id = ?', roomId).layout, 9);
  await dee.emit('room:stand');
});

test('asking for a seat: guests wait, the host answers, and an invitation goes straight in', async () => {
  assert.ok((await ana.emit('room:look', { mic: 'ask' })).ok);
  assert.deepEqual((await dee.emit('room:sit', { seat: 4 })).data, { asked: true }); await sleep(30);
  assert.deepEqual(ana.room().asks, [dee.id]); await fails(ben.emit('room:answer', { userId: dee.id, yes: true }), /room admins/);
  assert.ok((await ana.emit('room:answer', { userId: dee.id, yes: true })).ok); await sleep(30);
  assert.equal(ana.room().seats[4].userId, dee.id); assert.deepEqual(ana.room().asks, []);
  await ana.emit('room:bring', { userId: eve.id }); await sleep(30); assert.equal(eve.seen['room:invite'].roomId, roomId);
  assert.ok(!(await eve.emit('room:sit', { seat: -1 })).data?.asked); await eve.emit('room:stand');
  assert.ok((await ana.emit('room:look', { mic: '' })).ok);
});

test('emojis and sounds reach everyone; dice are rolled by the server; sounds need a seat', async () => {
  await dee.emit('room:emoji', { id: 'dice' }); await sleep(30);
  assert.ok(ana.seen['room:emoji'].userId === dee.id && ana.seen['room:emoji'].result < 6);
  await fails(dee.emit('room:emoji', { id: 'nope' }), /emoji/); await fails(eve.emit('room:sound', { id: 'boo' }), /seat/);
  assert.ok((await dee.emit('room:sound', { id: 'cheer' })).ok); await sleep(30); assert.equal(eve.seen['room:sound'].id, 'cheer');
  await fails(dee.emit('room:sound', { id: 'cheer' }), /Wait a moment/);
});

test('lucky box: random parts add up, takers pay nothing, nobody takes twice, and what is left goes back', async () => {
  for (let i = 0; i < 300; i++) { const p = split(100, 20); assert.equal(p.length, 20); assert.equal(p.reduce((a, b) => a + b), 100); assert.ok(p.every((x) => x >= 1)); }
  move(ana.id, 'coins', 3000, 'admin');
  await fails(ana.emit('room:box', { total: 101, parts: 3, wait: 0 }), /amount/); await fails(ana.emit('room:box', { total: 100, parts: 3, wait: 0, world: true }), /starts at/); await fails(ben.emit('room:box', { total: 100, parts: 3, wait: 0 }), /Not enough/);
  assert.ok((await ana.emit('room:box', { total: 100, parts: 3, wait: 0 })).ok); await sleep(30);
  const [box] = ana.room().boxes; assert.equal(ana.bal(), 2900); await fails(ana.emit('room:box:take', { id: box.id }), /for the others/);
  const r = await Promise.all([ben, cy, dee, eve].map((p) => p.emit('room:box:take', { id: box.id }))), ok = r.filter((x) => x.ok);
  assert.equal(ok.length, 3); assert.equal(ok.reduce((n, x) => n + x.data.mine, 0), 100); assert.equal([ben, cy, dee, eve].reduce((n, p) => n + p.bal(), 0), 100);
  await sleep(30); assert.deepEqual(ana.room().boxes, []);
  await fails(ana.emit('room:box', { total: 1000, parts: 3, wait: 60 }), /amount/);
  assert.ok((await ana.emit('room:box', { total: 1000, parts: 5, wait: 180, world: true })).ok); await sleep(30);
  assert.equal(admin.seen['world:box'].roomId, roomId); await fails(ben.emit('room:box:take', { id: ana.room().boxes[0].id }), /isn’t open/);
  assert.equal(one("SELECT SUM(left) AS n FROM lucky_boxes WHERE open = 1").n, 1000);
});

test('hearts, the rocket and its gift for everyone', async () => {
  move(ben.id, 'coins', 5000, 'admin');
  await ben.emit('room:gift', { toIds: [cy.id, dee.id], giftId: 'castle', qty: 1 }); await sleep(30);
  assert.deepEqual([ana.room().seats[2].hearts, ana.room().rocket.level], [1000, 2]);
  assert.ok(ana.seen['room:rocket']); assert.ok(one("SELECT 1 FROM owned_items WHERE user_id = ? AND item_id = 'bubble-candy'", eve.id));
  await ana.emit('room:hearts'); await sleep(30); assert.equal(ana.room().seats[2].hearts, 0);
});

test('Super Player: free to join, a winner from the people on it, and no money moves', async () => {
  await fails(ben.emit('room:wheel', { do: 'open' }), /host/); const rows = one('SELECT COUNT(*) AS n FROM ledger').n;
  assert.ok((await ana.emit('room:wheel', { do: 'open' })).ok); await ben.emit('room:wheel', { do: 'join' }); await fails(ana.emit('room:wheel', { do: 'spin' }), /at least 2/);
  await cy.emit('room:wheel', { do: 'join' }); await cy.emit('room:wheel', { do: 'join' }); await sleep(30); assert.equal(ana.room().wheel.players.length, 2);
  assert.ok((await ana.emit('room:wheel', { do: 'spin' })).ok); await sleep(5200);
  const w = ana.room(); assert.equal(w.wheel.stage, 'done'); assert.equal(w.crown.userId, w.wheel.players[w.wheel.winner].id); assert.equal(one('SELECT COUNT(*) AS n FROM ledger').n, rows);
});

test('video hall: only YouTube, a queue, the same second for everyone, and next only once', async () => {
  const v = (p, d) => p.emit('room:video', d), id = 'dQw4w9WgXcQ';
  await fails(v(eve, { do: 'open' }), /seat/); assert.ok((await v(ben, { do: 'open' })).ok); await fails(v(ben, { do: 'add', video: '<script>aaa' }), /YouTube/);
  await v(ben, { do: 'add', video: id, title: 'One' }); await v(cy, { do: 'add', video: 'aaaaaaaaaaa', title: 'Two' }); await v(cy, { do: 'add', video: 'bbbbbbbbbbb', title: 'Three' }); await sleep(30);
  assert.deepEqual([ana.room().video.now.title, ana.room().video.queue.length], ['One', 2]);
  await v(ben, { do: 'pause' }); await sleep(30); assert.notEqual(ana.room().video.now.paused, null); await v(ben, { do: 'seek', pos: 60000 }); await v(ben, { do: 'resume' }); await sleep(30);
  assert.ok(Math.abs(Date.now() - ana.room().video.now.at - 60000) < 500);
  const { key } = ana.room().video.now; await Promise.all([v(ben, { do: 'next', id: key }), v(cy, { do: 'next', id: key })]); await sleep(30);
  assert.deepEqual([ana.room().video.now.title, ana.room().video.queue.length], ['Two', 1]); assert.ok((await v(ana, { do: 'close' })).ok);
});

test('chat: photos, mentions, muting one person, clearing, and the block list that stays', async () => {
  const pic = await photo(ben); assert.ok((await ben.emit('room:chat', { photo: pic, to: cy.id })).ok); await sleep(30);
  assert.deepEqual([ana.seen['room:message'].photo, ana.seen['room:message'].to], [pic, cy.id]); await fails(cy.emit('room:chat', { photo: pic }), /again/);
  await fails(ben.emit('room:hush', { userId: cy.id, on: true }), /room admins/); await ana.emit('room:hush', { userId: ben.id, on: true }); await fails(ben.emit('room:chat', { text: 'hi' }), /muted/); await ana.emit('room:hush', { userId: ben.id, on: false });
  await fails(ben.emit('room:clear'), /room admins/); assert.ok((await ana.emit('room:clear')).ok); await sleep(30); assert.ok(ben.got.some(([e]) => e === 'room:cleared')); assert.equal(one('SELECT COUNT(*) AS n FROM media WHERE id = ?', pic).n, 0);
  await ana.emit('room:ban', { userId: eve.id, on: true }); await fails(eve.emit('room:join', { roomId }), /block list/); assert.deepEqual((await ana.emit('room:bans')).data.map((x) => x.id), [eve.id]);
  await ana.emit('room:ban', { userId: eve.id, on: false }); assert.ok((await eve.emit('room:join', { roomId })).ok);
  await dee.emit('room:member'); const { data } = await cy.emit('room:people', { q: 'de' }); assert.deepEqual([data.total, data.people[0].id, data.people[0].here], [2, dee.id, true]);
});

test('wallpapers and seats: the store’s need owning, your own picture is replaced cleanly', async () => {
  await fails(ana.emit('room:look', { wall: 'wall-lake' }), /store/); await fails(ben.emit('room:look', { wall: '' }), /Only the host/); await fails(ana.emit('room:look', { skin: 'wall-lake' }), /store/);
  const buy = (id, days, price) => ana.post('/store/buy', { id, days, price }); assert.equal((await buy('wall-lake', 7, 60)).status, 200); assert.equal((await buy('seat-sofa', 7, 50)).status, 200);
  assert.ok((await ana.emit('room:look', { wall: 'wall-lake', skin: 'seat-sofa' })).ok); await sleep(30); assert.deepEqual([ben.room().wall, ben.room().skin], ['wall-lake', 'seat-sofa']);
  run("UPDATE owned_items SET until = 1 WHERE item_id = 'seat-sofa'"); await ana.emit('room:hearts'); await sleep(30); assert.equal(ben.room().skin, '');
  const [a, b] = [await photo(ana), await photo(ana)]; await ana.emit('room:look', { wall: `m:${a}` }); await ana.emit('room:look', { wall: `m:${b}` }); assert.deepEqual([one('SELECT COUNT(*) AS n FROM media WHERE id = ?', a).n, one('SELECT used FROM media WHERE id = ?', b).used], [0, 1]);
  await fails(ana.emit('room:look', { wall: 'm:nope' }), /again/);
});

test('comments and sharing with friends', async () => {
  await ana.post('/moments', { text: 'Hello' }); const { id } = (await ben.get('/moments')).body[0];
  const c = (await ben.post(`/moments/${id}/comments`, { text: 'Nice' })).body; assert.equal(c[0].text, 'Nice'); assert.equal((await cy.post(`/moments/${id}/comments`, { text: ' ' })).status, 400);
  assert.equal((await cy.del(`/moments/${id}/comments/${c[0].id}`)).body.length, 1); assert.equal((await ana.del(`/moments/${id}/comments/${c[0].id}`)).body.length, 0, 'the owner may remove comments');
  await ben.post('/share', { moment: id, toIds: [cy.id, dee.id] }); assert.equal((await ben.get('/moments')).body[0].shares, 2);
  await ben.post('/share', { room: roomId, toIds: [cy.id] }); const { messages } = (await cy.get(`/chats/${ben.id}`)).body; assert.deepEqual([messages.at(-1).card.room.id, messages.at(-2).card.moment.id], [roomId, id]);
  assert.equal((await ben.post('/share', { toIds: [cy.id] })).status, 400); await cy.post(`/users/${ben.id}/block`); assert.equal((await ben.post('/share', { room: roomId, toIds: [cy.id] })).status, 403); await cy.post(`/users/${ben.id}/block`);
});

test('events: in your own room, in the next 30 days, with reminders', async () => {
  const at = Date.now() + 36e5; assert.equal((await ben.post('/events', { title: 'Party', at, roomId })).status, 400); assert.equal((await ana.post('/events', { title: 'Party', at: at + 40 * 864e5, roomId })).status, 400);
  const [e] = (await ana.post('/events', { title: 'Party', at, roomId, poster: await photo(ana) })).body; assert.equal((await ben.post(`/events/${e.id}/remind`)).body.going, true);
  assert.equal((await cy.get(`/events?room=${roomId}`)).body[0].fans, 1); assert.equal((await ben.del(`/events/${e.id}`)).status, 403); assert.equal((await ana.del(`/events/${e.id}`)).status, 200); assert.equal(one('SELECT COUNT(*) AS n FROM event_fans').n, 0);
});

test('agencies: the team opens them, hosts agree themselves, and ELU pays the bonus on top', async () => {
  assert.equal((await dee.post('/agency/open', { name: 'Stars', bd: eve.eluId })).body.mine.status, 'waiting'); assert.equal((await dee.post('/agency/invite', { eluId: cy.eluId })).status, 403); assert.equal((await ben.post(`/admin/agencies/1`, { status: 'open' })).status, 404);
  const [a] = (await admin.get('/admin/agencies')).body; assert.equal((await admin.post(`/admin/agencies/${a.id}`, { status: 'open' })).status, 200);
  await dee.post('/agency/invite', { eluId: cy.eluId }); assert.equal((await dee.post('/agency/host', { userId: cy.id, yes: true })).status, 400, 'an invited person has to agree'); await cy.post('/agency/answer', { yes: true });
  const host = cy.bal('coins'), boss = dee.bal('coins'), bd = eve.bal('coins');
  move(ben.id, 'coins', 1000, 'admin'); for (let i = 0; i < 10; i++) await ben.emit('room:gift', { toIds: [cy.id], giftId: 'rose', qty: 3 });
  assert.deepEqual([cy.bal('coins') - host, dee.bal('coins') - boss, eve.bal('coins') - bd], [150, 15, 3]);
  const page = (await dee.get('/agency')).body; assert.deepEqual([page.mine.hosts[0].coins, page.mine.month], [150, 15]); assert.equal((await eve.get('/agency')).body.bd.agencies[0].month, 3);
  await cy.post('/agency/leave'); await ben.emit('room:gift', { toIds: [cy.id], giftId: 'rose', qty: 10 }); assert.equal(dee.bal('coins') - boss, 15);
});

test('carrom, pool and the climb: shots repeat exactly, and bots always finish', () => {
  for (const g of [carrom, pool]) {
    const s = g.init([1, 2]); g.act(s, 1, { type: 'shoot', at: 50, x: 0.02, y: -1, power: 1 });
    const again = JSON.parse(JSON.stringify(s.shot.before)), { fell, ms } = discs.simulate(again, g.TABLE); assert.deepEqual([fell, ms], [s.shot.fell, s.shot.ms]);
    for (const b of again) if (!b.in && b.k !== 's') { const t = s.bodies.find((x) => x.k === b.k); assert.ok(Math.abs(t.x - b.x) < 0.01 && Math.abs(t.y - b.y) < 0.01); }
    for (const bad of [{ type: 'shoot', at: 50, x: 0, y: 0, power: 1 }, { type: 'shoot', at: 50, x: 1, y: 1, power: 5 }, { type: 'shoot', at: 50, x: NaN, y: 1, power: 1 }, {}]) assert.throws(() => g.act(s, g.current(s), bad));
    const turns = []; for (let k = 0; k < 6; k++) { const m = g.init([1, 2]); let n = 0; while (!m.winners && n++ < 400) g.act(m, g.current(m), g.auto(m)); assert.ok(m.winners, 'someone wins'); turns.push(n); }
    console.log(g === pool ? 'pool' : 'carrom', 'shots per bot game', turns.join());
    const d = g.init([1, 2]); g.drop(d, 1); assert.deepEqual(d.winners, [2]);
  }
  const s = climb.init([1, 2, 3]); climb.act(s, 1, { type: 'roll' }, () => 3); assert.deepEqual([s.seats[0].at, s.turn], [22, 1]); s.seats[1].at = 98; climb.act(s, 2, { type: 'roll' }, () => 5); assert.equal(s.seats[1].at, 98); s.seats[2].at = 94; climb.act(s, 3, { type: 'roll' }, () => 6); assert.deepEqual(s.winners, [3]);
});

test('when the last person leaves, boxes that are waiting are paid back', async () => {
  const had = ana.bal(); for (const p of [ben, cy, dee, eve, ana]) await p.emit('room:leave'); assert.equal(ana.bal(), had + 1000);
  for (const u of all('SELECT id, coins FROM users')) for (const k of ['coins']) assert.equal(u[k], one('SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND currency = ?', u.id, k).n);
});
