import { randomInt } from 'node:crypto';
import { one, run, tx, AppError } from '../db.js';
import { economy, today } from '../config.js';
import { move } from '../wallet.js';

// A few free spins a day. There is no bet, and more spins can't be bought: coins are sold, so betting them would be gambling.
export const SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '⭐', '7️⃣'];
export const WEIGHTS = [6, 5, 4, 3, 2, 1];
export const TRIPLE = [4, 6, 10, 18, 35, 100];
export const PAIR = [1, 1, 1, 2, 2, 5];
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
const used = (userId) => one("SELECT n FROM task_daily WHERE user_id = ? AND day = ? AND task = 'spin'", userId, today())?.n || 0;
export const spinsLeft = (userId) => Math.max(0, economy.spin.free - used(userId));
export const spin = (userId) => tx(() => {
  if (!spinsLeft(userId)) throw new AppError('You used today’s free spins. Come back tomorrow');
  run("INSERT INTO task_daily (user_id, day, task, n) VALUES (?,?,'spin',1) ON CONFLICT (user_id, day, task) DO UPDATE SET n = n + 1", userId, today());
  const reels = [reel(), reel(), reel()], win = economy.spin.unit * multiplier(reels);
  const coins = win ? move(userId, 'coins', win, 'spin_win', 'Fruit Spin') : one('SELECT coins FROM users WHERE id = ?', userId).coins;
  return { reels: reels.map((i) => SYMBOLS[i]), win, coins, left: spinsLeft(userId) };
});
