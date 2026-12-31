import { randomInt } from 'node:crypto';
import { AppError } from '../db.js';
import { aimOf, freeSpot, round, shotsAt, simulate } from './discs.js';

// Eight-ball with fruit: seven oranges, seven plums and the golden one, which goes in last.
export const min = 2, max = 2;
export const TABLE = { w: 100, h: 190, holes: [[1.5, 1.5], [98.5, 1.5], [-0.5, 95], [100.5, 95], [1.5, 188.5], [98.5, 188.5]], holeR: 5.8, slow: 42, bounce: 0.95, wall: 0.78 };
export const R = 3.1, MAX_V = 260, SPOT = [50, 142];
const RACK = 'abaabgbabbabaab'; // rows of 1 to 5, the golden one in the middle of the third

export function init(ids) {
  const bodies = [{ k: 'c', x: SPOT[0], y: SPOT[1], in: false }], n = { a: 0, b: 0, g: 0 }, d = 2 * R + 0.05;
  let i = 0;
  const rack = [...RACK]; [rack[4], rack[5]] = ['g', rack[5] === 'g' ? 'b' : rack[5]];
  for (let row = 0; row < 5; row++) for (let j = 0; j <= row; j++) { const g = rack[i++]; bodies.push({ k: `${g}${n[g]++}`, x: round(50 + (j - row / 2) * d), y: round(52 - row * d * 0.867), in: false }); }
  return { turn: 0, winners: null, shot: null, foul: false, again: false, seats: ids.map((id) => ({ id, color: undefined, side: null, count: 7, out: false })), bodies };
}
export const current = (s) => s.seats[s.turn].id;
const left = (s, side) => s.bodies.filter((b) => b.k[0] === side && !b.in).length;
const full = (s, v) => s.bodies.filter((b) => !b.in).map((b) => ({ ...b, r: R, m: 1, vx: b.k === 'c' ? v.x : 0, vy: b.k === 'c' ? v.y : 0 }));
export function act(s, id, a) {
  if (current(s) !== id) throw new AppError('It’s not your turn');
  const v = aimOf(a, MAX_V), i = s.turn, me = s.seats[i], you = s.seats[1 - i];
  if (a.type !== 'shoot' || !v) throw new AppError('That shot isn’t possible');
  const last = me.side && !left(s, me.side), before = full(s, v), bodies = before.map((b) => ({ ...b })), { fell, first, ms } = simulate(bodies, TABLE);
  s.shot = { n: (s.shot?.n || 0) + 1, by: id, before, ms, fell };
  s.bodies = s.bodies.map((b) => { const now = bodies.find((x) => x.k === b.k); return now ? { k: b.k, x: round(now.x), y: round(now.y), in: !!now.in } : b; });
  const wrong = !first || (me.side ? (last ? first !== 'g0' : first[0] !== me.side) : first === 'g0');
  const foul = fell.includes('c') || wrong;
  if (fell.includes('g0')) { s.winners = [last && !foul ? me.id : you.id]; s.foul = foul; return; }
  if (!me.side && !foul) { const k = fell.find((x) => x !== 'c'); if (k) { me.side = k[0]; you.side = k[0] === 'a' ? 'b' : 'a'; for (const x of s.seats) x.color = x.side === 'a' ? 4 : 3; } }
  if (fell.includes('c')) { const c = s.bodies[0]; c.in = false; [c.x, c.y] = freeSpot(s.bodies.slice(1).map((b) => ({ ...b, r: R })), ...SPOT, R, TABLE); }
  for (const x of s.seats) x.count = x.side ? left(s, x.side) : 7;
  s.foul = foul; s.again = !foul && fell.some((k) => k[0] === me.side);
  if (!s.again) s.turn = 1 - i;
}
export function auto(s) {
  const me = s.seats[s.turn], c = s.bodies[0], want = s.bodies.filter((b) => !b.in && b.k !== 'c' && (me.side ? (left(s, me.side) ? b.k[0] === me.side : b.k === 'g0') : b.k !== 'g0'));
  const tries = want.flatMap((b) => shotsAt([c.x, c.y], { ...b, r: R }, R, TABLE.holes)).sort((a, b) => b.good - a.good);
  let best = null;
  for (const t of tries.slice(0, 14)) {
    const a = { type: 'shoot', x: t.x + (randomInt(41) - 20) / 1800, y: t.y, power: Math.min(1, t.power * 0.95) }, { fell, first } = simulate(full(s, aimOf(a, MAX_V)), TABLE);
    const good = want.some((b) => b.k === first), score = (good ? 0 : -5) + fell.filter((k) => want.some((b) => b.k === k)).length * 3 - fell.includes('c') * 8 - (fell.includes('g0') && !want.some((b) => b.k === 'g0') ? 50 : 0);
    if (!best || score > best.score) best = { a, score };
  }
  if (best && best.score > -5) return { ...best.a, x: best.a.x + (randomInt(41) - 20) / 900 };
  const b = want[randomInt(want.length)];
  return { type: 'shoot', x: b.x - c.x, y: b.y - c.y, power: 0.65 };
}
export function drop(s, id) { const x = s.seats.findIndex((y) => y.id === id); if (x < 0 || s.seats[x].out) return; s.seats[x].out = true; s.winners = [s.seats[1 - x].id]; }
export const delay = (s) => (s.shot ? s.shot.ms + 500 : 0);
export const view = (s) => s;
