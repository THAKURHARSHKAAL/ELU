// Browser version of server/security.js, for the on-phone demo only.
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (n) => crypto.getRandomValues(new Uint8Array(n));
async function kdf(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256));
}
export async function hashPassword(pw) { const salt = hex(bytes(16)); return `${salt}:${await kdf(pw, salt)}`; }
export async function checkPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  return await kdf(pw, salt) === hash;
}
export const newToken = () => hex(bytes(32));
export const sha = (s) => s; // must be synchronous; the only reader is the phone's owner
export const seal = JSON.stringify;
export const unseal = JSON.parse;
export const rateLimiter = () => () => true;
