// Fruit Slash rules. Runs in the app to play, and on the server to check the score.
// The field is 1 wide and TALL high; y grows downwards. Times are in milliseconds.
import { seeded } from './rng.js';

export const TALL = 1.5, ROUND = 60_000, HEARTS = 3, GRAVITY = 1.15e-6;
export const FRUIT = ['melon', 'orange', 'kiwi', 'berry', 'lemon', 'plum'];
export const POINTS = 10, GOLD = 50, COMBO_MS = 450;

/** Everything that will fly in this round, in order. */
export function flights(seed) {
  const rnd = seeded(seed), list = [];
  let t = 900;
  while (t < ROUND - 3700) {
    const hard = t / ROUND, n = 1 + Math.floor(rnd() * (2 + hard * 3));
    for (let k = 0; k < n; k++) {
      const x = 0.14 + rnd() * 0.72, peak = 0.62 + rnd() * 0.68, vy = -Math.sqrt(2 * GRAVITY * peak);
      const air = (-2 * vy) / GRAVITY, vx = ((0.2 + rnd() * 0.6) - x) / air, roll = rnd();
      const kind = t > 5000 && roll < 0.08 + hard * 0.1 ? 'cloud' : roll > 0.965 ? 'gold' : FRUIT[Math.floor(rnd() * FRUIT.length)];
      list.push({ i: list.length, kind, t0: Math.round(t + k * 130), x, vx, vy, end: Math.round(t + k * 130 + air), spin: (rnd() - 0.5) * 0.006, r: kind === 'gold' ? 0.062 : 0.078 + rnd() * 0.022 });
    }
    t += 1250 - hard * 450 + rnd() * 500;
  }
  return list;
}
export const place = (f, t) => { const d = t - f.t0; return { x: f.x + f.vx * d, y: TALL + 0.1 + f.vy * d + (GRAVITY * d * d) / 2 }; };

/** Adds up a run. extra = hearts bought for this run; `free` is the score without them, which is what coins are paid for. cuts = [[flight number, time, swipe number], …]. Returns null if it couldn't have happened. */
export function tally(seed, cuts, extra = 0) {
  const list = flights(seed), seen = new Set();
  let score = 0, free = null, hearts = HEARTS + extra, fruit = 0, combo = 0, last = 0, run = 0, swipe = -1, from = 0;
  for (const [i, t, s] of cuts) {
    const f = list[i];
    if (!f || seen.has(i) || !(t >= last) || t < f.t0 || t > f.end || t > ROUND || hearts === 0 || !Number.isInteger(s) || s < swipe) return null;
    seen.add(i); last = t;
    if (f.kind === 'cloud') { hearts--; if (hearts === extra) free ??= score; run = 0; swipe = s; from = -1e9; continue; }
    if (s === swipe && t - from <= COMBO_MS) run++; else run = 1;
    swipe = s; from = t; fruit++; combo = Math.max(combo, run);
    score += (f.kind === 'gold' ? GOLD : POINTS) + (run >= 3 ? POINTS * (run - 2) : 0);
  }
  return { score, free: free ?? score, hearts, fruit, combo, last };
}
