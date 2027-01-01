// Who owns what right now, including what comes with VIP, SVIP and levels.
import { all, one, run } from './db.js';
import { itemOf } from './catalog.js';
import { levelOf, svipOf } from './ranks.js';

const UNTIL = ['vip_until', 'vip2_until', 'vip3_until', 'vip4_until', 'vip5_until'];
export const VIP_MAX = UNTIL.length;
/** For SQL: when someone's last VIP day is. */
export const VIP_END = `MAX(${UNTIL.join(', ')})`;
const save = (t, id) => run(`UPDATE users SET ${UNTIL.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...t, id);
export const vipUntils = (u) => UNTIL.map((c) => u[c]);
export const vipLevel = (u, now = Date.now()) => UNTIL.findLastIndex((c) => u[c] > now) + 1;

/** Adds VIP time. Time on a lower level waits while a higher one runs, so nobody loses days they paid for. */
export function addVip(u, level, ms) {
  const now = Date.now(), t = vipUntils(u), i = level - 1;
  t[i] = Math.max(now, ...t.slice(i)) + ms;
  for (let k = 0; k < i; k++) if (t[k] > now) t[k] += ms;
  save(t, u.id);
}
/** Ends one VIP level. Lower levels that were waiting for it start sooner. Returns false when there was nothing to end. */
export function removeVip(u, level) {
  const now = Date.now(), t = vipUntils(u), i = level - 1, left = t[i] - Math.max(now, ...t.slice(i + 1));
  if (left <= 0) return false;
  t[i] = 0;
  for (let k = 0; k < i; k++) if (t[k] > now) t[k] -= left;
  save(t, u.id);
  return true;
}
/** What people can put on: the kind of item, and the column that remembers it. */
export const WEAR = { frame: 'frame', entry: 'entry', bubble: 'bubble', ring: 'ring', page: 'page', card: 'card', box: 'box', plate: 'plate', id: 'nice' };
export const take = (userId, id) => run('DELETE FROM owned_items WHERE user_id = ? AND item_id = ?', userId, id).changes > 0;
export const ownedItems = (userId) => all('SELECT item_id AS id, until FROM owned_items WHERE user_id = ? AND (until = 0 OR until > ?)', userId, Date.now());
/** Things that come by themselves with VIP, SVIP or a level. */
export const comesWith = (u, item) => !!((item.vip && vipLevel(u) >= item.vip) || (item.svip && svipOf(u.recharged) >= item.svip) || (item.wealth && levelOf(u.gift_sent) >= item.wealth) || (item.charm && levelOf(u.gift_got) >= item.charm));
export function owns(u, id) {
  const item = itemOf(id);
  if (!item) return false;
  return comesWith(u, item) || !!one('SELECT 1 FROM owned_items WHERE user_id = ? AND item_id = ? AND (until = 0 OR until > ?)', u.id, id, Date.now());
}
/** Hands over an item, or adds days to it. days 0 = for good. A set hands over everything in it. */
export function give(userId, id, days) {
  const item = itemOf(id);
  if (item?.kind === 'set') { for (const x of item.items) give(userId, x, days); return; }
  const now = Date.now(), old = one('SELECT until FROM owned_items WHERE user_id = ? AND item_id = ?', userId, id);
  if (old?.until === 0) return;
  run('INSERT OR REPLACE INTO owned_items (user_id, item_id, until) VALUES (?,?,?)', userId, id, days ? Math.max(old?.until || 0, now) + days * 864e5 : 0);
}
/** What this person wears. Things that ran out are left off. */
export const worn = (u) => Object.fromEntries(Object.entries(WEAR).map(([kind, col]) => [kind === 'id' ? 'nice' : kind, u[col] && owns(u, u[col]) ? u[col] : null]));

// ---- Special IDs: a short number in place of the usual one, while it lasts. Only one person can have each. ----
export const idOwner = (id) => one('SELECT user_id AS id, until FROM owned_items WHERE item_id = ? AND (until = 0 OR until > ?)', id, Date.now());
export const takenIds = () => all("SELECT item_id AS id FROM owned_items WHERE item_id LIKE 'id-%' AND (until = 0 OR until > ?)", Date.now()).map((x) => x.id);
/** The everyday ID behind a special one. Any other text comes back as it was. */
export function realId(text) {
  const o = /^\d{4,6}$/.test(text) && itemOf(`id-${text}`) && idOwner(`id-${text}`);
  return (o && one('SELECT hash_id FROM users WHERE id = ? AND nice = ? AND deleted = 0', o.id, `id-${text}`)?.hash_id) || text;
}

// ---- The bag: free gifts and treasure boxes from tasks. They are never sold. ----
export const bagOf = (userId) => Object.fromEntries(all('SELECT item, n FROM bag WHERE user_id = ? AND n > 0', userId).map((x) => [x.item, x.n]));
export const putInBag = (userId, item, n) => run('INSERT INTO bag (user_id, item, n) VALUES (?,?,?) ON CONFLICT (user_id, item) DO UPDATE SET n = n + excluded.n', userId, item, n);
export const takeFromBag = (userId, item, n) => run('UPDATE bag SET n = n - ? WHERE user_id = ? AND item = ? AND n >= ?', n, userId, item, n).changes > 0;
