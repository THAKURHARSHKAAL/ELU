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
export const TASKS = [
  { id: 'mic', set: 'daily', on: 'mic', n: 15, name: 'Stay on a seat for 15 minutes', coins: 60, to: '/' },
  { id: 'gift1', set: 'daily', on: 'gift', n: 1, name: 'Send a gift in a room', coins: 20, to: '/' },
  { id: 'gift5', set: 'daily', on: 'gift', n: 5, name: 'Send 5 gifts in rooms', box: 1, to: '/' },
  { id: 'ludo', set: 'daily', on: 'ludo', n: 1, name: 'Finish a game of Ludo', coins: 80, to: '/games' },
  { id: 'talk', set: 'daily', on: 'talk', n: 3, name: 'Chat in a room 3 times', coins: 20, to: '/' },
  { id: 'post', set: 'daily', on: 'moment', n: 1, name: 'Post a moment', gift: ['candy', 3], to: '/moments' },
  { id: 'profile', set: 'growth', name: 'Add a few words about yourself', coins: 100, to: '/me/edit', is: (u) => !!u.bio },
  { id: 'friend', set: 'growth', name: 'Make your first friend', coins: 100, to: '/search', is: (u) => !!one('SELECT 1 FROM follows f JOIN follows g ON g.user_id = f.target_id AND g.target_id = f.user_id WHERE f.user_id = ?', u.id) },
  { id: 'family', set: 'growth', name: 'Join a family', coins: 300, to: '/families', is: (u) => !!one("SELECT 1 FROM family_members WHERE user_id = ? AND status = 'member'", u.id) },
  { id: 'cp', set: 'growth', name: 'Find your first CP', coins: 500, to: '/cp', is: (u) => !!one("SELECT 1 FROM couples WHERE status = 'active' AND (a = ? OR b = ?)", u.id, u.id) },
  { id: 'invite1', set: 'growth', name: 'Invite a friend to ELU', box: 1, to: '/invite', is: (u) => invited(u) >= 1 },
  { id: 'invite5', set: 'growth', name: 'Invite 5 friends to ELU', box: 5, to: '/invite', is: (u) => invited(u) >= 5 },
  { id: 'level5', set: 'growth', name: 'Reach wealth or charm level 5', gift: ['balloon', 5], to: '/level', is: (u) => Math.max(u.gift_sent, u.gift_got) >= 1600 },
  { id: 'svip', set: 'growth', name: 'Reach SVIP for the first time', item: ['page-night', 7], to: '/svip', is: (u) => u.recharged >= 1000 },
  { id: 'star-room', set: 'lucky', on: 'room', n: 1, name: 'Visit someone’s room', coins: 200, to: '/' },
  { id: 'star-page', set: 'lucky', on: 'page', n: 1, name: 'Open your own profile', coins: 200, to: '/me/profile' },
  { id: 'star-game', set: 'lucky', on: 'game', n: 1, name: 'Finish any game', coins: 200, to: '/games' },
];
const invited = (u) => one('SELECT COUNT(*) AS n FROM users WHERE invited_by = ? AND onboarded = 1', u.id).n;
const EVENTS = Object.fromEntries(TASKS.filter((t) => t.on).map((t) => [t.on, Math.max(...TASKS.filter((x) => x.on === t.on).map((x) => x.n))]));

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
  return TASKS.map(({ is, on, ...t }) => {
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
