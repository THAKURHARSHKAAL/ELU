import { AppError } from '../db.js';
import { shuffle } from './util.js';

export const min = 2, max = 4;
export function init(ids) {
  const deck = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) deck.push([a, b]);
  shuffle(deck);
  const n = ids.length === 2 ? 7 : 5;
  const seats = ids.map((id) => ({ id, hand: deck.splice(0, n), out: false }));
  // Highest double (or heaviest tile) starts.
  const best = (h) => Math.max(...h.map(([a, b]) => (a === b ? 100 : 0) + a + b));
  const turn = seats.reduce((m, s, i) => (best(s.hand) > best(seats[m].hand) ? i : m), 0);
  return { turn, seats, board: [], pile: deck, passes: 0, winners: null };
}
export const current = (s) => s.seats[s.turn].id;
const ends = (s) => (s.board.length ? [s.board[0][0], s.board.at(-1)[1]] : null);
export function playable(s) {
  const e = ends(s);
  return s.seats[s.turn].hand.flatMap(([a, b], i) => {
    if (!e) return [{ tile: i, end: 'right' }];
    const r = [];
    if (a === e[0] || b === e[0]) r.push({ tile: i, end: 'left' });
    if (a === e[1] || b === e[1]) r.push({ tile: i, end: 'right' });
    return r;
  });
}
const next = (s) => { do s.turn = (s.turn + 1) % s.seats.length; while (s.seats[s.turn].out); };
const pips = (h) => h.reduce((t, [a, b]) => t + a + b, 0);

export function act(s, id, a) {
  if (current(s) !== id) throw new AppError('It’s not your turn');
  const me = s.seats[s.turn], moves = playable(s);
  if (a.type === 'draw') {
    if (moves.length) throw new AppError('You have a tile you can play');
    if (!s.pile.length) throw new AppError('No tiles left to draw. Pass instead');
    me.hand.push(s.pile.pop());
    return;
  }
  if (a.type === 'pass') {
    if (moves.length || s.pile.length) throw new AppError('You can’t pass yet');
    const left = s.seats.filter((x) => !x.out);
    if (++s.passes >= left.length) {
      const low = Math.min(...left.map((x) => pips(x.hand)));
      s.winners = left.filter((x) => pips(x.hand) === low).map((x) => x.id);
    } else next(s);
    return;
  }
  if (a.type !== 'play' || !moves.some((m) => m.tile === a.tile && m.end === a.end)) throw new AppError('That tile doesn’t fit there');
  const [t] = me.hand.splice(a.tile, 1), e = ends(s);
  if (!e) s.board.push(t);
  else if (a.end === 'left') s.board.unshift(t[1] === e[0] ? t : [t[1], t[0]]);
  else s.board.push(t[0] === e[1] ? t : [t[1], t[0]]);
  s.passes = 0;
  if (!me.hand.length) s.winners = [id]; else next(s);
}
export function auto(s) {
  const hand = s.seats[s.turn].hand;
  const m = playable(s).sort((x, y) => pips([hand[y.tile]]) - pips([hand[x.tile]]))[0];
  return m ? { type: 'play', ...m } : { type: s.pile.length ? 'draw' : 'pass' };
}
export function drop(s, id) {
  const seat = s.seats.find((x) => x.id === id);
  if (!seat || seat.out) return;
  const wasTurn = current(s) === id;
  seat.out = true; s.passes = 0;
  s.pile.unshift(...seat.hand); seat.hand = [];
  const left = s.seats.filter((x) => !x.out);
  if (left.length === 1) s.winners = [left[0].id];
  else if (wasTurn) next(s);
}
export const view = (s, id) => ({
  turn: s.turn, board: s.board, pile: s.pile.length, winners: s.winners,
  seats: s.seats.map((x) => ({ id: x.id, out: x.out, count: x.hand.length })),
  hand: s.seats.find((x) => x.id === id)?.hand || [],
  moves: current(s) === id && !s.winners ? playable(s) : [],
});
