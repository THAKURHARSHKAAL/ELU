import { AppError } from '../db.js';
import { shuffle } from './util.js';

// Color Clash: match colour or symbol, first empty hand wins.
export const min = 2, max = 4;
const COLORS = ['r', 'y', 'g', 'b'];
export function init(ids) {
  const deck = [];
  for (const c of COLORS) {
    deck.push({ c, v: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2']) deck.push({ c, v }, { c, v });
  }
  for (let i = 0; i < 4; i++) deck.push({ c: 'w', v: 'wild' }, { c: 'w', v: '+4' });
  shuffle(deck);
  const seats = ids.map((id) => ({ id, hand: deck.splice(0, 7), out: false }));
  const first = deck.findIndex((x) => /^\d$/.test(x.v));
  const [top] = deck.splice(first, 1);
  return { turn: 0, dir: 1, seats, deck, pile: [top], color: top.c, drawn: false, winners: null };
}
export const current = (s) => s.seats[s.turn].id;
const step = (s) => { do s.turn = (s.turn + s.dir + s.seats.length) % s.seats.length; while (s.seats[s.turn].out); };
function draw(s, seat, n) {
  while (n--) {
    if (!s.deck.length) { const top = s.pile.pop(); s.deck = shuffle(s.pile); s.pile = [top]; }
    if (!s.deck.length) return;
    seat.hand.push(s.deck.pop());
  }
}
const fits = (s, x) => x.c === 'w' || x.c === s.color || x.v === s.pile.at(-1).v;
export function playable(s) {
  const h = s.seats[s.turn].hand;
  return h.flatMap((x, i) => (fits(s, x) && (!s.drawn || i === h.length - 1) ? [i] : []));
}
export function act(s, id, a) {
  if (current(s) !== id) throw new AppError('It’s not your turn');
  const me = s.seats[s.turn];
  if (a.type === 'draw') {
    if (s.drawn) throw new AppError('You already drew a card');
    draw(s, me, 1); s.drawn = true;
    if (!playable(s).length) { s.drawn = false; step(s); }
    return;
  }
  if (a.type === 'pass') {
    if (!s.drawn) throw new AppError('Draw a card first');
    s.drawn = false; step(s); return;
  }
  if (a.type !== 'play' || !playable(s).includes(a.card)) throw new AppError('That card doesn’t match');
  const wild = me.hand[a.card].c === 'w';
  if (wild && !COLORS.includes(a.color)) throw new AppError('Pick a colour');
  const [x] = me.hand.splice(a.card, 1);
  s.pile.push(x); s.color = wild ? a.color : x.c; s.drawn = false;
  if (!me.hand.length) { s.winners = [id]; return; }
  const left = s.seats.filter((q) => !q.out).length;
  if (x.v === 'rev') s.dir *= -1;
  step(s);
  if (x.v === 'skip' || (x.v === 'rev' && left === 2)) step(s);
  if (x.v === '+2' || x.v === '+4') { draw(s, s.seats[s.turn], x.v === '+2' ? 2 : 4); step(s); }
}
export function auto(s) {
  const h = s.seats[s.turn].hand, p = playable(s);
  if (!p.length) return { type: s.drawn ? 'pass' : 'draw' };
  const card = p.find((i) => h[i].c !== 'w') ?? p[0];
  const count = (c) => h.filter((x) => x.c === c).length;
  return { type: 'play', card, color: [...COLORS].sort((a, b) => count(b) - count(a))[0] };
}
export function drop(s, id) {
  const seat = s.seats.find((x) => x.id === id);
  if (!seat || seat.out) return;
  const wasTurn = current(s) === id;
  seat.out = true; s.deck.unshift(...seat.hand); seat.hand = [];
  const left = s.seats.filter((x) => !x.out);
  if (left.length === 1) s.winners = [left[0].id];
  else if (wasTurn) { s.drawn = false; step(s); }
}
export const view = (s, id) => ({
  turn: s.turn, dir: s.dir, color: s.color, top: s.pile.at(-1), winners: s.winners,
  drawn: s.drawn && current(s) === id,
  seats: s.seats.map((x) => ({ id: x.id, out: x.out, count: x.hand.length })),
  hand: s.seats.find((x) => x.id === id)?.hand || [],
  moves: current(s) === id && !s.winners ? playable(s) : [],
});
