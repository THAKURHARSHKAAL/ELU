import { randomInt } from 'node:crypto';
import { AppError } from '../db.js';

// Quick Ludo. A token's position is relative to its owner:
// -1 = yard, 0..50 = main track, 51..55 = home lane, 56 = home.
export const min = 2, max = 4;
export const GOAL = 2; // tokens home needed to win
export const START = [0, 13, 26, 39];
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const HOME = 56;

export function init(ids) {
  const colors = ids.length === 2 ? [0, 2] : [0, 1, 2, 3];
  return {
    turn: 0, dice: null, sixes: 0, winners: null, last: null,
    seats: ids.map((id, i) => ({ id, color: colors[i], tokens: [-1, -1, -1, -1], out: false })),
  };
}
const abs = (color, pos) => (START[color] + pos) % 52;
export const current = (s) => s.seats[s.turn].id;

export function movable(s) {
  if (!s.dice) return [];
  return s.seats[s.turn].tokens.flatMap((p, i) => (p === -1 ? s.dice === 6 : p !== HOME && p + s.dice <= HOME) ? [i] : []);
}
function next(s) {
  s.dice = null; s.sixes = 0;
  do s.turn = (s.turn + 1) % s.seats.length; while (s.seats[s.turn].out);
}
export function act(s, id, a, roll = () => randomInt(1, 7)) {
  if (current(s) !== id) throw new AppError('It’s not your turn');
  const me = s.seats[s.turn];
  if (a.type === 'roll') {
    if (s.dice) throw new AppError('Move a token first');
    s.dice = roll();
    s.last = { id, dice: s.dice };
    s.sixes = s.dice === 6 ? s.sixes + 1 : 0;
    if (s.sixes === 3 || !movable(s).length) next(s);
    return;
  }
  if (a.type !== 'move' || !movable(s).includes(a.token)) throw new AppError('That token can’t move');
  const was = me.tokens[a.token];
  const pos = was === -1 ? 0 : was + s.dice;
  me.tokens[a.token] = pos;
  let extra = s.dice === 6 || pos === HOME;
  if (pos <= 50 && !SAFE.has(abs(me.color, pos))) {
    for (const o of s.seats) {
      if (o === me) continue;
      o.tokens.forEach((p, i) => {
        if (p >= 0 && p <= 50 && abs(o.color, p) === abs(me.color, pos)) { o.tokens[i] = -1; extra = true; }
      });
    }
  }
  if (me.tokens.filter((p) => p === HOME).length >= GOAL) { s.winners = [id]; return; }
  if (extra) s.dice = null; else next(s);
}
export function auto(s) {
  if (!s.dice) return { type: 'roll' };
  const me = s.seats[s.turn];
  const score = (i) => {
    const p = me.tokens[i], n = p === -1 ? 0 : p + s.dice;
    const hit = n <= 50 && !SAFE.has(abs(me.color, n)) && s.seats.some((o) => o !== me && o.tokens.some((q) => q >= 0 && q <= 50 && abs(o.color, q) === abs(me.color, n)));
    return (hit ? 200 : 0) + (n === HOME ? 150 : 0) + (p === -1 ? 100 : 0) + n;
  };
  return { type: 'move', token: movable(s).sort((a, b) => score(b) - score(a))[0] };
}
export function drop(s, id) {
  const seat = s.seats.find((x) => x.id === id);
  if (!seat || seat.out) return;
  const wasTurn = current(s) === id;
  seat.out = true; seat.tokens = [-1, -1, -1, -1];
  const left = s.seats.filter((x) => !x.out);
  if (left.length === 1) s.winners = [left[0].id];
  else if (wasTurn) next(s);
}
export const view = (s, id) => ({ ...s, movable: current(s) === id ? movable(s) : [] });
