// Fruit Match rules. Runs in the app to play, and on the server to replay the same swaps.
import { seeded } from './rng.js';

export const COLS = 7, ROWS = 8, KINDS = 6, MOVES = 24, MORE = 5, STAR = 10; // a bubble is its colour 0-5, plus STAR if it's a star
export const GOALS = [900, 1500, 2300];
const colour = (v) => v % STAR;

export function newBoard(seed) {
  const g = { rnd: seeded(seed), cells: [], score: 0, left: MOVES };
  do for (let i = 0; i < COLS * ROWS; i++) {
    let v;
    do v = Math.floor(g.rnd() * KINDS); while ((i % COLS > 1 && v === g.cells[i - 1] && v === g.cells[i - 2]) || (i >= 2 * COLS && v === g.cells[i - COLS] && v === g.cells[i - 2 * COLS]));
    g.cells[i] = v;
  } while (!hint(g.cells));
  return g;
}
/** Rows and columns of three or more, as lists of cell numbers. */
function lines(c) {
  const out = [];
  const scan = (n, len, at) => { for (let a = 0; a < n; a++) for (let b = 0; b < len;) {
    let e = b + 1;
    while (e < len && c[at(a, e)] !== null && c[at(a, b)] !== null && colour(c[at(a, e)]) === colour(c[at(a, b)])) e++;
    if (e - b >= 3) out.push(Array.from({ length: e - b }, (_, k) => at(a, b + k)));
    b = e;
  } };
  scan(ROWS, COLS, (r, x) => r * COLS + x); scan(COLS, ROWS, (x, r) => r * COLS + x);
  return out;
}
export const beside = (a, b) => (Math.abs(a - b) === COLS) || (Math.abs(a - b) === 1 && Math.floor(a / COLS) === Math.floor(b / COLS));
const swapped = (c, a, b) => { const d = [...c]; [d[a], d[b]] = [d[b], d[a]]; return d; };
/** Two cells that can be swapped, or null. */
export function hint(c) {
  for (let i = 0; i < c.length; i++) for (const j of [i + 1, i + COLS]) if (j < c.length && beside(i, j) && lines(swapped(c, i, j)).length) return [i, j];
  return null;
}
/** Makes a move. Returns the steps to show, or null if the swap matches nothing. */
export function swap(g, a, b) {
  const n = COLS * ROWS;
  if (!g.left || ![a, b].every((i) => Number.isInteger(i) && i >= 0 && i < n) || !beside(a, b)) return null;
  const c = swapped(g.cells, a, b);
  let found = lines(c);
  if (!found.length) return null;
  const steps = [];
  g.left--;
  for (let chain = 1; found.length; chain++, found = lines(c)) {
    const gone = new Set(found.flat()), stars = [], queue = [...gone];
    // Four or more in a line leaves a star where you moved, or in the middle.
    for (const l of found) if (l.length > 3) { const at = chain === 1 && l.includes(b) ? b : chain === 1 && l.includes(a) ? a : l[l.length >> 1]; if (c[at] < STAR) stars.push([at, colour(c[at]) + STAR]); }
    // A popped star takes its whole row and column with it.
    while (queue.length) {
      const i = queue.pop();
      if (c[i] < STAR) continue;
      for (let k = 0; k < n; k++) if ((k % COLS === i % COLS || Math.floor(k / COLS) === Math.floor(i / COLS)) && !gone.has(k)) { gone.add(k); queue.push(k); }
    }
    const add = gone.size * 10 * chain;
    g.score += add;
    const popped = [...gone];
    for (const i of popped) c[i] = null;
    for (const [i, v] of stars) c[i] = v;
    const drop = Array(n).fill(0); // how many rows each bubble falls, by where it lands
    for (let x = 0; x < COLS; x++) {
      let to = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) { const v = c[r * COLS + x]; if (v === null) continue; c[r * COLS + x] = null; c[to * COLS + x] = v; drop[to * COLS + x] = to - r; to--; }
      for (let r = to; r >= 0; r--) { c[r * COLS + x] = Math.floor(g.rnd() * KINDS); drop[r * COLS + x] = to + 1; }
    }
    steps.push({ popped, stars: stars.map(([i]) => i), cells: [...c], drop, add, chain });
  }
  let mixed = false;
  while (!hint(c) || lines(c).length) { mixed = true; for (let i = n - 1; i > 0; i--) { const j = Math.floor(g.rnd() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } }
  g.cells = c;
  return { steps, mixed, cells: c };
}
/** Replays a whole game. extra = how many times more moves were bought; `free` is the score without them. Returns null if a move wasn't allowed. */
export function tally(seed, moves, extra = 0) {
  const g = newBoard(seed);
  let free = null;
  g.left += extra * MORE;
  for (const [i, [a, b]] of moves.entries()) { if (i === MOVES) free = g.score; if (!swap(g, a, b)) return null; }
  return { score: g.score, free: free ?? g.score, left: g.left, used: moves.length };
}
