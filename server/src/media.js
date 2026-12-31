// Photos and videos in Moments, and pictures of gifts the team adds. Kept in the database, so one backup covers everything.
import { randomBytes } from 'node:crypto';
import { all, one, run, AppError } from './db.js';

const MB = 1_000_000, ROOM_PER_PERSON = 300 * MB;
export const LIMITS = { photo: 1.2 * MB, video: 12 * MB, photos: 4 };
/** What a file really is, from its first bytes. What the phone calls it doesn't matter. */
function kindOf(data) {
  if (typeof data !== 'string' || data.length < 40 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const head = atob(data.slice(0, 24));
  if (head.startsWith('\xff\xd8\xff')) return ['photo', 'image/jpeg'];
  if (head.slice(4, 8) === 'ftyp') return ['video', 'video/mp4'];
  if (head.startsWith('\x1a\x45\xdf\xa3')) return ['video', 'video/webm'];
  return null;
}
export function addMedia(userId, data) {
  const [kind, mime] = kindOf(data) || [];
  if (!kind) throw new AppError('Choose a photo or a video');
  const size = Math.floor(data.length * 0.75);
  if (size > LIMITS[kind]) throw new AppError(`This ${kind} is too big`);
  run('DELETE FROM media WHERE user_id = ? AND used = 0 AND created_at < ?', userId, Date.now() - 36e5); // chosen but never posted
  if ((one('SELECT SUM(size) AS n FROM media WHERE user_id = ?', userId).n || 0) + size > ROOM_PER_PERSON) throw new AppError('Your photo and video space is full. Delete some old moments first');
  const id = randomBytes(16).toString('hex').replace(/-/g, '');
  run('INSERT INTO media (id, user_id, kind, mime, data, size, created_at) VALUES (?,?,?,?,?,?,?)', id, userId, kind, mime, Buffer.from(data, 'base64'), size, Date.now());
  return { id, kind };
}
/** Marks files as used. They have to be this person's own, and not used yet. */
export function useMedia(userId, ids, kinds = ['photo', 'video']) {
  const list = ids.map((id) => one('SELECT id, kind FROM media WHERE id = ? AND user_id = ? AND used = 0', id, userId));
  if (list.some((m) => !m || !kinds.includes(m.kind))) throw new AppError('Choose the photo or video again');
  for (const m of list) run('UPDATE media SET used = 1 WHERE id = ?', m.id);
  return list;
}
export const dropMedia = (ids) => ids.forEach((id) => run('DELETE FROM media WHERE id = ?', id));
/** The size and type first, so a phone can ask for one part of a video. */
export const mediaInfo = (id) => { const m = one('SELECT id, mime, LENGTH(data) AS size FROM media WHERE id = ?', id); if (!m) throw new AppError('This was removed', 404); return m; };
export const mediaPart = (id, from, length) => one('SELECT substr(data, ?, ?) AS part FROM media WHERE id = ?', from + 1, length, id).part;

/** Pictures in a room's chat last as long as the chat does. After a restart the chats are gone, and so are these. */
export const inChat = (id) => run('UPDATE media SET used = 2 WHERE id = ?', id);
run('DELETE FROM media WHERE used = 2');
const listOf = (m) => (m.media ? JSON.parse(m.media) : []);
export const momentMedia = listOf;
/** Removes a moment with everything that hangs on it. */
export function dropMoment(id) {
  const m = one('SELECT * FROM moments WHERE id = ?', id);
  if (!m) return false;
  dropMedia(listOf(m).map((x) => x.id));
  run('DELETE FROM moment_likes WHERE moment_id = ?', id); run('DELETE FROM moment_comments WHERE moment_id = ?', id);
  return run('DELETE FROM moments WHERE id = ?', id).changes > 0;
}
export const dropMomentsOf = (userId) => { for (const m of all('SELECT id FROM moments WHERE user_id = ?', userId)) dropMoment(m.id); };
