// The real ELU server code, running inside the phone with an in-memory database.
// One person only: no other phones, no voice, no real login or payments.
import './shims.js';
import { run as sql, one } from '../../../server/src/db.js';
import { getUser, loginDev, userFromToken } from '../../../server/src/auth.js';
import { move } from '../../../server/src/wallet.js';
import { createRooms } from '../../../server/src/rooms.js';
import { createGames } from '../../../server/src/games/index.js';
import { createRoutes } from '../../../server/src/routes.js';
import { connect } from '../../../server/src/sockets.js';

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
  const dm = method === 'POST' && /^\/chats\/(\d+)$/.exec(url.pathname);
  if (dm) reply(Number(dm[1]), token);
  return out;
}

export async function openSocket(token) {
  const { id } = await userFromToken(token);
  const listeners = new Map();
  const fire = (e, d) => { for (const fn of [...(listeners.get(e) || [])]) fn(copy(d)); };
  const s = serverSocket(id, (e, d) => setTimeout(() => fire(e, d)));
  const emit = (e, d, cb) => s.handlers[e]?.(copy(d), (r) => { setTimeout(() => cb?.(null, copy(r))); if (e === 'room:gift' && r.ok) thank(d.toId); });
  setTimeout(() => fire('connect'));
  return {
    on: (e, fn) => { if (!listeners.has(e)) listeners.set(e, new Set()); listeners.get(e).add(fn); },
    off: (e, fn) => listeners.get(e)?.delete(fn),
    timeout: () => ({ emit }), close: () => { listeners.clear(); s.disconnect(); },
  };
}

// ---- Demo friends, so the app isn't empty ----
const friends = [];
for (const [name, avatar, text] of [['Riya', '🌸', 'Chai and music tonight?'], ['Kabir', '🎧', 'Who wants a Ludo match?'], ['Meera', '🦋', 'First day on ELU!']]) {
  const { token } = await loginDev(`${name} (demo)`), { id } = await userFromToken(token);
  sql("UPDATE users SET onboarded = 1, avatar = ?, bio = 'Demo friend, not a real person', country = 'India' WHERE id = ?", avatar, id);
  sql('INSERT INTO moments (user_id, text, created_at) VALUES (?,?,?)', id, text, Date.now() - 36e5);
  move(id, 'diamonds', 1000, 'admin', 'Demo');
  friends.push({ id, socket: serverSocket(id, () => {}) });
}
const act = (f, event, data = {}) => new Promise((ok) => f.socket.handlers[event](data, ok));
const [riya, kabir, meera] = friends;
const roomId = rooms.create(getUser(riya.id), { title: 'Demo room', category: 'music', emoji: '🎵' });
for (const f of friends) await act(f, 'room:join', { roomId });
await act(kabir, 'room:sit', { seat: 1 });
await act(meera, 'room:sit', { seat: 3 });

const later = (fn) => setTimeout(() => fn().catch(() => {}), 1200);
function thank(id) { const f = friends.find((x) => x.id === id); if (f) later(() => act(f, 'room:chat', { text: 'Wow, thank you! 🎉' })); }
async function reply(id, token) {
  if (!friends.some((f) => f.id === id)) return;
  const me = await userFromToken(token);
  later(async () => {
    const m = one('SELECT * FROM messages WHERE id = ?', sql('INSERT INTO messages (from_id, to_id, text, created_at) VALUES (?,?,?,?)', id, me.id, 'I’m a demo friend, so this reply is automatic 🙂', Date.now()).lastInsertRowid);
    io.to(`user:${me.id}`).emit('dm', { id: m.id, from: id, to: me.id, text: m.text, at: m.created_at });
    io.to(`user:${me.id}`).emit('me:changed');
  });
}
