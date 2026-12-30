// Small JPEGs (the app shrinks them first), kept in the database so one backup covers everything.
import { randomBytes } from 'node:crypto';
import { all, one, run, AppError } from './db.js';

export function addPhoto(userId, data) {
  // '/9j/' is how every JPEG starts in base64.
  if (typeof data !== 'string' || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new AppError('Choose a photo');
  if (data.length > 450_000) throw new AppError('This photo is too big');
  // Uploads that were never used, or were replaced, are cleared after an hour.
  const used = new Set([one('SELECT avatar FROM users WHERE id = ?', userId).avatar.slice(2), ...all('SELECT photo FROM rooms WHERE host_id = ? AND closed = 0', userId).map((r) => r.photo)]);
  for (const p of all('SELECT id FROM photos WHERE user_id = ? AND created_at < ?', userId, Date.now() - 36e5)) if (!used.has(p.id)) run('DELETE FROM photos WHERE id = ?', p.id);
  const id = randomBytes(16).toString('hex').replace(/-/g, '');
  run('INSERT INTO photos VALUES (?,?,?,?)', id, userId, data, Date.now());
  return id;
}
export function readPhoto(id) {
  const p = one('SELECT data FROM photos WHERE id = ?', id);
  if (!p) throw new AppError('This photo was removed', 404);
  return Buffer.from(p.data, 'base64');
}
/** Checks that a photo belongs to this person. Empty means no photo. */
export function usePhoto(userId, id) {
  if (id && !one('SELECT 1 FROM photos WHERE id = ? AND user_id = ?', id, userId)) throw new AppError('Upload the photo again');
  return id || '';
}
export function removePhotos(userId) {
  run('DELETE FROM photos WHERE user_id = ?', userId);
  run("UPDATE users SET avatar = 'c:meera' WHERE id = ? AND avatar LIKE 'p:%'", userId);
  run("UPDATE rooms SET photo = '' WHERE host_id = ?", userId);
}
