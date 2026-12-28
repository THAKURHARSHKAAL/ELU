import { randomBytes, scrypt, timingSafeEqual, createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';

const kdf = promisify(scrypt);

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await kdf(pw, salt, 64)).toString('hex')}`;
}
const dummy = await hashPassword('no such user');
/** Takes the same time whether or not the user exists. */
export async function checkPassword(pw, stored) {
  const [salt, hash] = (stored || dummy).split(':');
  const ok = timingSafeEqual(await kdf(pw, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'));
  return ok && Boolean(stored);
}

export const newToken = () => randomBytes(32).toString('base64url');
export const sha = (s) => createHash('sha256').update(s).digest('hex');

const key = () => {
  if (!config.secret) throw new Error('APP_SECRET is not set');
  return createHash('sha256').update(config.secret).digest();
};
export function seal(obj) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
export function unseal(str) {
  const b = Buffer.from(str, 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}

/** In-memory limiter: fine for one server process. */
export function rateLimiter() {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, 60_000).unref();
  return (k, max, windowMs) => {
    const now = Date.now();
    let h = hits.get(k);
    if (!h || h.reset < now) hits.set(k, h = { n: 0, reset: now + windowMs });
    return ++h.n <= max;
  };
}
