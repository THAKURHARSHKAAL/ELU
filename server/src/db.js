import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.js';
import { OLD_AVATARS } from './avatars.js';
import { newHashId } from './ids.js';

if (config.dbPath !== ':memory:') mkdirSync(dirname(config.dbPath), { recursive: true });
export const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, auth_uid TEXT NOT NULL UNIQUE, elu_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '🙂', bio TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '', birthdate TEXT, onboarded INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','seller','admin')),
  banned INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  gift_sent INTEGER NOT NULL DEFAULT 0, vip_until INTEGER NOT NULL DEFAULT 0,
  frame TEXT, last_daily TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), currency TEXT NOT NULL,
  delta INTEGER NOT NULL, balance INTEGER NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, id);
CREATE INDEX IF NOT EXISTS ledger_kind ON ledger(kind, created_at);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), pack_id TEXT NOT NULL,
  coins INTEGER NOT NULL, price INTEGER NOT NULL, currency TEXT NOT NULL, provider TEXT NOT NULL,
  provider_ref TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_ref ON orders(provider_ref);
CREATE TABLE IF NOT EXISTS game_wins (user_id INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS game_wins_at ON game_wins(at, user_id);
CREATE TABLE IF NOT EXISTS owned_items (user_id INTEGER NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY (user_id, item_id));
CREATE TABLE IF NOT EXISTS pass (user_id INTEGER NOT NULL, season TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, plus INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, season));
CREATE TABLE IF NOT EXISTS pass_daily (user_id INTEGER NOT NULL, day TEXT NOT NULL, task TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, day, task));
CREATE TABLE IF NOT EXISTS pass_rewards (user_id INTEGER NOT NULL, season TEXT NOT NULL, level INTEGER NOT NULL, side TEXT NOT NULL, PRIMARY KEY (user_id, season, level, side));
CREATE TABLE IF NOT EXISTS arcade (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, type TEXT NOT NULL, seed INTEGER NOT NULL, score INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS arcade_best ON arcade(type, created_at, score);
CREATE INDEX IF NOT EXISTS arcade_user ON arcade(user_id, type, score);
CREATE TABLE IF NOT EXISTS follows (user_id INTEGER NOT NULL, target_id INTEGER NOT NULL, PRIMARY KEY (user_id, target_id));
CREATE INDEX IF NOT EXISTS follows_target ON follows(target_id);
CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL, target_id INTEGER NOT NULL, PRIMARY KEY (user_id, target_id));
CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, category TEXT NOT NULL, emoji TEXT NOT NULL,
  host_id INTEGER NOT NULL REFERENCES users(id), password TEXT, closed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, text TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_from ON messages(from_id, to_id, id);
CREATE INDEX IF NOT EXISTS messages_to ON messages(to_id, from_id, id);
CREATE TABLE IF NOT EXISTS moments (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS moment_likes (moment_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (moment_id, user_id));
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, text TEXT NOT NULL, link TEXT, read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, id);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY, reporter_id INTEGER NOT NULL, target_type TEXT NOT NULL, target_id INTEGER NOT NULL,
  reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, stake INTEGER NOT NULL, players TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS gifts (id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, room_id INTEGER, cost INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS gifts_from ON gifts(from_id, created_at);
CREATE INDEX IF NOT EXISTS gifts_time ON gifts(created_at, room_id);
CREATE TABLE IF NOT EXISTS families (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, emoji TEXT NOT NULL, notice TEXT NOT NULL DEFAULT '', owner_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS family_members (user_id INTEGER PRIMARY KEY, family_id INTEGER NOT NULL, status TEXT NOT NULL, joined_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS family_members_family ON family_members(family_id);
CREATE TABLE IF NOT EXISTS couples (id INTEGER PRIMARY KEY, a INTEGER NOT NULL, b INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cp_weeks (week INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS cp_tops (week INTEGER NOT NULL, place INTEGER NOT NULL, a INTEGER NOT NULL, b INTEGER NOT NULL, since INTEGER NOT NULL, rewarded INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (week, place));
CREATE TABLE IF NOT EXISTS cp_claims (couple_id INTEGER NOT NULL, step INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (couple_id, step, user_id));
CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS photos_user ON photos(user_id);
CREATE TABLE IF NOT EXISTS room_visits (user_id INTEGER NOT NULL, room_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, room_id));
CREATE TABLE IF NOT EXISTS room_members (user_id INTEGER NOT NULL, room_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, room_id));
CREATE INDEX IF NOT EXISTS room_members_room ON room_members(room_id);
CREATE TABLE IF NOT EXISTS room_admins (room_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (room_id, user_id));
CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL, size INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS media_user ON media(user_id);
CREATE TABLE IF NOT EXISTS added_items (id TEXT PRIMARY KEY, item TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS room_bans (room_id INTEGER NOT NULL, user_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (room_id, user_id));
CREATE TABLE IF NOT EXISTS lucky_boxes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, room_id INTEGER NOT NULL, total INTEGER NOT NULL, left INTEGER NOT NULL, open INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS moment_comments (id INTEGER PRIMARY KEY, moment_id INTEGER NOT NULL, user_id INTEGER NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS moment_comments_moment ON moment_comments(moment_id);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, room_id INTEGER NOT NULL, title TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', poster TEXT NOT NULL DEFAULT '', starts_at INTEGER NOT NULL, told INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS event_fans (event_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (event_id, user_id));
CREATE TABLE IF NOT EXISTS agencies (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, owner_id INTEGER NOT NULL UNIQUE, bd_id INTEGER, status TEXT NOT NULL DEFAULT 'waiting', due INTEGER NOT NULL DEFAULT 0, bd_due INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS agency_hosts (user_id INTEGER PRIMARY KEY, agency_id INTEGER NOT NULL, status TEXT NOT NULL, joined_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS agency_hosts_agency ON agency_hosts(agency_id);
CREATE TABLE IF NOT EXISTS bag (user_id INTEGER NOT NULL, item TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, item));
CREATE TABLE IF NOT EXISTS visits (owner_id INTEGER NOT NULL, user_id INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL, PRIMARY KEY (owner_id, user_id));
CREATE INDEX IF NOT EXISTS visits_user ON visits(user_id, at);
CREATE TABLE IF NOT EXISTS task_daily (user_id INTEGER NOT NULL, day TEXT NOT NULL, task TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (user_id, day, task));
CREATE TABLE IF NOT EXISTS task_claims (user_id INTEGER NOT NULL, task TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, task));
CREATE INDEX IF NOT EXISTS task_claims_task ON task_claims(task);
CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, reason TEXT NOT NULL, text TEXT NOT NULL, media TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', reply TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS agency_log (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, agency_id INTEGER NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS store_edits (item_id TEXT PRIMARY KEY, edit TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY, admin_id INTEGER NOT NULL, action TEXT NOT NULL, created_at INTEGER NOT NULL);
`);

const cache = new Map();
const prep = (sql) => cache.get(sql) || (cache.set(sql, db.prepare(sql)), cache.get(sql));
export const one = (sql, ...a) => prep(sql).get(...a);
export const all = (sql, ...a) => prep(sql).all(...a);
export const run = (sql, ...a) => prep(sql).run(...a);
export const tx = (fn) => db.transaction(fn).immediate();

// Columns added after the first release, so older databases keep working.
const have = new Set(all("SELECT name FROM pragma_table_info('users')").map((c) => c.name));
for (const [table, columns] of Object.entries({ rooms: ['photo', 'rules', 'country', 'theme', 'layout', 'mic', 'wall', 'skin'], messages: ['card'], gifts: ['gift', 'qty'], moments: ['media', 'room_id', 'shares'], arcade: ['boosts'] })) {
  const old = new Set(all('SELECT name FROM pragma_table_info(?)', table).map((c) => c.name));
  for (const c of columns) if (!old.has(c)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${c} ${{ qty: 'INTEGER NOT NULL DEFAULT 1', boosts: 'INTEGER NOT NULL DEFAULT 0', room_id: 'INTEGER', shares: 'INTEGER NOT NULL DEFAULT 0', layout: 'INTEGER NOT NULL DEFAULT 9' }[c] || "TEXT NOT NULL DEFAULT ''"}`);
}
db.exec('CREATE INDEX IF NOT EXISTS gifts_room ON gifts(room_id, created_at)');
for (const [name, type] of [['gender', "TEXT NOT NULL DEFAULT ''"], ['invited_by', 'INTEGER'], ['handle', 'TEXT'], ['profession', "TEXT NOT NULL DEFAULT ''"], ['link', "TEXT NOT NULL DEFAULT ''"], ['cover', "TEXT NOT NULL DEFAULT 'aqua'"],
  ['verified_until', 'INTEGER NOT NULL DEFAULT 0'], ['verify_blocked', 'INTEGER NOT NULL DEFAULT 0'],
  ['vip2_until', 'INTEGER NOT NULL DEFAULT 0'], ['vip3_until', 'INTEGER NOT NULL DEFAULT 0'], ['entry', 'TEXT'], ['bubble', 'TEXT'], ['hash_id', 'TEXT'], ['seen_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['vip4_until', 'INTEGER NOT NULL DEFAULT 0'], ['vip5_until', 'INTEGER NOT NULL DEFAULT 0'], ['ring', 'TEXT'], ['page', 'TEXT'], ['card', 'TEXT'], ['box', 'TEXT'], ['plate', 'TEXT'], ['nice', 'TEXT'], ['badges', "TEXT NOT NULL DEFAULT '[]'"],
  ['recharged', 'INTEGER NOT NULL DEFAULT 0'], ['gift_got', 'INTEGER NOT NULL DEFAULT 0'], ['no_strangers', 'INTEGER NOT NULL DEFAULT 0'], ['incognito', 'INTEGER NOT NULL DEFAULT 0'], ['hide_svip', 'INTEGER NOT NULL DEFAULT 0'],
  ['chats_from', 'INTEGER NOT NULL DEFAULT 0'], ['visits_seen', 'INTEGER NOT NULL DEFAULT 0']]) if (!have.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
// Counted from the history once; after that every purchase and gift adds to them.
if (!have.has('recharged')) db.exec("UPDATE users SET recharged = MAX(0, (SELECT COALESCE(SUM(delta), 0) FROM ledger l WHERE l.user_id = users.id AND l.currency = 'diamonds' AND l.kind IN ('purchase', 'seller_in', 'refund')))");
if (!have.has('gift_got')) db.exec('UPDATE users SET gift_got = (SELECT COALESCE(SUM(cost), 0) FROM gifts g WHERE g.to_id = users.id)');
if (!one("SELECT 1 FROM pragma_table_info('owned_items') WHERE name = 'until'")) db.exec('ALTER TABLE owned_items ADD COLUMN until INTEGER NOT NULL DEFAULT 0'); // 0 = for good
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_handle ON users(handle)');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_hash ON users(hash_id)');
if (!one("SELECT 1 FROM pragma_table_info('admin_log') WHERE name = 'user_id'")) db.exec('ALTER TABLE admin_log ADD COLUMN user_id INTEGER');
/** A hash ID nobody has yet. */
export function freeHashId() { let id; do id = newHashId(); while (one('SELECT 1 FROM users WHERE hash_id = ?', id)); return id; }
/** Gives a number to everyone without a hash ID, and to everyone whose ID still has letters in it. */
export function numberIds() {
  for (const u of all("SELECT id FROM users WHERE hash_id IS NULL OR hash_id GLOB '*[^0-9]*'")) run('UPDATE users SET hash_id = ? WHERE id = ?', freeHashId(), u.id);
}
/** ELU had diamonds, beans and free play coins before. Now there are only coins: a diamond is one, two beans are one, and ten play coins are one. */
if (have.has('diamonds')) tx(() => {
  const now = Date.now();
  for (const g of all("SELECT id, stake, players FROM games WHERE status = 'playing'")) {
    for (const id of JSON.parse(g.players)) run('UPDATE users SET coins = coins + ? WHERE id = ?', g.stake, id);
    run("UPDATE games SET status = 'refunded' WHERE id = ?", g.id);
  }
  for (const w of all("SELECT id, user_id, beans FROM withdrawals WHERE status = 'pending'")) {
    run('UPDATE users SET beans = beans + ? WHERE id = ?', w.beans, w.user_id);
    run("UPDATE withdrawals SET status = 'rejected' WHERE id = ?", w.id);
  }
  run("INSERT INTO game_wins SELECT user_id, created_at FROM ledger WHERE kind = 'game_win'");
  run("UPDATE ledger SET currency = 'play' WHERE currency = 'coins'");
  run('UPDATE users SET coins = coins / 10 + diamonds + beans / 2');
  run("INSERT INTO ledger (user_id, currency, delta, balance, kind, note, created_at) SELECT id, 'coins', coins, coins, 'merged', 'Everything you had, as coins', ? FROM users WHERE coins > 0", now);
  db.exec('ALTER TABLE users DROP COLUMN diamonds; ALTER TABLE users DROP COLUMN beans; ALTER TABLE orders RENAME COLUMN diamonds TO coins');
});
tx(() => {
  numberIds();
  // Characters from the first version, and who they are now.
  for (const [old, now] of Object.entries(OLD_AVATARS)) run('UPDATE users SET avatar = ? WHERE avatar = ?', `c:${now}`, `c:${old}`);
});

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
