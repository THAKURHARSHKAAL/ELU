import { randomInt } from 'node:crypto';
import { AppError } from '../db.js';

// Snakes and ladders. Squares go from 1 to 100, 0 is the start. You need the exact number to finish, and a six rolls again.
export const min = 2, max = 4;
export const UP = { 3: 22, 8: 30, 20: 41, 28: 76, 50: 69, 57: 77, 71: 92 }, DOWN = { 26: 5, 39: 18, 54: 34, 63: 44, 87: 36, 95: 73, 99: 61 };
export const init = (ids) => ({ turn: 0, winners: null, last: null, sixes: 0, seats: ids.map((id, i) => ({ id, color: i, at: 0, out: false })) });
export const current = (s) => s.seats[s.turn].id;
function next(s) { s.sixes = 0; do s.turn = (s.turn + 1) % s.seats.length; while (s.seats[s.turn].out); }
export function act(s, id, a, roll = () => randomInt(1, 7)) {
  if (current(s) !== id) throw new AppError('It’s not your turn');
  if (a.type !== 'roll') throw new AppError('Roll the dice');
  const me = s.seats[s.turn], dice = roll(), from = me.at, step = from + dice <= 100 ? from + dice : from, to = UP[step] || DOWN[step] || step;
  me.at = to; s.last = { n: (s.last?.n || 0) + 1, id, dice, from, step, to };
  if (to === 100) { s.winners = [id]; return; }
  s.sixes = dice === 6 ? s.sixes + 1 : 0;
  if (dice !== 6 || s.sixes === 3) next(s);
}
export const auto = () => ({ type: 'roll' });
export function drop(s, id) {
  const x = s.seats.find((y) => y.id === id); if (!x || x.out) return;
  const was = current(s) === id; x.out = true;
  const left = s.seats.filter((y) => !y.out);
  if (left.length === 1) s.winners = [left[0].id]; else if (was) next(s);
}
/** Time for the piece to walk before the next turn starts counting. */
export const delay = (s) => (s.last ? 500 + (s.last.step - s.last.from) * 170 + (s.last.to !== s.last.step ? 700 : 0) : 0);
export const view = (s) => s;
