// What the admin panel needs beyond reports and payouts: one person in full, their VIP and inventory, rooms, posts and the store.
import { all, one, run, tx, AppError } from './db.js';
import { itemOf, STORE } from './catalog.js';
import { getUser, publicUser } from './auth.js';
import { cleanId } from './ids.js';
import { addVip, give, idOwner, ownedItems, owns, realId, removeVip, take, VIP_END, VIP_MAX, vipLevel, vipUntils, WEAR, worn } from './items.js';
import { grantPass, passOf } from './pass.js';
import { economy } from './config.js';
import { addItem, removeAdded } from './added.js';
import { momentMedia } from './media.js';

const DAY = 864e5, n = (sql, ...a) => one(sql, ...a).n || 0;
export const age = (birthdate, now = new Date()) => {
  if (!birthdate) return null;
  const [y, m, d] = birthdate.split('-').map(Number);
  return now.getUTCFullYear() - y - (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d) ? 1 : 0);
};
export const row = (u) => ({
  ...publicUser(u), oldId: u.elu_id, banned: !!u.banned, verifyBlocked: !!u.verify_blocked, onboarded: !!u.onboarded,
  diamonds: u.diamonds, beans: u.beans, coins: u.coins, stock: u.stock, createdAt: u.created_at,
});

const FILTERS = {
  all: '1', vip: `${VIP_END} > now`, verified: 'verified_until > now', sellers: "role = 'seller'", banned: 'banned = 1', new: 'created_at > now - 604800000',
};
const PAGE = 30;
export function findUsers({ q = '', filter = 'all', before = 0 }) {
  if (!FILTERS[filter]) throw new AppError('Unknown filter');
  const words = q.trim(), id = realId(cleanId(words));
  const list = all(`WITH p (words, eid, nick, part, before, now) AS (VALUES (?,?,?,?,?,?)) SELECT users.* FROM users, p WHERE deleted = 0 AND ${FILTERS[filter]}
    AND (words = '' OR hash_id = eid OR elu_id = eid OR handle = nick OR name LIKE part ESCAPE '\\') AND (before = 0 OR id < before) ORDER BY id DESC LIMIT ${PAGE + 1}`,
  words, id, words.replace(/^@/, '').toLowerCase(), `%${words.replace(/[\\%_]/g, '\\$&')}%`, before, Date.now());
  return { users: list.slice(0, PAGE).map(row), more: list.length > PAGE };
}

/** Everything the team can see about one person. Private chats are left out on purpose. */
export function detail(id) {
  const u = getUser(id);
  if (!u || u.deleted) throw new AppError('User not found', 404);
  const p = passOf(id), by = u.invited_by && getUser(u.invited_by);
  return {
    ...row(u), age: age(u.birthdate), login: u.auth_uid.startsWith('dev:') ? 'Test login' : 'Firebase login', link: u.link, vipUntils: vipUntils(u), verifiedUntil: u.verified_until, wearing: worn(u),
    items: ownedItems(id), pass: { season: p.season, points: p.points, level: p.level, levels: p.levels, hasPlus: p.hasPlus },
    counts: {
      followers: n('SELECT COUNT(*) AS n FROM follows WHERE target_id = ?', id), posts: n('SELECT COUNT(*) AS n FROM moments WHERE user_id = ?', id), invited: n('SELECT COUNT(*) AS n FROM users WHERE invited_by = ?', id),
      reports: n("SELECT COUNT(*) AS n FROM reports WHERE target_type = 'user' AND target_id = ?", id), blockedBy: n('SELECT COUNT(*) AS n FROM blocks WHERE target_id = ?', id),
      paid: n("SELECT SUM(price) AS n FROM orders WHERE user_id = ? AND status = 'paid' AND provider != 'test'", id),
    },
    invitedBy: by && !by.deleted ? { id: by.id, name: by.name, eluId: publicUser(by).eluId } : null,
    rooms: all('SELECT id, code, title, emoji FROM rooms WHERE host_id = ? AND closed = 0', id),
    ledger: all('SELECT id, currency, delta, balance, kind, note, created_at AS at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 40', id),
    log: all('SELECT l.id, l.action, l.created_at AS at, u.name FROM admin_log l JOIN users u ON u.id = l.admin_id WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 20', id),
  };
}

/** Changes VIP, badge, pass or inventory. Returns what happened, in words for the activity log. */
export function grant(u, b) {
  const done = [];
  if (b.vip) {
    const { level, days } = b.vip;
    if (days > 0) { addVip(u, level, days * DAY); done.push(`Gave ${days} days of VIP ${level} to`); }
    else { if (!removeVip(u, level)) throw new AppError(`There is no VIP ${level} to remove`); done.push(`Removed VIP ${level} from`); }
  }
  if (b.verifyDays !== undefined) {
    if (b.verifyDays && u.verify_blocked) throw new AppError('The badge is blocked for this person. Allow it first');
    run('UPDATE users SET verified_until = CASE WHEN ? = 0 THEN 0 ELSE MAX(verified_until, ?) + ? END WHERE id = ?', b.verifyDays, Date.now(), b.verifyDays * DAY, u.id);
    done.push(b.verifyDays ? `Gave ${b.verifyDays} days of the verified badge to` : 'Ended the verified badge of');
  }
  if (b.give) {
    const item = itemOf(b.give.id);
    if (!item || ['vip', 'verified'].includes(item.kind)) throw new AppError('Unknown item');
    if (item.kind === 'id' && idOwner(item.id) && idOwner(item.id).id !== u.id) throw new AppError('Someone else has this ID now');
    if (ownedItems(u.id).some((x) => x.id === item.id && !x.until)) throw new AppError('They already have this for good');
    give(u.id, item.id, b.give.days);
    done.push(`Gave ${item.name} (${b.give.days ? `${b.give.days} days` : 'for good'}) to`);
  }
  if (b.take) {
    if (!take(u.id, b.take)) throw new AppError('They don’t have this item');
    done.push(`Took ${itemOf(b.take)?.name || b.take} from`);
  }
  if (b.passPlus) { grantPass(u.id); done.push('Gave Pass Plus to'); }
  // Nobody keeps wearing something they no longer have.
  const now = getUser(u.id);
  for (const k of Object.values(WEAR)) if (now[k] && !owns(now, now[k])) run(`UPDATE users SET ${k} = NULL WHERE id = ?`, u.id);
  return done;
}

// ---- The store: prices and what is on sale. The catalog in code is the starting point; changes are kept in the database. ----
// Gifts have one price, so they use the same edits with a single plan.
const plansOf = (x) => (x.price === undefined ? x.plans && x.plans.map((p) => ({ ...p })) : [{ days: 0, price: x.price }]);
const START = new Map([...STORE, ...economy.gifts].map((x) => [x.id, plansOf(x)]));
const anyOf = (id) => itemOf(id) || economy.gifts.find((x) => x.id === id);
export const nameOf = (id) => anyOf(id)?.name;
function apply(id, edit) {
  const item = anyOf(id), start = START.get(id);
  if (!item || !start) return;
  item.off = !!edit.off;
  if (item.price !== undefined) { item.price = edit.prices?.[0] ?? start[0].price; return; }
  item.plans = start.map((p) => ({ ...p, price: edit.prices?.[p.days] ?? p.price }));
}
export function loadStore() { for (const x of all('SELECT * FROM store_edits')) apply(x.item_id, JSON.parse(x.edit)); }
loadStore();
export function editStore(id, edit) {
  const start = START.get(id);
  if (!start) throw new AppError(anyOf(id) ? 'This item isn’t sold on its own' : 'Unknown item');
  if (Object.keys(edit.prices || {}).some((d) => !start.some((p) => p.days === Number(d)))) throw new AppError('Unknown length');
  run('INSERT OR REPLACE INTO store_edits (item_id, edit) VALUES (?,?)', id, JSON.stringify(edit));
  apply(id, edit);
}
export function addToStore(userId, b) { const item = addItem(userId, b); START.set(item.id, plansOf(item)); return item; }
export function removeFromStore(id) { const item = removeAdded(id); START.delete(id); return item; }
export function inventory() {
  const now = Date.now(), owners = Object.fromEntries(all('SELECT item_id AS id, COUNT(*) AS n FROM owned_items WHERE until = 0 OR until > ? GROUP BY item_id', now).map((x) => [x.id, x.n]));
  const levels = Array(VIP_MAX + 1).fill(0);
  for (const u of all(`SELECT * FROM users WHERE deleted = 0 AND ${VIP_END} > ?`, now)) levels[vipLevel(u, now)]++;
  const given = Object.fromEntries(all("SELECT gift AS id, SUM(qty) AS n FROM gifts WHERE gift != '' GROUP BY gift").map((x) => [x.id, x.n]));
  return [...STORE.map((x) => ({
    ...x, sold: !!START.get(x.id), start: START.get(x.id) || null,
    owners: x.kind === 'vip' ? levels[x.level] : x.kind === 'verified' ? n('SELECT COUNT(*) AS n FROM users WHERE deleted = 0 AND verified_until > ?', now) : owners[x.id] || 0,
  })), ...economy.gifts.map((x) => ({ ...x, kind: 'gift', plans: [{ days: 0, price: x.price }], sold: true, start: START.get(x.id), sent: given[x.id] || 0, owners: 0 }))];
}
export const posts = (before) => all('SELECT * FROM moments WHERE ? = 0 OR id < ? ORDER BY id DESC LIMIT 30', before, before)
  .map((m) => ({ id: m.id, text: m.text, media: momentMedia(m), at: m.created_at, user: publicUser(getUser(m.user_id)) }));
export const openRooms = () => all('SELECT * FROM rooms WHERE closed = 0 ORDER BY id DESC LIMIT 200')
  .map((r) => ({ id: r.id, code: r.code, title: r.title, emoji: r.emoji, photo: r.photo, rules: r.rules, locked: !!r.password, at: r.created_at, host: publicUser(getUser(r.host_id)) }));
