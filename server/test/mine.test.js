// The Me tab: SVIP, levels, badges, bag, tasks, visitors, invitations, special IDs, settings, feedback and families' levels.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3192'; process.env.NODE_ENV = 'test';
await import('../src/index.js');
(await import('../src/config.js')).economy.welcomeCoins = 0; // so the sums below are easy to read
const { all, one, run } = await import('../src/db.js'), { move } = await import('../src/wallet.js'), { putInBag } = await import('../src/items.js'), { bump, tasksFor } = await import('../src/tasks.js'), { today, economy, coinsFor } = await import('../src/config.js');
await sleep(200);
const base = 'http://localhost:3192/api';
after(() => setTimeout(() => process.exit(), 50));
const call = async (token, method, path, body) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
async function person(name, more = {}) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name }), { body: me } = await call(token, 'PUT', '/me', { name, avatar: 'c:panda', birthdate: '1995-01-01', ...more });
  const s = io('http://localhost:3192', { auth: { token }, transports: ['websocket'] }); await new Promise((ok) => s.on('connect', ok));
  const seen = {}; s.onAny((e, d) => { seen[e] = d; });
  return { id: me.id, eluId: me.eluId, me, seen, get: (p) => call(token, 'GET', p), post: (p, b) => call(token, 'POST', p, b || {}), emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)), now: async () => (await call(token, 'GET', '/me')).body };
}
const [ana, ben, cy, admin] = await Promise.all(['Ana', 'Ben', 'Cy', 'admin'].map((n) => person(n)));
const no = (r, re) => { assert.ok(r.ok === false || r.status >= 400, JSON.stringify(r).slice(0, 200)); assert.match(r.error || r.body.error, re); };

test('a first purchase brings its extras once, and SVIP follows what was bought', async () => {
  assert.equal(ana.me.firstBuy, true);
  await ana.post('/pay/checkout', { packId: 'p1' });
  let me = await ana.now();
  assert.equal(me.vip, 1); assert.equal(me.firstBuy, false); assert.equal(me.bag.candy, 10); assert.ok(me.items.some((x) => x.id === 'frame-star')); assert.equal(me.bag.box, undefined, 'nothing left to chance with a payment');
  const until = me.vipUntils[0];
  await ana.post('/pay/checkout', { packId: 'p3' });
  me = await ana.now();
  assert.equal(me.vipUntils[0], until); assert.equal(me.bag.candy, 10); assert.equal(me.recharged, 1180); assert.equal(me.mySvip, 1); assert.equal(me.svip, 1);
  assert.equal((await ana.post('/store/wear', { id: 'frame-svip1' })).body.frame, 'frame-svip1'); no(await ana.post('/store/wear', { id: 'frame-svip2' }), /don’t own/);
  await ana.post('/mine/settings', { hideSvip: true });
  assert.equal((await ben.get(`/users/${ana.id}`)).body.svip, 0); assert.equal((await ana.now()).mySvip, 1); await ana.post('/mine/settings', { hideSvip: false });
  assert.deepEqual((await ben.get('/mine/svip')).body.top.map((x) => x.id), [ana.id]);
  move(ana.id, 'coins', -1000, 'refund'); assert.equal((await ana.now()).mySvip, 0); assert.equal((await ana.now()).frame, null, 'the frame goes with the level'); move(ana.id, 'coins', 1000, 'purchase');
  assert.match((await ana.get('/notifications')).body[0].text, /SVIP 1/);
});

test('levels: gifts sent and received open their own things', async () => {
  move(ben.id, 'coins', 50000, 'admin'); assert.equal((await ben.now()).recharged, 0, 'a grant is not a purchase');
  const { body: { id: roomId } } = await ana.post('/rooms', { title: 'Levels' }); for (const p of [ana, ben, cy]) await p.emit('room:join', { roomId });
  assert.ok((await ben.emit('room:gift', { toId: cy.id, giftId: 'rocket', qty: 2 })).ok);
  const b = (await ben.get('/mine/level')).body, c = (await cy.get('/mine/level')).body;
  assert.deepEqual([b.wealth.level, b.wealth.points, b.wealth.next, b.charm.level], [11, 10000, 12100, 1]); assert.equal(c.charm.level, 11); assert.equal((await ana.get(`/users/${cy.id}`)).body.charm, 11);
  assert.equal((await ben.post('/store/wear', { id: 'bubble-w10' })).body.bubble, 'bubble-w10'); no(await ben.post('/store/wear', { id: 'bubble-c10' }), /don’t own/); no(await ben.post('/store/wear', { id: 'frame-w20' }), /don’t own/);
  await ben.emit('room:gift', { toId: ben.id, giftId: 'rocket', qty: 1 }); assert.equal((await ben.get('/mine/level')).body.wealth.points, 10000, 'a gift to yourself does not count');
});

test('the bag: free gifts reach people without coins, boxes are free and open once', async () => {
  const before = await cy.now(); no(await ben.emit('room:gift', { toId: cy.id, giftId: 'candy', qty: 1, free: true }), /bag/);
  no(await ana.emit('room:gift', { toIds: [cy.id, ben.id], giftId: 'candy', qty: 6, free: true }), /bag/); no(await ana.emit('room:gift', { toId: ana.id, giftId: 'candy', qty: 1, free: true }), /friends/); no(await ana.emit('room:gift', { toId: cy.id, giftId: 'box', qty: 1, free: true }), /Unknown/);
  const heat = ana.seen['room:state'].heat;
  assert.ok((await ana.emit('room:gift', { toIds: [cy.id, ben.id], giftId: 'candy', qty: 2, free: true })).ok); await sleep(30);
  assert.equal(cy.seen['room:message'].gift.id, 'candy'); assert.equal((await ana.now()).bag.candy, 6); const now = await cy.now(); assert.equal(now.coins, before.coins); assert.equal(now.giftGot, before.giftGot); assert.equal(ana.seen['room:state'].heat, heat);
  no(await cy.post('/mine/box'), /no treasure box/); putInBag(cy.id, 'box', 40);
  let won = now.coins; for (let i = 0; i < 40; i++) { const r = await cy.post('/mine/box'); assert.equal(r.status, 200); won += r.body.got.coins || 0; assert.ok(r.body.got.coins || r.body.got.gift || r.body.got.item); }
  no(await cy.post('/mine/box'), /no treasure box/); assert.equal((await cy.now()).coins, won, 'only what the boxes held');
});

test('tasks: new every day, seen by the server, paid once, and the lucky star for the first 30', async () => {
  const find = (b, id) => b.tasks.find((t) => t.id === id), ids = (day, set) => tasksFor(day).filter((t) => t.set === set).map((t) => t.id);
  const days = Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)), seen = new Set();
  for (const [i, d] of days.entries()) {
    const list = ids(d, 'daily'); assert.equal(new Set(list).size, 6); assert.equal(ids(d, 'lucky').length, 3); seen.add(list.join());
    if (i) { const before = ids(days[i - 1], 'daily'); assert.ok(!list.some((x) => before.includes(x)), `${d} has nothing from the day before`); }
  }
  assert.equal(seen.size, 16); assert.deepEqual([coinsFor('2027-01-03'), coinsFor('2027-01-04')], [60, 30]);
  let t = (await cy.get('/mine/tasks')).body; assert.ok(t.ends > Date.now() && t.ends <= Date.now() + 864e5);
  assert.ok(t.tasks.every((x) => x.coins === 5 && !x.box && !x.gift && !x.item), 'every task pays 5 coins');
  const mine = tasksFor().find((x) => x.set === 'daily' && x.coins), star = tasksFor().find((x) => x.set === 'lucky');
  run('DELETE FROM task_daily WHERE user_id = ?', cy.id);
  no(await cy.post('/mine/tasks', { id: mine.id }), /isn’t finished/); for (let i = 0; i < mine.n + 2; i++) bump(cy.id, mine.on);
  t = (await cy.get('/mine/tasks')).body; assert.deepEqual([find(t, mine.id).ready, find(t, mine.id).done], [true, mine.n]);
  const coins = (await cy.now()).coins; const r = await cy.post('/mine/tasks', { id: mine.id }); assert.equal(r.body.me.coins, coins + mine.coins); no(await cy.post('/mine/tasks', { id: mine.id }), /already/);
  const off = ['mic', 'mic30', 'talk', 'rooms'].find((id) => !find(t, id)); no(await cy.post('/mine/tasks', { id: off }), /Unknown task/);
  // What the app reports, by doing it.
  const did = (u, on) => one('SELECT n FROM task_daily WHERE user_id = ? AND day = ? AND task = ?', u.id, today(), on)?.n || 0;
  assert.equal(did(ben, 'gift'), 2, 'two gifts to someone else; the one to yourself does not count');
  await cy.get(`/users/${cy.id}`); await cy.get(`/users/${ben.id}`); await cy.post(`/users/${ben.id}/follow`); assert.ok(did(cy, 'page') && did(cy, 'look') && did(cy, 'follow'));
  bump(cy.id, star.on); for (let i = 0; i < 30; i++) run('INSERT INTO task_claims VALUES (?,?,?)', 9000 + i, `${today()}:${star.id}`, 1);
  no(await cy.post('/mine/tasks', { id: star.id }), /lucky stars/); run('DELETE FROM task_claims WHERE user_id = 9000'); assert.equal((await cy.post('/mine/tasks', { id: star.id })).status, 200);
  no(await cy.post('/mine/tasks', { id: 'family' }), /isn’t finished/); assert.equal((await cy.now()).ready, (await cy.get('/mine/tasks')).body.tasks.filter((x) => x.ready).length);
});
test('a copy of the database every day, and only the last 7', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'elu-')), { backup } = await import('../src/backup.js'), Database = (await import('better-sqlite3')).default;
  for (let i = 1; i <= 9; i++) writeFileSync(join(dir, `elu-2020-01-0${i}.db`), ''); writeFileSync(join(dir, 'notes.txt'), 'mine');
  const file = await backup(dir); assert.equal(await backup(dir), null);
  const copy = new Database(file, { readonly: true }); assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM users').get().n, one('SELECT COUNT(*) AS n FROM users').n); copy.close();
  assert.equal(readdirSync(dir).filter((f) => f.endsWith('.db')).length, 7); assert.ok(readdirSync(dir).includes('notes.txt')); rmSync(dir, { recursive: true });
});

test('badges are counted again every time, and only three can be shown', async () => {
  const list = (await ben.get('/mine/badges')).body.list, got = list.filter((b) => b.got).map((b) => b.id); assert.ok(got.includes('wealth1')); assert.ok(!got.includes('wealth2'));
  no(await ben.post('/mine/badges', { ids: ['wealth2'] }), /don’t have/); no(await ben.post('/mine/badges', { ids: ['a', 'b', 'c', 'd'] }), /up to 3/);
  assert.deepEqual((await ben.post('/mine/badges', { ids: ['wealth1'] })).body.badges, ['wealth1']); assert.deepEqual((await ana.get(`/users/${ben.id}`)).body.badges, ['wealth1']);
});

test('visitors: counted, private when someone goes incognito, and never across a block', async () => {
  await ben.get(`/users/${ana.id}`); await cy.post('/mine/settings', { incognito: true }); await cy.get(`/users/${ana.id}`);
  const n = (await ana.now()).visitors; assert.ok(n >= 1); const v = (await ana.get('/mine/visitors')).body; assert.ok(v.visitors.some((x) => x.user.id === ben.id && x.fresh)); assert.ok(!v.visitors.some((x) => x.user.id === cy.id && x.times > 5));
  assert.equal((await ana.now()).visitors, 0); assert.ok((await ben.get('/mine/visitors')).body.viewed.some((x) => x.user.id === ana.id)); await cy.post('/mine/settings', { incognito: false });
  await ana.post(`/users/${ben.id}/block`); assert.ok(!(await ana.get('/mine/visitors')).body.visitors.some((x) => x.user.id === ben.id)); assert.deepEqual((await ana.get('/mine/blocked')).body.map((x) => x.id), [ben.id]); await ana.post(`/users/${ben.id}/block`);
});

test('strangers’ messages can be turned off, and clearing chats is for one side only', async () => {
  await ana.post('/mine/settings', { noStrangers: true }); no(await cy.post(`/chats/${ana.id}`, { text: 'hi' }), /only takes messages/);
  await ana.post(`/users/${cy.id}/follow`); assert.equal((await cy.post(`/chats/${ana.id}`, { text: 'hi' })).status, 200); await ana.post(`/users/${cy.id}/follow`);
  no(await cy.post(`/chats/${ana.id}`, { text: 'again' }), /only takes/); await ana.post(`/chats/${cy.id}`, { text: 'hello' }); assert.equal((await cy.post(`/chats/${ana.id}`, { text: 'now ok' })).status, 200);
  await ana.post('/mine/clear-chats'); assert.equal((await ana.get('/chats')).body.length, 0); assert.equal((await ana.get(`/chats/${cy.id}`)).body.messages.length, 0); assert.equal((await cy.get(`/chats/${ana.id}`)).body.messages.length, 3);
  await cy.post(`/chats/${ana.id}`, { text: 'new' }); assert.equal((await ana.get(`/chats/${cy.id}`)).body.messages.length, 1);
});

test('special IDs belong to one person at a time, and people can be found by them', async () => {
  move(cy.id, 'coins', 9000, 'admin');
  const r = await ben.post('/store/buy', { id: 'id-77777', days: 30 }); assert.equal(r.body.eluId, '#77777'); assert.equal(r.body.plainId, ben.eluId); no(await cy.post('/store/buy', { id: 'id-77777', days: 30 }), /Someone else/); assert.deepEqual((await cy.get('/store/ids')).body, ['id-77777']);
  for (const q of ['77777', ben.eluId.slice(1)]) assert.equal((await cy.get(`/users?q=${q}`)).body[0].id, ben.id);
  run("UPDATE owned_items SET until = 5 WHERE item_id = 'id-77777'"); assert.equal((await ben.now()).eluId, ben.eluId); assert.ok(!(await cy.get('/users?q=77777')).body.some((u) => u.id === ben.id)); assert.equal((await cy.post('/store/buy', { id: 'id-77777', days: 30 })).status, 200);
});

test('sets hand over everything in them; rings, pages and emoji packs work', async () => {
  const me = (await ben.post('/store/buy', { id: 'set-love', days: 7 })).body; assert.deepEqual([me.frame, me.ring, me.page, me.card], ['frame-heart', 'ring-love', 'page-love', 'card-rose']);
  no(await ben.emit('room:emoji', { id: 'panda' }), /pack/); await ben.post('/store/buy', { id: 'emoji-zoo', days: 7 }); assert.ok((await ben.emit('room:emoji', { id: 'panda' })).ok); await sleep(30); assert.equal(ana.seen['room:emoji'].id, 'panda');
  const v = (await ben.post('/store/buy', { id: 'vip5', days: 30 })).body; assert.equal(v.vip, 5); assert.equal(v.entry, 'entry-vip5');
});

test('invitation codes: at sign-up or in the first week, once', async () => {
  const dan = await person('Dan', { inviteCode: ana.eluId }); assert.equal(dan.me.vip, 1); assert.equal(dan.me.canClaimInvite, false); no(await dan.post('/mine/invited', { code: ben.eluId }), /already/);
  const eve = await person('Eve'); no(await eve.post('/mine/invited', { code: '00000000' }), /No one/); no(await eve.post('/mine/invited', { code: eve.eluId }), /No one/); const r = await eve.post('/mine/invited', { code: ana.eluId }); assert.equal(r.body.vip, 1); assert.ok(r.body.items.some((x) => x.id === economy.newcomer.item));
  no(await ana.post('/mine/invited', { code: eve.eluId }), /yourself/); const i = (await ana.get('/mine/invites')).body; assert.equal(i.total, 2); assert.equal(i.coins, 2 * economy.inviteCoins);
  const old = await person('Old'); run('UPDATE users SET created_at = 1 WHERE id = ?', old.id); no(await old.post('/mine/invited', { code: ana.eluId }), /first 7 days/);
});

test('wallet history by kind, and feedback the team can answer', async () => {
  const kinds = async (q) => [...new Set((await ana.get(`/mine/ledger?${q}`)).body.rows.map((x) => x.kind))].sort(); assert.deepEqual(await kinds('cur=coins&type=recharge'), ['purchase', 'refund']); assert.deepEqual(await kinds('cur=coins&type=other'), ['invite', 'welcome']); assert.deepEqual(await kinds('cur=beans&type=gift'), []);
  no(await cy.post('/mine/feedback', { reason: 'An idea for ELU', text: 'hm' }), /little more/); await cy.post('/mine/feedback', { reason: 'An idea for ELU', text: 'More games please' }); no(await cy.get('/admin/feedback'), /Not found/);
  const [f] = (await admin.get('/admin/feedback')).body; assert.equal(f.user.id, cy.id); await admin.post(`/admin/feedback/${f.id}`, { reply: 'Coming soon' }); assert.match((await cy.get('/notifications')).body[0].text, /Coming soon/); assert.equal((await cy.get('/mine/feedback')).body.sent[0].reply, 'Coming soon');
});

test('families have levels and can be searched; agencies can be looked up, with a record', async () => {
  const { body: { id } } = await ben.post('/family/create', { name: 'Night owls', emoji: '🦅' }); run('UPDATE family_members SET joined_at = 1 WHERE family_id = ?', id);
  const f = (await cy.get('/family/top?q=owl')).body[0]; assert.deepEqual([f.id, f.level, f.room], [id, 3, 140]); assert.equal((await cy.get(`/family/top?q=${ben.eluId.slice(1)}`)).body[0].id, id); assert.equal((await cy.get('/family/top?q=zzz')).body.length, 0);
  await ana.post('/agency/open', { name: 'Stars' }); assert.equal((await cy.get(`/agency/find?id=${ana.eluId.slice(1)}`)).body.agency, null); run("UPDATE agencies SET status = 'open'"); assert.equal((await cy.get(`/agency/find?id=${ana.eluId.slice(1)}`)).body.agency.name, 'Stars');
  await cy.post('/agency/ask', { code: ana.eluId }); await cy.post('/agency/leave'); assert.deepEqual((await cy.get('/agency/record')).body.map((x) => x.status), ['cancelled', 'asked']);
});
test('deleting an account takes the new things along', async () => {
  const r = await fetch(`${base}/me`, { method: 'DELETE', headers: { Authorization: `Bearer ${(await call('', 'POST', '/auth/dev', { name: 'Cy' })).body.token}` } }); assert.equal(r.status, 200);
  assert.equal(all('SELECT * FROM bag WHERE user_id = ?', cy.id).length + all('SELECT * FROM visits WHERE user_id = ? OR owner_id = ?', cy.id, cy.id).length, 0); assert.equal(one('SELECT nice FROM users WHERE id = ?', cy.id).nice, null);
});
