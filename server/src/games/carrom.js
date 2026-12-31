import { randomInt } from 'node:crypto';
import { AppError } from '../db.js';
import { aimOf, freeSpot, round, shotsAt, simulate } from './discs.js';

// Quick carrom for two: six pieces each and the queen. Clear your colour to win. The queen counts only when one of yours goes in right after her.
export const min = 2, max = 2;
export const TABLE = { w: 100, h: 100, holes: [[3.4, 3.4], [96.6, 3.4], [3.4, 96.6], [96.6, 96.6]], holeR: 4.7, slow: 78 };
export const R = 2.9, STRIKER = 3.9, LINE = [18, 82], ROW = [18, 82], MAX_V = 250; // LINE: how far the striker may go sideways; ROW: how high each player's line is
const SIX = [[1, 0], [0.5, 0.866], [-0.5, 0.866], [-1, 0], [-0.5, -0.866], [0.5, -0.866]];

export function init(ids) {
  const d = 2 * R + 0.06, piece = (k, x, y) => ({ k, x: round(50 + x * d), y: round(50 + y * d), in: false });
  return { turn: 0, winners: null, shot: null, queen: null, // queen: whoever put her in, once she is covered; { by } while she waits for her cover
    seats: ids.map((id, i) => ({ id, color: i ? 3 : 2, count: 6, out: false })),
    bodies: [piece('q', 0, 0), ...SIX.map(([x, y], i) => piece(`${i % 2 ? 'b' : 'a'}${i >> 1}`, x, y)), ...SIX.map(([x, y], i) => piece(`${i % 2 ? 'a' : 'b'}${(i >> 1) + 3}`, x * 2, y * 2))] };
}
export const current = (s) => s.seats[s.turn].id;
const mineOf = (s, i) => s.bodies.filter((b) => b.k[0] === 'ab'[i]);
const rowOf = (i) => ROW[1 - i];
const full = (s, sx, i, v) => [{ k: 's', x: sx, y: rowOf(i), r: STRIKER, m: 1.9, vx: v.x, vy: v.y }, ...s.bodies.filter((b) => !b.in).map((b) => ({ ...b, r: R, m: 1, vx: 0, vy: 0 }))];
const clear = (s, x, y) => s.bodies.every((b) => b.in || (b.x - x) ** 2 + (b.y - y) ** 2 >= (R + STRIKER) ** 2);

export function act(s, id, a) {
  if (current(s) !== id) throw new AppError('It’s not your turn');
  const i = s.turn, sx = round(Number(a.at)), v = aimOf(a, MAX_V);
  if (a.type !== 'shoot' || !v || !(sx >= LINE[0] && sx <= LINE[1])) throw new AppError('That shot isn’t possible');
  if (!clear(s, sx, rowOf(i))) throw new AppError('A piece is in the way. Move the striker');
  const before = full(s, sx, i, v), bodies = before.map((b) => ({ ...b })), { fell, ms } = simulate(bodies, TABLE);
  s.shot = { n: (s.shot?.n || 0) + 1, by: id, before, ms, fell };
  s.bodies = s.bodies.map((b) => { const now = bodies.find((x) => x.k === b.k); return now ? { k: b.k, x: round(now.x), y: round(now.y), in: !!now.in } : b; });
  const back = (k) => { const b = s.bodies.find((x) => x.k === k); if (!b) return; b.in = false; const rest = s.bodies.filter((x) => x !== b).map((x) => ({ ...x, r: R })); [b.x, b.y] = freeSpot(rest, 50, 50, R, TABLE); };
  const own = fell.filter((k) => k[0] === 'ab'[i]), foul = fell.includes('s');
  if (foul) { // the striker went in: what you just put in comes back, and one more
    own.forEach(back); if (fell.includes('q')) back('q');
    if (s.queen?.by === id && !s.queen.sure) { back('q'); s.queen = null; }
    const old = mineOf(s, i).find((b) => b.in); if (old) back(old.k);
  } else {
    if (s.queen && !s.queen.sure) { if (own.length) s.queen.sure = true; else { back('q'); s.queen = null; } }
    if (fell.includes('q')) s.queen = { by: id, sure: own.length > 0 };
  }
  let early = false;
  for (const k of [i, 1 - i]) if (mineOf(s, k).every((b) => b.in) && !s.queen?.sure) { back(mineOf(s, k)[0].k); early = true; } // the queen has to go before your last piece
  s.seats.forEach((x, k) => { x.count = mineOf(s, k).filter((b) => !b.in).length; });
  const won = [i, 1 - i].find((k) => !s.seats[k].count);
  if (won !== undefined) { s.winners = [s.seats[won].id]; return; }
  s.foul = foul; s.again = !foul && !early && (own.length > 0 || fell.includes('q'));
  if (!s.again) s.turn = 1 - i;
}
/** Tries a few shots and takes the best one, with a small wobble so it isn't perfect. */
export function auto(s) {
  const i = s.turn, y = rowOf(i), want = s.bodies.filter((b) => !b.in && (s.seats[i].count === 1 && !s.queen ? b.k === 'q' : b.k[0] === 'ab'[i] || b.k === 'q')), tries = [];
  for (const sx of [22, 32, 42, 50, 58, 68, 78]) if (clear(s, sx, y)) for (const b of want) for (const t of shotsAt([sx, y], { ...b, r: R }, STRIKER, TABLE.holes)) tries.push({ at: sx, ...t });
  tries.sort((a, b) => b.good - a.good);
  let best = null;
  for (const t of tries.slice(0, 14)) {
    const a = { type: 'shoot', at: t.at, x: t.x + (randomInt(41) - 20) / 1500, y: t.y, power: t.power }, { fell } = simulate(full(s, t.at, i, aimOf(a, MAX_V)), TABLE);
    const score = fell.filter((k) => k[0] === 'ab'[i]).length * 3 + fell.includes('q') * 2 - fell.filter((k) => k[0] === 'ab'[1 - i]).length - fell.includes('s') * 9;
    if (!best || score > best.score) best = { a, score };
  }
  if (best && best.score >= 0) return { ...best.a, x: best.a.x + (randomInt(41) - 20) / 800 };
  const at = [50, 40, 60, 30, 70, 25, 75].find((x) => clear(s, x, y)) || 50;
  return { type: 'shoot', at, x: (50 - at) / 60 + 0.05, y: i ? 1 : -1, power: 0.8 };
}
export function drop(s, id) { const x = s.seats.findIndex((y) => y.id === id); if (x < 0 || s.seats[x].out) return; s.seats[x].out = true; s.winners = [s.seats[1 - x].id]; }
export const delay = (s) => (s.shot ? s.shot.ms + 500 : 0);
export const view = (s) => s;
