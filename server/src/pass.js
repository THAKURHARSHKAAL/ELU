// The ELU Pass. Rewards arrive by themselves when a level is reached, so nobody can miss one they earned.
import { all, one, run, tx, AppError } from './db.js';
import { today } from './config.js';
import { itemOf, PASS } from './catalog.js';
import { give } from './items.js';
import { move } from './wallet.js';
import { bump } from './tasks.js';

const season = () => today().slice(0, 7);
let tell = () => {};
export const onReward = (fn) => { tell = fn; };
const row = (userId, s) => one('SELECT points, plus FROM pass WHERE user_id = ? AND season = ?', userId, s) || { points: 0, plus: 0 };
const levelFor = (points) => Math.min(PASS.levels, Math.floor(points / PASS.perLevel));

function pay(userId, s) {
  const { points, plus } = row(userId, s), got = [];
  for (const side of plus ? ['free', 'plus'] : ['free']) for (const [level, r] of Object.entries(PASS[side])) {
    if (Number(level) > levelFor(points)) continue;
    if (!run('INSERT OR IGNORE INTO pass_rewards (user_id, season, level, side) VALUES (?,?,?,?)', userId, s, Number(level), side).changes) continue;
    if (r.coins) move(userId, 'coins', r.coins, 'pass', `ELU Pass level ${level}`); else give(userId, r.item, r.days);
    got.push(r.coins ? `${r.coins} coins` : itemOf(r.item).name);
  }
  return got;
}
const announce = (userId, got) => { if (got.length) tell(userId, `ELU Pass reward: ${got.join(', ')}`); };

/** Called when the server sees someone do a task. Extra times on the same day don't count. */
export function progress(userId, id) {
  bump(userId, id);
  const t = PASS.tasks.find((x) => x.id === id), day = today(), s = season();
  announce(userId, tx(() => {
    const n = one('SELECT n FROM pass_daily WHERE user_id = ? AND day = ? AND task = ?', userId, day, id)?.n || 0;
    if (n >= t.times) return [];
    run('INSERT OR REPLACE INTO pass_daily (user_id, day, task, n) VALUES (?,?,?,?)', userId, day, id, n + 1);
    run('DELETE FROM pass_daily WHERE user_id = ? AND day < ?', userId, day);
    run('INSERT INTO pass (user_id, season, points) VALUES (?,?,?) ON CONFLICT (user_id, season) DO UPDATE SET points = points + excluded.points', userId, s, t.points);
    return pay(userId, s);
  }));
}
export function buyPass(userId, price) {
  const s = season();
  announce(userId, tx(() => {
    if (price !== undefined && price !== PASS.price) throw new AppError('The price has changed. Open the pass again to see it', 409);
    if (row(userId, s).plus) throw new AppError('You already have this season’s Pass Plus');
    move(userId, 'diamonds', -PASS.price, 'store', `Pass Plus, ${s}`);
    run('INSERT INTO pass (user_id, season, plus) VALUES (?,?,1) ON CONFLICT (user_id, season) DO UPDATE SET plus = 1', userId, s);
    return pay(userId, s);
  }));
}
/** Pass Plus from the ELU team, without a payment. */
export function grantPass(userId) {
  const s = season();
  announce(userId, tx(() => {
    if (row(userId, s).plus) throw new AppError('They already have this season’s Pass Plus');
    run('INSERT INTO pass (user_id, season, plus) VALUES (?,?,1) ON CONFLICT (user_id, season) DO UPDATE SET plus = 1', userId, s);
    return pay(userId, s);
  }));
}
export function passOf(userId) {
  const s = season(), { points, plus } = row(userId, s), [y, m] = s.split('-').map(Number);
  const done = Object.fromEntries(all('SELECT task, n FROM pass_daily WHERE user_id = ? AND day = ?', userId, today()).map((x) => [x.task, x.n]));
  return {
    season: s, ends: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), points, hasPlus: !!plus, level: levelFor(points), ...PASS,
    tasks: PASS.tasks.map((t) => ({ ...t, done: done[t.id] || 0 })),
  };
}
