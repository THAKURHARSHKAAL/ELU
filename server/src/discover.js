// What people can find: the World tab, suggested rooms and search.
import { cleanId } from './ids.js';
import { all } from './db.js';
import { getUser, publicUser } from './auth.js';
import { realId } from './items.js';

const DAY = 864e5;
/** Everyone this person blocked, and everyone who blocked them. */
export const hiddenFrom = (userId) => new Set(all('SELECT target_id AS id FROM blocks WHERE user_id = ? UNION SELECT user_id FROM blocks WHERE target_id = ?', userId, userId).map((x) => x.id));

/** The week's most generous people in a country, and today's biggest room gifts. Gifts in locked rooms stay private. */
export function world(userId, country = '') {
  const hidden = hiddenFrom(userId), now = Date.now();
  const people = all(`SELECT g.from_id AS id, SUM(g.cost) AS score FROM gifts g JOIN users u ON u.id = g.from_id
    WHERE g.created_at > ? AND u.deleted = 0 AND u.banned = 0 AND (? = '' OR u.country = ?) GROUP BY g.from_id ORDER BY score DESC, g.from_id LIMIT 30`, now - 7 * DAY, country, country)
    .filter((x) => !hidden.has(x.id)).slice(0, 3).map((x) => ({ user: publicUser(getUser(x.id)), score: x.score }));
  const highlights = all(`SELECT g.*, r.title FROM gifts g JOIN rooms r ON r.id = g.room_id JOIN users a ON a.id = g.from_id JOIN users b ON b.id = g.to_id
    WHERE g.created_at > ? AND g.gift != '' AND r.closed = 0 AND r.password IS NULL AND a.deleted + a.banned + b.deleted + b.banned = 0 ORDER BY g.cost DESC, g.id DESC LIMIT 40`, now - DAY)
    .filter((g) => !hidden.has(g.from_id) && !hidden.has(g.to_id)).slice(0, 10)
    .map((g) => ({ id: g.id, gift: g.gift, qty: g.qty, cost: g.cost, at: g.created_at, roomId: g.room_id, room: g.title, from: publicUser(getUser(g.from_id)), to: publicUser(getUser(g.to_id)) }));
  return { people, highlights };
}

/** People by name, username or ELU ID. Without words, the newest members. Anyone who blocked you stays out of sight. */
export function findPeople(userId, words) {
  const q = String(words || '').trim(), id = realId(cleanId(q));
  const rows = q
    ? all("SELECT * FROM users WHERE deleted = 0 AND banned = 0 AND onboarded = 1 AND (hash_id = ? OR elu_id = ? OR handle = ? OR name LIKE ? ESCAPE '\\') ORDER BY hash_id = ? DESC, elu_id = ? DESC, verified_until > ? DESC LIMIT 60", id, id, q.replace(/^@/, '').toLowerCase(), `%${q.replace(/[\\%_]/g, '\\$&')}%`, id, id, Date.now())
    : all('SELECT * FROM users WHERE deleted = 0 AND banned = 0 AND onboarded = 1 AND id != ? ORDER BY id DESC LIMIT 60', userId);
  const blockedMe = new Set(all('SELECT user_id AS id FROM blocks WHERE target_id = ?', userId).map((x) => x.id));
  return rows.filter((u) => !blockedMe.has(u.id)).slice(0, 30).map(publicUser);
}
