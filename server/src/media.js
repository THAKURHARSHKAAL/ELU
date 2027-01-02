// Photos and videos in Moments, songs people play in a room from their phone, and pictures of gifts the team adds. Kept in the database, so one backup covers everything.
import { randomBytes } from 'node:crypto';
import { all, one, run, AppError } from './db.js';

const MB = 1_000_000, ROOM_PER_PERSON = 300 * MB;
export const LIMITS = { photo: 1.2 * MB, video: 12 * MB, song: 12 * MB, photos: 4, seconds: 60 };
/** What a file really is, from its first bytes. What the phone calls it doesn't matter. */
function kindOf(data, song) {
  if (typeof data !== 'string' || data.length < 40 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const head = atob(data.slice(0, 24));
  if (song) {
    if (head.slice(4, 8) === 'ftyp') return ['song', 'audio/mp4'];
    if (head.startsWith('OggS')) return ['song', 'audio/ogg'];
    if (head.startsWith('fLaC')) return ['song', 'audio/flac'];
    if (head.startsWith('RIFF') && head.slice(8, 12) === 'WAVE') return ['song', 'audio/wav'];
    if (/^\xff[\xf0\xf1\xf8\xf9]/.test(head)) return ['song', 'audio/aac'];
    return /^(ID3|\xff[\xe2-\xff])/.test(head) ? ['song', 'audio/mpeg'] : null;
  }
  if (head.startsWith('\xff\xd8\xff')) return ['photo', 'image/jpeg'];
  if (head.slice(4, 8) === 'ftyp') return ['video', 'video/mp4'];
  if (head.startsWith('\x1a\x45\xdf\xa3')) return ['video', 'video/webm'];
  return null;
}
/** How long an MP4 says it is, in seconds. 0 when it doesn't say. */
function lengthOf(data) {
  const raw = atob(data), at = raw.search(/moov[^]{4}mvhd/);
  if (at < 0) return 0;
  const n = (i) => raw.charCodeAt(i) * 2 ** 24 + raw.charCodeAt(i + 1) * 65536 + raw.charCodeAt(i + 2) * 256 + raw.charCodeAt(i + 3), p = at + 12, long = raw.charCodeAt(p) === 1;
  const scale = n(p + (long ? 20 : 12)), time = long ? n(p + 24) * 2 ** 32 + n(p + 28) : n(p + 16);
  return scale > 0 && time < 0xffffffff ? time / scale : 0;
}
/** song: a song for a room, not a picture or video. */
export function addMedia(userId, data, song = false) {
  const [kind, mime] = kindOf(data, song) || [];
  if (!kind) throw new AppError(song ? 'This file isn’t a song ELU can play. Pick an MP3 or M4A' : 'Choose a photo or a video');
  const size = Math.floor(data.length * 0.75);
  if (size > LIMITS[kind]) throw new AppError(`This ${kind} is too big`);
  if (mime === 'video/mp4' && lengthOf(data) > LIMITS.seconds + 1) throw new AppError('Videos can be up to 60 seconds');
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
