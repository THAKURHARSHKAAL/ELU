// The real ELU server code, running inside the phone. The database is saved on the phone too.
// One person only: no other phones, no voice sent anywhere, no real login or payments.
import './shims.js';
import { run as sql, one, all, db } from '../../../server/src/db.js';
import { getUser, loginDev, userFromToken } from '../../../server/src/auth.js';
import { move } from '../../../server/src/wallet.js';
import { createRooms } from '../../../server/src/rooms.js';
import { createGames } from '../../../server/src/games/index.js';
import { createRoutes } from '../../../server/src/routes.js';
import { addMedia, useMedia } from '../../../server/src/media.js';
import { keepLocal } from '../media.js';
import { keepPhoto } from '../photo.js';
import { connect } from '../../../server/src/sockets.js';
import { bump, tasksFor } from '../../../server/src/tasks.js';
import { putInBag } from '../../../server/src/items.js';
import { closeWeeks } from '../../../server/src/social.js';
import { WEEK, dayStart, weekStart } from '../../../server/src/periods.js';

/** So you don't wait 15 minutes or 30 people in the demo. */
function headStart(u) {
  for (const t of tasksFor()) if (t.on && t.n > 1) bump(u.id, t.on, t.n - 1);
  putInBag(u.id, 'box', 2); putInBag(u.id, 'candy', 8); putInBag(u.id, 'clover', 3);
  for (const [i, f] of [friends[0], friends[3], friends[5], friends[1]].entries()) sql('INSERT OR REPLACE INTO visits (owner_id, user_id, n, at) VALUES (?,?,?,?)', u.id, f.id, 4 - i, Date.now() - (i * 50 + 3) * 6e4);
}
const copy = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const sockets = new Map(), groups = new Map();
const target = (names) => ({
  to: (n) => target([...names, n]),
  emit: (event, data) => { for (const id of new Set(names.flatMap((n) => [...(groups.get(n) || [])]))) sockets.get(id)?.deliver(event, data); },
  disconnectSockets: () => { for (const id of [...(groups.get(names[0]) || [])]) sockets.get(id)?.disconnect(); },
});
const io = {
  to: (n) => target([n]), in: (n) => target([n]),
  emit: (event, data) => { for (const s of sockets.values()) s.deliver(event, data); },
  sockets: { sockets, adapter: { rooms: groups } }, engine: { get clientsCount() { return sockets.size; } },
};
const rooms = createRooms(io), games = createGames(io), routes = createRoutes({ io, rooms, games });

function serverSocket(userId, deliver) {
  const handlers = {}, id = crypto.randomUUID();
  const s = {
    id, data: { userId }, handlers, deliver,
    on: (e, fn) => { handlers[e] = fn; },
    join: (n) => { if (!groups.has(n)) groups.set(n, new Set()); groups.get(n).add(id); },
    leave: (n) => { groups.get(n)?.delete(id); if (!groups.get(n)?.size) groups.delete(n); },
    disconnect: () => { if (!sockets.delete(id)) return; for (const n of [...groups.keys()]) s.leave(n); handlers.disconnect?.(); deliver('disconnect'); },
  };
  sockets.set(id, s);
  connect(s, { io, rooms, games });
  return s;
}

export async function request(method, path, body, token) {
  const url = new URL(path, 'http://demo');
  const req = { method, path: url.pathname, query: Object.fromEntries(url.searchParams), body: copy(body), ip: 'demo', headers: { authorization: `Bearer ${token || ''}` } };
  let out;
  const res = { sent: false, json: (x) => { res.sent = true; out = copy(x); } };
  await routes.run(req, res);
  if (!res.sent) throw new Error('Not found');
  if (url.pathname === '/config') out.voice = 'demo';
  // You start with play coins, to try gifts and games.
  if (url.pathname === '/auth/dev' && !body.admin) {
    const u = await userFromToken(out.token);
    if (!u.onboarded) sql("UPDATE users SET name = '' WHERE id = ?", u.id); // 'google' or a phone number isn't a name
    if (!one("SELECT 1 AS x FROM ledger WHERE user_id = ? AND note = 'Demo'", u.id)) { move(u.id, 'coins', 50000, 'admin', 'Demo'); headStart(u); if (out.user) out.user.coins = 50000; if (out.me) out.me.coins = 50000; }
  }
  const dm = method === 'POST' && /^\/chats\/(\d+)$/.exec(url.pathname);
  if (dm) reply(Number(dm[1]), token);
  if (method === 'POST' && url.pathname === '/cp/ask') sayYes(token);
  if (method === 'POST' && url.pathname.startsWith('/agency/')) agencyYes(url.pathname, token);
  const fam = method === 'POST' && /^\/family\/(\d+)\/join$/.exec(url.pathname);
  if (method === 'POST' && url.pathname === '/mine/feedback') answer(token);
  if (fam) welcome(Number(fam[1]), token);
  return out;
}

export async function openSocket(token) {
  const { id } = await userFromToken(token);
  const listeners = new Map();
  const fire = (e, d) => { for (const fn of [...(listeners.get(e) || [])]) fn(copy(d)); };
  const s = serverSocket(id, (e, d) => setTimeout(() => fire(e, d)));
  const emit = (e, d, cb) => s.handlers[e]?.(copy(d), (r) => { setTimeout(() => cb?.(null, copy(r))); if (e === 'room:join' && r.ok) walkIn(d.roomId, id); if (e === 'room:gift' && r.ok) thank(d.toIds, id); if (r.ok) joinIn(e, d, id); });
  setTimeout(() => fire('connect'));
  return {
    on: (e, fn) => { if (!listeners.has(e)) listeners.set(e, new Set()); listeners.get(e).add(fn); },
    off: (e, fn) => listeners.get(e)?.delete(fn),
    timeout: () => ({ emit }), close: () => { listeners.clear(); s.disconnect(); },
  };
}

// Before 1.9 every login in the test app was an admin. Now only the admin login is.
sql("UPDATE users SET role = 'user' WHERE role = 'admin' AND auth_uid != 'dev:admin'");

// ---- Demo friends, so the app isn't empty ----
const friends = [], again = !!one("SELECT 1 AS x FROM users WHERE auth_uid = 'dev:riya (demo)'"); // again: the phone kept everything from last time
for (const [name, avatar, text, country] of [['Riya', 'c:ella', 'Chai and music tonight?', 'India'], ['Kabir', 'c:kabir', 'Who wants a Ludo match?', 'India'], ['Meera', 'c:meera', 'First day on ELU!', 'India'],
  ['Dewi', 'c:sana', 'Karaoke later?', 'Indonesia'], ['Omar', 'c:rayan', 'Good evening all', 'Egypt'], ['Lina', 'c:zoya', 'New here, say hi', 'Egypt'], ['Joao', 'c:malik', 'Dominoes, anyone?', 'Brazil'], ['Aarav', 'c:arjun', 'New voice room soon', 'India'], ['Sofia', 'c:claire', 'Hola from Madrid', 'Spain']]) {
  const { token } = await loginDev(`${name} (demo)`), { id } = await userFromToken(token);
  friends.push({ id, socket: serverSocket(id, () => {}) });
  if (again) continue;
  sql("UPDATE users SET onboarded = 1, avatar = ?, bio = 'Demo friend, not a real person', country = ? WHERE id = ?", avatar, country, id);
  sql('INSERT INTO moments (user_id, text, created_at) VALUES (?,?,?)', id, text, Date.now() - 36e5);
  move(id, 'coins', 1000, 'admin', 'Demo');
}
const MONTH = Date.now() + 30 * 864e5;
if (!again) {
sql("UPDATE users SET verified_until = ?, profession = 'Voice host', handle = 'omar.demo', cover = 'violet' WHERE id = ?", Date.now() + 30 * 864e5, friends[4].id);
sql("UPDATE users SET profession = 'Dancer', handle = 'riya.demo', cover = 'sunset' WHERE id = ?", friends[0].id);
sql("UPDATE users SET vip2_until = ?, frame = 'frame-vip2', bubble = 'bubble-gold' WHERE id = ?", MONTH, friends[0].id);
sql("UPDATE users SET vip3_until = ?, frame = 'frame-vip3', entry = 'entry-nova', bubble = 'bubble-gold' WHERE id = ?", MONTH, friends[5].id);
for (const [i, item] of [[1, 'frame-ember'], [2, 'frame-petal'], [3, 'frame-wave'], [4, 'frame-star']]) { sql('INSERT INTO owned_items (user_id, item_id, until) VALUES (?,?,?)', friends[i].id, item, MONTH); sql('UPDATE users SET frame = ? WHERE id = ?', item, friends[i].id); }
for (const [i, a, b] of [[0, 420, 1310], [1, 780, 960], [2, 350, 1740], [3, 610, 880]]) for (const [type, score] of [['slash', a], ['match', b]]) sql('INSERT INTO arcade (id, user_id, type, seed, score, created_at) VALUES (?,?,?,1,?,?)', crypto.randomUUID(), friends[i].id, type, score, Date.now());
// What levels, SVIP and badges look like on other people.
for (const [i, bought, sent, got, more] of [[0, 20000, 48000, 160000, "badges = '[\"charm2\",\"wealth1\"]', plate = 'plate-star', ring = 'ring-love', page = 'page-love'"], [5, 300000, 420000, 90000, "frame = 'frame-svip6', entry = 'entry-svip6', bubble = 'bubble-svip6', ring = 'ring-svip6', page = 'page-svip6', plate = 'plate-svip'"], [4, 6000, 16000, 62000, "frame = 'frame-svip2', ring = 'ring-svip2', plate = 'plate-idol'"], [1, 0, 41000, 3000, "ring = 'ring-sun', card = 'card-moon', box = 'box-royal'"], [7, 1500, 2500, 900, "frame = 'frame-svip1'"]])
  sql(`UPDATE users SET recharged = ?, gift_sent = ?, gift_got = ?, ${more} WHERE id = ?`, bought, sent, got, friends[i].id);
for (const [i, item] of [[0, 'ring-love'], [0, 'page-love'], [1, 'ring-sun'], [1, 'card-moon'], [1, 'box-royal']]) sql('INSERT INTO owned_items (user_id, item_id, until) VALUES (?,?,?)', friends[i].id, item, MONTH);
}
const act = (f, event, data = {}) => new Promise((ok) => f.socket.handlers[event](data, ok));
const [riya, kabir, meera, dewi, omar, lina, joao, aarav, sofia] = friends;
const roomFor = (f, x) => one('SELECT id FROM rooms WHERE host_id = ? AND closed = 0 ORDER BY id', f.id)?.id || rooms.create(getUser(f.id), x);
const roomId = roomFor(riya, { title: 'Demo room', category: 'music', emoji: '🎵', theme: 'berry', rules: 'A demo room. Say hi and send a gift.' });
for (const f of [riya, kabir, meera]) await act(f, 'room:join', { roomId });
for (const [host, title, category, emoji, guests, theme, rules] of [[dewi, 'Demo karaoke', 'karaoke', '🎤', [], 'dusk', 'One song each, then pass the mic.'], [omar, 'Demo late night chat', 'chat', '🌙', [lina], 'night', 'Quiet talks only.'], [joao, 'Demo game table', 'games', '🎮', [], 'forest', 'Ludo and dominoes all day.']]) {
  const id = roomFor(host, { title, category, emoji, theme, rules });
  for (const f of [host, ...guests]) await act(f, 'room:join', { roomId: id });
}
await act(kabir, 'room:sit', { seat: 1 });
await act(meera, 'room:sit', { seat: 3 });

await act(riya, 'room:music', { track: 'lofi' });
if (!again) { await act(riya, 'room:gift', { toId: meera.id, giftId: 'heart', qty: 5 }); await act(omar, 'room:gift', { toId: lina.id, giftId: 'ring', qty: 1 }); }
// Demo friends use the same requests as real people.
const as = async (f, method, path, body) => { const { token } = await loginDev(`${getUser(f.id).name}`); return request(method, path, body, token); };
if (!again) {
for (const f of friends) move(f.id, 'coins', 1000, 'admin', 'Demo');
const { id: stars } = await as(omar, 'POST', '/family/create', { name: 'Demo Stars', emoji: '⭐', notice: 'A demo family. Ask to join and the leader says yes.' });
await as(lina, 'POST', `/family/${stars}/join`); await as(omar, 'POST', `/family/${stars}/member`, { userId: lina.id, accept: true });
await as(kabir, 'POST', '/family/create', { name: 'Demo Gamers', emoji: '🎮' });
await as(kabir, 'POST', '/cp/ask', { userId: meera.id }); await as(meera, 'POST', '/cp/ask', { userId: kabir.id });
await act(kabir, 'room:gift', { toId: meera.id, giftId: 'ring', qty: 1 });

// Three couples, older gifts, purchases, boxes and wins, so every leaderboard has someone on it.
for (const [a, b] of [[omar, lina], [dewi, aarav]]) { await as(a, 'POST', '/cp/ask', { userId: b.id }); await as(b, 'POST', '/cp/ask', { userId: a.id }); }
for (const [f, weeks] of [[kabir, 7], [omar, 4], [dewi, 2]]) sql("UPDATE couples SET created_at = ? WHERE status = 'active' AND (a = ? OR b = ?)", weekStart() - weeks * WEEK + 5e6, f.id, f.id);
}
const demoGift = (from, to, gift, cost, qty, at, host) => sql('INSERT INTO gifts (from_id, to_id, room_id, cost, gift, qty, created_at) VALUES (?,?,?,?,?,?,?)', from.id, to.id, host ? one('SELECT id FROM rooms WHERE host_id = ?', host.id).id : null, cost * qty, gift, qty, at);
const NOW = Date.now(), LASTS = [[kabir, meera], [kabir, meera], [omar, lina], [kabir, meera], [omar, lina], [dewi, aarav]];
if (!again) LASTS.forEach(([a, b], i) => demoGift(a, b, 'castle', 1000, 2, weekStart() - (6 - i) * WEEK + 3 * 864e5));
const demoLedger = (f, currency, delta, kind) => sql("INSERT INTO ledger (user_id, currency, delta, balance, kind, note, created_at) VALUES (?,?,?,0,?,'Demo',?)", f.id, currency, delta, kind, NOW - 6e4);
// Every day has its own gifts and wins, so the daily boards are never empty.
if (!one('SELECT 1 AS x FROM gifts WHERE created_at >= ? AND from_id = ?', dayStart() - 6e4, sofia.id)) {
for (const [a, b, gift, cost, qty, host] of [[lina, omar, 'rocket', 5000, 2, omar], [omar, lina, 'crown', 2000, 1, omar], [kabir, meera, 'car', 500, 3, riya], [aarav, dewi, 'cake', 200, 4, dewi], [riya, joao, 'car', 500, 2, joao], [sofia, riya, 'cake', 200, 2, riya], [joao, sofia, 'heart', 50, 4, joao]]) demoGift(a, b, gift, cost, qty, NOW - 6e4, host);
[lina, riya, omar, kabir, sofia].forEach((f, i) => demoLedger(f, 'coins', [12500, 5800, 2800, 1080, 520][i], 'purchase'));
[omar, lina, dewi, riya].forEach((f, i) => demoLedger(f, 'coins', -[5000, 2000, 1000, 500][i], 'box_out'));
[joao, kabir, meera, dewi, sofia, aarav].forEach((f, i) => { for (let n = [12, 9, 7, 4, 2, 1][i]; n > 0; n--) sql('INSERT INTO game_wins VALUES (?,?)', f.id, NOW - 6e4); });
}
if (!again) { sql('DELETE FROM cp_weeks'); closeWeeks(); }

// Two moments with pictures, and one that shares a room.
const PICS = import.meta.glob('./*.jpg', { eager: true, query: '?url', import: 'default' });
async function postPic(f, file, text) {
  const blob = await (await fetch(PICS[`./${file}.jpg`])).blob(), data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  const m = addMedia(f.id, data); keepLocal(m.id, PICS[`./${file}.jpg`]);
  sql('INSERT INTO moments (user_id, text, media, created_at) VALUES (?,?,?,?)', f.id, text, JSON.stringify(useMedia(f.id, [m.id])), Date.now() - 6e5);
}
if (!again) { await postPic(meera, 'cake', 'Birthday cake is ready 🎂'); await postPic(riya, 'chai', 'Chai break. Who’s in?');
sql('INSERT INTO moments (user_id, text, room_id, created_at) VALUES (?,?,?,?)', kabir.id, 'We’re live, come and sing', roomId, Date.now() - 3e5); }

// Parties in the demo rooms, a few comments, and an agency to join.
const roomOf = (f) => one('SELECT id FROM rooms WHERE host_id = ? AND closed = 0', f.id).id;
async function party(f, hours, title, about) { await as(f, 'POST', '/events', { title, about, at: Date.now() + hours * 36e5, roomId: roomOf(f) }); }
if (!one('SELECT 1 AS x FROM events WHERE starts_at > ?', NOW)) { await party(dewi, 3, 'Karaoke night', 'Bring your best song. Winner picks the next one.'); await party(riya, 26, 'Riya’s birthday party', 'Cake, music and lucky boxes.');
for (const [i, f] of [kabir, omar, lina].entries()) { const [e] = all('SELECT id FROM events ORDER BY starts_at'); if (i < 2) await as(f, 'POST', `/events/${e.id}/remind`); } }
if (!again) {
const cake = one("SELECT id FROM moments WHERE text LIKE 'Birthday cake%'").id;
await as(kabir, 'POST', `/moments/${cake}/comments`, { text: 'Save me a slice!' }); await as(sofia, 'POST', `/moments/${cake}/comments`, { text: 'So pretty 😍' });
await as(omar, 'POST', '/agency/open', { name: 'Demo Star Agency' }); sql("UPDATE agencies SET status = 'open'");
await as(omar, 'POST', '/agency/invite', { eluId: getUser(lina.id).hash_id }); await as(lina, 'POST', '/agency/answer', { yes: true });
}
// Pictures from last time.
for (const p of all('SELECT id, data FROM photos')) keepPhoto(p.id, `data:image/jpeg;base64,${p.data}`);
if (again) for (const m of all('SELECT id, mime, data FROM media')) keepLocal(m.id, `data:${m.mime};base64,${m.data}`);
db.ready = true; db.dirty = true;

/** Demo friends take part in what you start. */
let boxed = false;
function joinIn(event, d, uid) {
  const id = rooms.roomOf(uid), here = friends.filter((f) => rooms.roomOf(f.id) === id);
  if (!id || !here.length) return;
  const soon = (ms, fn) => setTimeout(() => { if (rooms.roomOf(uid) === id) fn(); }, ms);
  if (event === 'room:join' && !boxed && one('SELECT host_id FROM rooms WHERE id = ?', id).host_id !== uid) { boxed = true; const f = here.find((x) => x.id === riya.id) || here[0]; soon(6000, () => act(f, 'room:emoji', { id: 'wave' })); soon(12_000, () => act(f, 'room:box', { total: 100, parts: 5, wait: 0 })); soon(16_000, () => act(here.at(-1), 'room:sound', { id: 'clapping' })); }
  if (event === 'room:box') here.forEach((f, i) => soon(d.wait * 1000 + 2500 + i * 900, async () => { const box = one('SELECT id FROM lucky_boxes WHERE user_id = ? AND open = 1 ORDER BY id DESC', uid); if (box) await act(f, 'room:box:take', { id: box.id }); }));
  if (event === 'room:wheel' && d.do === 'open') here.forEach((f, i) => soon(900 + i * 700, () => act(f, 'room:wheel', { do: 'join' })));
  if (event === 'room:emoji') soon(1500, () => act(here[0], 'room:emoji', { id: ['mimi', 'sunny', 'laugh', 'heart'][Math.floor(Math.random() * 4)] }));
  if (event === 'room:look' && d.mic === 'ask') { const f = [lina, omar, dewi].find((x) => rooms.roomOf(x.id) !== id); if (f) soon(2500, async () => { await act(f, 'room:join', { roomId: id }); await act(f, 'room:sit', { seat: 4 }); }); }
  if (event === 'room:bring') { const f = here.find((x) => x.id === d.userId); if (f) soon(1200, () => act(f, 'room:sit', { seat: -1 })); }
}
/** In the demo nobody checks agencies by hand: a new one opens by itself, and friends say yes. */
async function agencyYes(path, token) {
  const me = await userFromToken(token), say = () => { io.to(`user:${me.id}`).emit('me:changed'); };
  if (path === '/agency/open') later(async () => { sql("UPDATE agencies SET status = 'open' WHERE owner_id = ?", me.id); sql("INSERT INTO notifications (user_id, text, link, created_at) VALUES (?,'Your agency is open. In the demo this happens by itself','/agency',?)", me.id, Date.now()); say(); });
  if (path === '/agency/invite') later(async () => { for (const h of all("SELECT user_id FROM agency_hosts h JOIN agencies a ON a.id = h.agency_id WHERE a.owner_id = ? AND h.status = 'invited'", me.id)) { const f = friends.find((x) => x.id === h.user_id); if (f) await as(f, 'POST', '/agency/answer', { yes: true }); } });
  if (path === '/agency/ask') later(() => as(omar, 'POST', '/agency/host', { userId: me.id, yes: true }));
}

/** In the demo the team answers by itself. */
async function answer(token) {
  const me = await userFromToken(token);
  later(async () => { sql("UPDATE feedback SET status = 'closed', reply = 'Thank you! In the demo this answer comes by itself.' WHERE user_id = ? AND status = 'open'", me.id); sql("INSERT INTO notifications (user_id, text, link, created_at) VALUES (?,'The ELU team answered your feedback','/feedback',?)", me.id, Date.now()); io.to(`user:${me.id}`).emit('me:changed'); });
}
function later(fn) { setTimeout(() => fn().catch(() => {}), 1200); }
async function sayYes(token) {
  const me = await userFromToken(token);
  later(async () => { for (const c of all("SELECT * FROM couples WHERE a = ? AND status = 'pending'", me.id)) { const f = friends.find((x) => x.id === c.b); if (f) await as(f, 'POST', '/cp/answer', { id: c.id, yes: true }); } });
}
async function welcome(family, token) {
  const me = await userFromToken(token), f = friends.find((x) => x.id === one('SELECT owner_id FROM families WHERE id = ?', family)?.owner_id);
  if (f) later(() => as(f, 'POST', `/family/${family}/member`, { userId: me.id, accept: true }));
}
/** Lina walks into the first room you open, so you can see an entry effect. */
let walked = false;
function walkIn(id, uid) {
  const r = one('SELECT host_id FROM rooms WHERE id = ?', id);
  // Friends come to your own room, so you can try being the host.
  if (r.host_id === uid) for (const [i, f] of [aarav, sofia].entries()) setTimeout(async () => { if (rooms.roomOf(uid) !== id || rooms.roomOf(f.id) === id) return; await act(f, 'room:join', { roomId: id }); await act(f, 'room:sit', { seat: i + 1 }); if (!i) await act(f, 'room:chat', { text: 'Nice room! 👋' }); }, 1500 + i * 1500);
  if (walked || id !== roomId) return; walked = true;
  // Riya makes you an admin of the demo room, so you can try that too.
  setTimeout(() => { if (rooms.roomOf(uid) === id) act(riya, 'room:admin', { userId: uid, on: true }); }, 9000);
  setTimeout(() => act(lina, 'room:join', { roomId: id }).then(() => act(lina, 'room:chat', { text: 'Hello everyone! 👋' })), 3500);
}
let thanked = 0;
function thank(ids = [], from) { const f = friends.find((x) => ids.includes(x.id) && x.id !== from); if (f && Date.now() - thanked > 8000) { thanked = Date.now(); later(() => act(f, 'room:chat', { text: 'Wow, thank you! 🎉' })); } }
async function reply(id, token) {
  if (!friends.some((f) => f.id === id)) return;
  const me = await userFromToken(token);
  later(async () => {
    const m = one('SELECT * FROM messages WHERE id = ?', sql('INSERT INTO messages (from_id, to_id, text, created_at) VALUES (?,?,?,?)', id, me.id, 'I’m a demo friend, so this reply is automatic 🙂', Date.now()).lastInsertRowid);
    io.to(`user:${me.id}`).emit('dm', { id: m.id, from: id, to: me.id, text: m.text, at: m.created_at });
    io.to(`user:${me.id}`).emit('me:changed');
  });
}
