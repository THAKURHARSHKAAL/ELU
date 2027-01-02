// Solo games. The server picks the seed, and works out the score itself from what the player did.
import { randomInt, randomUUID } from 'node:crypto';
import { all, one, run, tx, AppError } from '../db.js';
import { economy, today } from '../config.js';
import { getUser, publicUser } from '../auth.js';
import { hiddenFrom } from '../discover.js';
import { move, spendInGame } from '../wallet.js';
import { progress } from '../pass.js';
import { bump } from '../tasks.js';
import * as slash from './slash.js';
import * as match from './match.js';

// need: the least time a run like this takes. coins: free coins for a score.
const RULES = {
  slash: { tally: slash.tally, need: (r) => r.last, coins: (s) => Math.min(6, Math.floor(s / 150)) },
  match: { tally: match.tally, need: (r) => r.used * 300, coins: (s) => Math.min(6, Math.floor(s / 400)) },
};
const MAX_MS = 30 * 60_000, WEEK = 7 * 864e5;
const rulesOf = (type) => { if (!Object.hasOwn(RULES, type)) throw new AppError('Unknown game', 404); return RULES[type]; };

export function startArcade(userId, type) {
  rulesOf(type);
  const id = randomUUID(), seed = randomInt(1, 2 ** 31);
  run('DELETE FROM arcade WHERE user_id = ? AND score IS NULL', userId);
  run('INSERT INTO arcade (id, user_id, type, seed, created_at) VALUES (?,?,?,?,?)', id, userId, type, seed, Date.now());
  return { id, seed };
}
/** One more heart or five more moves, for this run only. Coins are still paid for the part played without extras. */
export const boostArcade = (userId, id) => tx(() => {
  const g = one('SELECT * FROM arcade WHERE id = ? AND user_id = ? AND score IS NULL', id, userId), b = g && economy.boosts[g.type];
  if (!g) throw new AppError('This game is over', 404);
  if (g.boosts >= b.max) throw new AppError('You’ve used all the extras for this run');
  spendInGame(userId, b.price, { slash: 'Extra heart, Fruit Slash', match: 'More moves, Fruit Match' }[g.type]);
  run('UPDATE arcade SET boosts = boosts + 1 WHERE id = ?', id);
  return { boosts: g.boosts + 1 };
});
const paidToday = (userId) => one("SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND kind = 'arcade' AND created_at >= ?", userId, Date.parse(`${today()}T00:00:00+05:30`)).n;
const best = (userId, type) => one('SELECT MAX(score) AS n FROM arcade WHERE user_id = ? AND type = ?', userId, type).n || 0;

export function finishArcade(userId, id, moves) {
  const g = one('SELECT * FROM arcade WHERE id = ? AND user_id = ? AND score IS NULL', id, userId);
  if (!g) throw new AppError('This game is over', 404);
  const rules = RULES[g.type], r = rules.tally(g.seed, moves, g.boosts), took = Date.now() - g.created_at;
  if (!r || took > MAX_MS || took + 1500 < rules.need(r)) { run('DELETE FROM arcade WHERE id = ?', id); throw new AppError('This score couldn’t be checked, so it wasn’t saved'); }
  const before = best(userId, g.type);
  const coins = tx(() => {
    run('UPDATE arcade SET score = ? WHERE id = ?', r.score, id);
    const n = Math.min(rules.coins(r.free), Math.max(0, economy.arcadeDaily - paidToday(userId)));
    if (n) move(userId, 'coins', n, 'arcade', { slash: 'Fruit Slash', match: 'Fruit Match' }[g.type]);
    return n;
  });
  if (r.score >= 100) { progress(userId, 'game'); bump(userId, g.type); bump(userId, 'solo'); }
  return { ...r, coins, record: r.score > before, best: Math.max(before, r.score), full: paidToday(userId) >= economy.arcadeDaily };
}
/** Everyone's best run in the last 7 days. */
export function arcadeBoard(userId, type) {
  rulesOf(type);
  const hidden = hiddenFrom(userId);
  const top = all(`SELECT a.user_id AS id, MAX(a.score) AS score FROM arcade a JOIN users u ON u.id = a.user_id WHERE a.type = ? AND a.score > 0 AND a.created_at > ? AND u.banned = 0 AND u.deleted = 0
    GROUP BY a.user_id ORDER BY score DESC, a.user_id LIMIT 60`, type, Date.now() - WEEK).filter((x) => !hidden.has(x.id)).slice(0, 20);
  return { top: top.map((x) => ({ score: x.score, user: publicUser(getUser(x.id)) })), best: best(userId, type), today: paidToday(userId), daily: economy.arcadeDaily };
}
