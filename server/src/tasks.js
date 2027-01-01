// Tasks: every day's, the one-time ones, and the lucky star for the first people each day.
// They pay free coins, free gifts and treasure boxes, never diamonds or anything worth money.
import { randomInt } from 'node:crypto';
import { all, one, run, tx, AppError } from './db.js';
import { economy, today } from './config.js';
import { itemOf } from './catalog.js';
import { give, putInBag, takeFromBag } from './items.js';
import { move } from './wallet.js';

export const LUCKY_FIRST = 30;
// on: what the server sees someone do. to: where the app sends you to do it.
// A new handful of these comes out every day, in turn, so no day looks like the one before.
const DAILY = [
  { id: 'mic', on: 'mic', n: 15, name: 'Stay on a seat for 15 minutes', coins: 60, to: '/' },
  { id: 'gift1', on: 'gift', n: 1, name: 'Send a gift in a room', coins: 20, to: '/' },
  { id: 'like', on: 'like', n: 3, name: 'Like 3 moments', coins: 20, to: '/moments' },
  { id: 'game3', on: 'game', n: 3, name: 'Finish 3 games', coins: 120, to: '/games' },
  { id: 'post', on: 'moment', n: 1, name: 'Post a moment', gift: ['candy', 3], to: '/moments' },
  { id: 'talk', on: 'talk', n: 3, name: 'Chat in a room 3 times', coins: 20, to: '/' },
  { id: 'gift5', on: 'gift', n: 5, name: 'Send 5 gifts in rooms', box: 1, to: '/' },
  { id: 'rooms', on: 'room', n: 3, name: 'Visit 3 rooms', coins: 40, to: '/' },
  { id: 'win', on: 'win', n: 1, name: 'Win a game', coins: 100, to: '/games' },
  { id: 'comment', on: 'comment', n: 1, name: 'Comment on a moment', coins: 30, to: '/moments' },
  { id: 'mic30', on: 'mic', n: 30, name: 'Stay on a seat for 30 minutes', box: 1, to: '/' },
  { id: 'follow', on: 'follow', n: 1, name: 'Follow someone new', coins: 30, to: '/search' },
  { id: 'solo', on: 'solo', n: 2, name: 'Finish 2 solo games', coins: 60, to: '/games' },
  { id: 'talk10', on: 'talk', n: 10, name: 'Chat in rooms 10 times', gift: ['balloon', 2], to: '/' },
  { id: 'look', on: 'look', n: 3, name: 'Open 3 profiles', coins: 30, to: '/search' },
  { id: 'seat', on: 'seat', n: 1, name: 'Take a seat in a room', coins: 30, to: '/' },
];
const STARS = [
  { id: 'star-room', on: 'room', n: 1, name: 'Visit someone’s room', coins: 200, to: '/' },
  { id: 'star-page', on: 'page', n: 1, name: 'Open your own profile', coins: 200, to: '/me/profile' },
  { id: 'star-game', on: 'game', n: 1, name: 'Finish any game', coins: 200, to: '/games' },
  { id: 'star-like', on: 'like', n: 1, name: 'Like a moment', coins: 200, to: '/moments' },
  { id: 'star-talk', on: 'talk', n: 1, name: 'Say hi in a room', coins: 200, to: '/' },
  { id: 'star-daily', on: 'daily', n: 1, name: 'Claim your daily coins', coins: 200, to: '/games' },
  { id: 'star-look', on: 'look', n: 1, name: 'Visit someone’s profile', coins: 200, to: '/search' },
];
/** The game of the day: finishing it is always one of the daily tasks, and pays the most. */
const GAME_DAYS = [['ludo', 'Fruit Ludo'], ['match', 'Fruit Match'], ['carrom', 'Fruit Carrom'], ['domino', 'Fruit Dominoes'], ['slash', 'Fruit Slash'], ['cards', 'Fruit Clash'], ['pool', 'Fruit Pool'], ['climb', 'Fruit Climb']];
const SOLO = new Set(['match', 'slash']), PER_DAY = 5, STARS_A_DAY = 3;
const GROWTH = [
  { id: 'profile', name: 'Add a few words about yourself', coins: 100, to: '/me/edit', is: (u) => !!u.bio },
  { id: 'friend', name: 'Make your first friend', coins: 100, to: '/search', is: (u) => !!one('SELECT 1 FROM follows f JOIN follows g ON g.user_id = f.target_id AND g.target_id = f.user_id WHERE f.user_id = ?', u.id) },
  { id: 'family', name: 'Join a family', coins: 300, to: '/families', is: (u) => !!one("SELECT 1 FROM family_members WHERE user_id = ? AND status = 'member'", u.id) },
  { id: 'cp', name: 'Find your first CP', coins: 500, to: '/cp', is: (u) => !!one("SELECT 1 FROM couples WHERE status = 'active' AND (a = ? OR b = ?)", u.id, u.id) },
  { id: 'invite1', name: 'Invite a friend to ELU', box: 1, to: '/invite', is: (u) => invited(u) >= 1 },
  { id: 'invite5', name: 'Invite 5 friends to ELU', box: 5, to: '/invite', is: (u) => invited(u) >= 5 },
  { id: 'level5', name: 'Reach wealth or charm level 5', gift: ['balloon', 5], to: '/level', is: (u) => Math.max(u.gift_sent, u.gift_got) >= 1600 },
  { id: 'svip', name: 'Reach SVIP for the first time', item: ['page-night', 7], to: '/svip', is: (u) => u.recharged >= 1000 },
];
const dayNo = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
const turn = (list, n, day) => Array.from({ length: n }, (_, i) => list[(dayNo(day) * n + i) % list.length]);
export const gameOfDay = (day = today()) => { const [id, name] = GAME_DAYS[dayNo(day) % GAME_DAYS.length]; return { id, name, coins: 150, to: SOLO.has(id) ? `/games/${id}` : '/games' }; };
/** Everything someone can do on a day. */
export function tasksFor(day = today()) {
  const g = gameOfDay(day);
  return [
    { id: `day-${g.id}`, set: 'daily', on: g.id, n: 1, name: `Finish a game of ${g.name}`, coins: g.coins, to: g.to },
    ...turn(DAILY, PER_DAY, day).map((t) => ({ ...t, set: 'daily' })), ...GROWTH.map((t) => ({ ...t, set: 'growth' })), ...turn(STARS, STARS_A_DAY, day).map((t) => ({ ...t, set: 'lucky' })),
  ];
}
const invited = (u) => one('SELECT COUNT(*) AS n FROM users WHERE invited_by = ? AND onboarded = 1', u.id).n;
const EVENTS = {};
for (const t of [...DAILY, ...STARS, ...GAME_DAYS.map(([on]) => ({ on, n: 1 }))]) EVENTS[t.on] = Math.max(EVENTS[t.on] || 0, t.n);

/** The server saw someone do something. */
export function bump(userId, event, n = 1) {
  const most = EVENTS[event], day = today();
  if (!most) return;
  run('INSERT INTO task_daily (user_id, day, task, n) VALUES (?,?,?,?) ON CONFLICT (user_id, day, task) DO UPDATE SET n = MIN(?, n + excluded.n)', userId, day, event, Math.min(n, most), most);
}
run('DELETE FROM task_daily WHERE day < ?', today());
run("DELETE FROM task_claims WHERE task LIKE '20__-%' AND at < ?", Date.now() - 3 * 864e5);

const keyOf = (t, day) => (t.set === 'growth' ? t.id : `${day}:${t.id}`);
const starsLeft = (t, day) => Math.max(0, LUCKY_FIRST - one('SELECT COUNT(*) AS n FROM task_claims WHERE task = ?', keyOf(t, day)).n);
export function tasksOf(u) {
  const day = today(), did = Object.fromEntries(all('SELECT task, n FROM task_daily WHERE user_id = ? AND day = ?', u.id, day).map((x) => [x.task, x.n]));
  const got = new Set(all('SELECT task FROM task_claims WHERE user_id = ?', u.id).map((x) => x.task));
  return tasksFor(day).map(({ is, on, ...t }) => {
    const claimed = got.has(keyOf(t, day)), done = is ? +(claimed || is(u)) : Math.min(t.n, did[on] || 0), left = t.set === 'lucky' ? starsLeft(t, day) : undefined;
    return { ...t, n: t.n || 1, done, claimed, left, ready: !claimed && done >= (t.n || 1) && left !== 0 };
  });
}
export const claimTask = (u, id) => tx(() => {
  const t = tasksOf(u).find((x) => x.id === id);
  if (!t) throw new AppError('Unknown task');
  if (t.claimed) throw new AppError('You already have this reward');
  if (t.left === 0) throw new AppError('Today’s lucky stars are all taken. Try again tomorrow');
  if (!t.ready) throw new AppError('This task isn’t finished yet');
  run('INSERT INTO task_claims VALUES (?,?,?)', u.id, keyOf(t, today()), Date.now());
  if (t.coins) move(u.id, 'coins', t.coins, 'task', t.name);
  if (t.box) putInBag(u.id, 'box', t.box);
  if (t.gift) putInBag(u.id, ...t.gift);
  if (t.item) give(u.id, ...t.item);
});

/** A treasure box from a task. It is always free, and holds only free things. */
export const openBox = (userId) => tx(() => {
  if (!takeFromBag(userId, 'box', 1)) throw new AppError('You have no treasure box. Finish tasks to get one');
  const luck = randomInt(100);
  if (luck < 50) { const n = 50 + 10 * randomInt(16); move(userId, 'coins', n, 'task', 'Treasure box'); return { coins: n }; }
  if (luck < 85) { const g = economy.free[randomInt(economy.free.length)], n = 2 + randomInt(4); putInBag(userId, g.id, n); return { gift: g.id, n }; }
  const list = ['frame-petal', 'frame-wave', 'bubble-candy', 'bubble-ocean', 'ring-mint', 'page-sky', 'entry-petals'], item = list[randomInt(list.length)];
  give(userId, item, 3);
  return { item, name: itemOf(item).name, days: 3 };
});
