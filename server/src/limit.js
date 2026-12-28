import { AppError } from './db.js';

const buckets = new Map();
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 60_000).unref();
export function hit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) buckets.set(key, b = { n: 0, reset: now + windowMs });
  if (++b.n > max) throw new AppError('Too fast. Wait a moment and try again', 429);
}
let seq = 0;
export const rateLimit = (max, windowMs, keyOf) => { const id = seq++; return (req, res, next) => { hit(`${id}:${keyOf(req)}`, max, windowMs); next(); }; };
