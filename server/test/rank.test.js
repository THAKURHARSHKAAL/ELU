// The leaderboards, and the couples' weeks: ranking, love journey, rewards and history.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

process.env.DB_PATH = ':memory:'; process.env.PORT = '3187'; process.env.NODE_ENV = 'test';
await import('../src/index.js');
(await import('../src/config.js')).economy.welcomeCoins = 0; // so the sums below are easy to read
const { all, one, run } = await import('../src/db.js'), { move, sendGift } = await import('../src/wallet.js'), { closeWeeks } = await import('../src/social.js'), { dayStart, monthStart, span, weekStart, WEEK } = await import('../src/periods.js'), { CP } = await import('../src/catalog.js');
await sleep(200);
const base = 'http://localhost:3187/api', DAY = 864e5;
after(() => setTimeout(() => process.exit(), 50));
const call = async (token, method, path, body) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
async function person(name) {
  const { body: { token } } = await call('', 'POST', '/auth/dev', { name }), { body: me } = await call(token, 'PUT', '/me', { name, avatar: 'c:panda', birthdate: '1995-01-01' });
  move(me.id, 'coins', 500000, 'admin');
  return { id: me.id, get: async (p) => (await call(token, 'GET', p)), post: (p, b) => call(token, 'POST', p, b || {}), now: async () => (await call(token, 'GET', '/me')).body };
}
const [ana, ben, cy, dee, eve, fay] = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay'].map(person));
const no = (r, re) => { assert.ok(r.status >= 400, JSON.stringify(r).slice(0, 200)); assert.match(r.body.error, re); };
const names = (b) => b.list.map((x) => x.user?.name || x.room.title);
const pair = async (a, b) => { await a.post('/cp/ask', { userId: b.id }); await b.post('/cp/answer', { id: (await b.get('/cp/home')).body.received[0].id, yes: true }); };

test('weeks start on Monday and months on the 1st, by the clock in India', () => {
  const at = (s) => Date.parse(s);
  assert.equal(dayStart(at('2027-01-01T18:29:00Z')), at('2026-12-31T18:30:00Z')); assert.equal(dayStart(at('2027-01-01T18:31:00Z')), at('2027-01-01T18:30:00Z'));
  assert.equal(weekStart(at('2027-01-01T10:00:00Z')), at('2026-12-27T18:30:00Z')); assert.equal(weekStart(at('2027-01-03T18:30:00Z')), at('2027-01-03T18:30:00Z')); assert.equal(weekStart(at('2027-01-03T18:29:59Z')), at('2026-12-27T18:30:00Z'));
  assert.equal(monthStart(at('2026-12-31T19:00:00Z')), at('2026-12-31T18:30:00Z')); assert.deepEqual(span('month', at('2027-02-10T00:00:00Z')), [at('2027-01-31T18:30:00Z'), at('2027-02-28T18:30:00Z')]);
});

test('six boards, three periods, and nobody sees another person’s amounts', async () => {
  const open = (await ana.post('/rooms', { title: 'Open room', category: 'chat', emoji: '🎤' })).body.id, shut = (await ben.post('/rooms', { title: 'Shut room', category: 'chat', emoji: '🎤', password: '1234' })).body.id, small = (await cy.post('/rooms', { title: 'Small room', category: 'chat', emoji: '🎤' })).body.id;
  sendGift(ana.id, ben.id, 'cake', 3, open); sendGift(cy.id, ben.id, 'rose', 1, small); sendGift(cy.id, ana.id, 'crown', 2, shut); sendGift(dee.id, dee.id, 'crown', 9, open);
  const room = (await dee.get('/top/room/day')).body;
  assert.deepEqual(names(room), ['Open room', 'Small room'], 'locked rooms stay private'); assert.equal(room.mine, null);
  assert.deepEqual((await cy.get('/top/room/week')).body.mine, { rank: 2, score: 10 });
  const send = (await ana.get('/top/send/day')).body;
  assert.deepEqual(names(send), ['Cy', 'Ana'], 'gifts to yourself don’t count'); assert.deepEqual(send.mine, { rank: 2, score: 600 });
  assert.ok(!JSON.stringify(send.list).includes('score')); assert.ok(send.ends > Date.now() && send.ends <= Date.now() + DAY);
  assert.deepEqual(names((await ana.get('/top/receive/month')).body), ['Ana', 'Ben']);

  await dee.post('/pay/checkout', { packId: 'p2' }); await eve.post('/pay/checkout', { packId: 'p1' });
  assert.deepEqual(names((await ana.get('/top/recharge/week')).body), ['Dee', 'Eve']);
  await dee.post('/mine/settings', { hideSvip: true });
  assert.deepEqual(names((await ana.get('/top/recharge/week')).body), ['Eve'], 'whoever hides their level isn’t listed'); assert.equal((await dee.get('/top/recharge/week')).body.mine, null);

  move(eve.id, 'coins', -500, 'box_out'); move(eve.id, 'coins', 200, 'box_back'); move(fay.id, 'coins', -100, 'box_out'); move(fay.id, 'coins', 100, 'box_back');
  const lucky = (await eve.get('/top/lucky/day')).body; assert.deepEqual(names(lucky), ['Eve']); assert.equal(lucky.mine.score, 300);
  run('INSERT INTO game_wins VALUES (?,?)', ben.id, Date.now()); assert.deepEqual(names((await ben.get('/top/games/day')).body), ['Ben']);

  // Older things leave the day first, then the week, then the month.
  const g = one('SELECT MAX(id) AS id FROM gifts WHERE from_id = ?', ana.id).id, when = one('SELECT created_at AS at FROM gifts WHERE id = ?', g).at;
  run('UPDATE gifts SET created_at = ? WHERE id = ?', monthStart() - 1, g);
  assert.ok(!names((await ana.get('/top/send/month')).body).includes('Ana')); run('UPDATE gifts SET created_at = ? WHERE id = ?', when, g);

  await ana.post(`/users/${cy.id}/block`);
  const mine = (await ana.get('/top/send/day')).body; assert.ok(!names(mine).includes('Cy')); assert.equal(mine.mine.rank, 1); assert.ok(!names((await ana.get('/top/room/day')).body).includes('Small room'));
  await ana.post(`/users/${cy.id}/block`);
  run('UPDATE users SET banned = 1 WHERE id = ?', cy.id); assert.ok(!names((await ana.get('/top/send/day')).body).includes('Cy')); assert.ok(!names((await ana.get('/top/room/day')).body).includes('Small room')); run('UPDATE users SET banned = 0 WHERE id = ?', cy.id);
  no(await ana.get('/top/senders/day'), /Unknown/); no(await ana.get('/top/send/year'), /Unknown/);
});

test('couples: places for the week and the month, and the love journey pays each of them once', async () => {
  run('DELETE FROM gifts');
  await pair(ana, ben); await pair(cy, dee);
  let h = (await ana.get('/cp/home')).body;
  assert.deepEqual(h.week.top, [], 'no gifts, no place'); assert.deepEqual(h.week.mine, { rank: null, points: 0 }); assert.equal(h.ends, weekStart() + WEEK); assert.equal(h.steps.length, 5); assert.equal(h.prizes.length, 3);
  no(await ana.post('/cp/claim', { step: 0 }), /aren’t there/); no(await eve.post('/cp/claim', { step: 0 }), /don’t have a CP/); no(await ana.post('/cp/claim', { step: 9 }), /./);
  sendGift(ana.id, ben.id, 'castle', 1); sendGift(dee.id, cy.id, 'crown', 1); sendGift(ana.id, cy.id, 'rocket', 1);
  h = (await ana.get('/cp/home')).body;
  assert.deepEqual(h.week.top.map((c) => c.points), [2000, 1000], 'only gifts to each other'); assert.deepEqual(h.month.mine, { rank: 2, points: 1000 }); assert.equal((await eve.get('/cp/home')).body.week.mine, null);
  const before = (await ana.now()).coins, after1 = (await ana.post('/cp/claim', { step: 0 })).body;
  assert.equal(after1.coins - before, CP.steps[0].coins); assert.ok(after1.items.some((x) => x.id === 'card-rose' && x.until));
  no(await ana.post('/cp/claim', { step: 0 }), /already/); assert.equal((await ben.post('/cp/claim', { step: 0 })).status, 200); no(await ana.post('/cp/claim', { step: 1 }), /aren’t there/);
  assert.deepEqual((await ana.get('/cp/home')).body.claimed, [0]);
  // Starting again starts at the beginning.
  await ana.post('/cp/end'); await pair(ana, ben); h = (await ana.get('/cp/home')).body; assert.deepEqual([h.claimed, h.mine.points], [[], 0]);
});

test('a week that ends rewards its three best couples once, and the winners stay in the history', async () => {
  run('DELETE FROM gifts'); await pair(eve, fay);
  run('DELETE FROM cp_weeks'); run('DELETE FROM cp_tops');
  const w = weekStart() - WEEK, give = (a, b, gift, at) => { sendGift(a.id, b.id, gift, 1); run('UPDATE gifts SET created_at = ? WHERE id = (SELECT MAX(id) FROM gifts)', at); };
  run('UPDATE couples SET created_at = ?', w - 3 * WEEK);
  give(ana, ben, 'cake', w - WEEK + 5);
  closeWeeks(() => assert.fail('old weeks say nothing'), w);
  assert.deepEqual(all('SELECT place, rewarded FROM cp_tops').map((x) => ({ ...x })), [{ place: 1, rewarded: 0 }]); assert.equal((await ana.now()).vip, 0);

  give(cy, dee, 'crown', w + 9); give(ben, ana, 'cake', w + 9); give(eve, fay, 'rose', w + 9); give(ana, ben, 'rocket', w + WEEK); // the last one is in the new week
  const told = [], coins = (await cy.now()).coins;
  closeWeeks((id, text) => told.push([id, text])); closeWeeks(() => assert.fail('only once'));
  assert.deepEqual(told.map((x) => x[0]), [cy.id, dee.id, ana.id, ben.id, eve.id, fay.id]); assert.match(told[0][1], /top 1 couple/);
  const c = await cy.now(); assert.equal(c.coins - coins, CP.week[0].coins); assert.equal(c.vip, 3); for (const x of CP.week[0].items) assert.ok(c.items.some((i) => i.id === x && i.until > Date.now() + 6 * DAY), x);
  assert.equal((await cy.post('/store/wear', { id: 'frame-cp1' })).body.frame, 'frame-cp1'); no(await ana.post('/store/wear', { id: 'frame-cp1' }), /don’t own/); no(await ana.post('/store/buy', { id: 'frame-cp1', days: 7 }), /./);
  assert.equal((await eve.now()).vip, 1);
  const { past } = (await ana.get('/cp/home')).body; assert.deepEqual(past.map((p) => [p.from, p.a.name]), [[w, 'Cy'], [w - WEEK, 'Ana']]);
  assert.ok((await cy.get('/mine/badges')).body.list.find((b) => b.id === 'cptop1').got);
});
