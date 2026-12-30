// Who owns what right now, including what comes with VIP.
import { all, one, run } from './db.js';
import { itemOf } from './catalog.js';

const UNTIL = ['vip_until', 'vip2_until', 'vip3_until'];
export const vipUntils = (u) => UNTIL.map((c) => u[c]);
export const vipLevel = (u, now = Date.now()) => (u.vip3_until > now ? 3 : u.vip2_until > now ? 2 : u.vip_until > now ? 1 : 0);

/** Adds VIP time. Time on a lower level waits while a higher one runs, so nobody loses days they paid for. */
export function addVip(u, level, ms) {
  const now = Date.now(), t = vipUntils(u), i = level - 1;
  t[i] = Math.max(now, ...t.slice(i)) + ms;
  for (let k = 0; k < i; k++) if (t[k] > now) t[k] += ms;
  run('UPDATE users SET vip_until = ?, vip2_until = ?, vip3_until = ? WHERE id = ?', ...t, u.id);
}
/** Ends one VIP level. Lower levels that were waiting for it start sooner. Returns false when there was nothing to end. */
export function removeVip(u, level) {
  const now = Date.now(), t = vipUntils(u), i = level - 1, left = t[i] - Math.max(now, ...t.slice(i + 1));
  if (left <= 0) return false;
  t[i] = 0;
  for (let k = 0; k < i; k++) if (t[k] > now) t[k] -= left;
  run('UPDATE users SET vip_until = ?, vip2_until = ?, vip3_until = ? WHERE id = ?', ...t, u.id);
  return true;
}
export const take = (userId, id) => run('DELETE FROM owned_items WHERE user_id = ? AND item_id = ?', userId, id).changes > 0;
export const ownedItems = (userId) => all('SELECT item_id AS id, until FROM owned_items WHERE user_id = ? AND (until = 0 OR until > ?)', userId, Date.now());
export function owns(u, id) {
  const item = itemOf(id);
  if (!item) return false;
  if (item.vip && vipLevel(u) >= item.vip) return true;
  return !!one('SELECT 1 FROM owned_items WHERE user_id = ? AND item_id = ? AND (until = 0 OR until > ?)', u.id, id, Date.now());
}
/** Hands over an item, or adds days to it. days 0 = for good. */
export function give(userId, id, days) {
  const now = Date.now(), old = one('SELECT until FROM owned_items WHERE user_id = ? AND item_id = ?', userId, id);
  if (old?.until === 0) return;
  run('INSERT OR REPLACE INTO owned_items (user_id, item_id, until) VALUES (?,?,?)', userId, id, days ? Math.max(old?.until || 0, now) + days * 864e5 : 0);
}
/** What this person wears. Things that ran out are left off. */
export const worn = (u) => Object.fromEntries(['frame', 'entry', 'bubble'].map((k) => [k, u[k] && owns(u, u[k]) ? u[k] : null]));
