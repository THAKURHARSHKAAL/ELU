import { randomInt } from 'node:crypto';
import { tx, AppError } from '../db.js';
import { move } from '../wallet.js';

// Played only with free coins, which can never be bought, gifted or cashed out.
export const SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '⭐', '7️⃣'];
export const WEIGHTS = [6, 5, 4, 3, 2, 1];
export const TRIPLE = [4, 6, 10, 18, 35, 100];
export const PAIR = [1, 1, 1, 2, 2, 5];
export const BETS = [10, 50, 100, 500];
const TOTAL = WEIGHTS.reduce((a, b) => a + b);

function reel() {
  let r = randomInt(TOTAL);
  return WEIGHTS.findIndex((w) => (r -= w) < 0);
}
export function multiplier([a, b, c]) {
  if (a === b && b === c) return TRIPLE[a];
  if (a === b || a === c) return PAIR[a];
  return b === c ? PAIR[b] : 0;
}
export function spin(userId, bet) {
  if (!BETS.includes(bet)) throw new AppError('Pick a bet');
  const reels = [reel(), reel(), reel()], win = bet * multiplier(reels);
  const coins = tx(() => {
    const bal = move(userId, 'coins', -bet, 'spin', 'Lucky Spin');
    return win ? move(userId, 'coins', win, 'spin_win', 'Lucky Spin') : bal;
  });
  return { reels: reels.map((i) => SYMBOLS[i]), win, coins };
}
