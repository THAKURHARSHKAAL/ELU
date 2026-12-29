import { randomInt, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { one, run, all, AppError } from './db.js';
import { publicUser, getUser } from './auth.js';
import { sendGift } from './wallet.js';
import { usePhoto } from './photos.js';
import { voiceToken, setSpeaker, dropFromVoice, voiceEnabled } from './voice.js';

export const CATEGORIES = ['chat', 'music', 'games', 'karaoke', 'friends', 'pk'];
const SEATS = 9; // seat 0 belongs to the host
const GRACE_MS = 15_000, PK_MS = 3 * 60_000;
const live = new Map(); // roomId -> state

const hash = (pw, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`;
const verify = (pw, stored) => timingSafeEqual(Buffer.from(hash(pw, stored.split(':')[0])), Buffer.from(stored));

export function createRooms(io) {
  const chan = (id) => `room:${id}`;
  const getRoom = (id) => one('SELECT * FROM rooms WHERE id = ? AND closed = 0', id);

  const giftsSince = (id, ms) => one('SELECT COALESCE(SUM(cost), 0) AS n FROM gifts WHERE created_at > ? AND room_id = ?', Date.now() - ms, id).n;
  /** Today's gifts plus 10 for each person here. */
  const heat = (id) => giftsSince(id, 864e5) + 10 * (live.get(id)?.members.size || 0);

  function state(r) {
    const s = live.get(r.id);
    return {
      id: r.id, code: r.code, title: r.title, category: r.category, emoji: r.emoji, hostId: r.host_id, locked: !!r.password, photo: r.photo, heat: heat(r.id),
      members: [...s.members.values()].map((m) => m.user),
      seats: s.seats.map((x) => x && { userId: x.userId, muted: x.muted, hostMuted: x.hostMuted }),
      pk: s.pk && { a: s.pk.a, b: s.pk.b, endsAt: s.pk.endsAt, over: s.pk.over }, now: Date.now(),
    };
  }
  const push = (id) => { const r = getRoom(id); if (r && live.has(id)) io.to(chan(id)).emit('room:state', state(r)); };
  const system = (id, text) => chat(id, { system: true, text });
  function chat(id, msg) {
    const m = { id: `${Date.now()}-${randomInt(1e9)}`, at: Date.now(), ...msg }, s = live.get(id);
    if (!s) return;
    s.chat.push(m); if (s.chat.length > 50) s.chat.shift();
    io.to(chan(id)).emit('room:message', m);
  }
  const roomOf = (userId) => { for (const [id, s] of live) if (s.members.has(userId)) return id; return null; };
  function ctx(userId, hostOnly) {
    const id = roomOf(userId), r = id && getRoom(id);
    if (!r) throw new AppError('You are not in a room');
    if (hostOnly && r.host_id !== userId) throw new AppError('Only the host can do this', 403);
    return { id, r, s: live.get(id) };
  }

  function create(user, { title, category, emoji, password, photo }) {
    let code;
    do code = String(randomInt(100000, 1000000)); while (one('SELECT 1 FROM rooms WHERE code = ?', code));
    if (one('SELECT COUNT(*) AS n FROM rooms WHERE host_id = ? AND closed = 0', user.id).n >= 5) throw new AppError('You can have up to 5 rooms. Close one first');
    return Number(run('INSERT INTO rooms (photo, code, title, category, emoji, host_id, password, created_at) VALUES (?,?,?,?,?,?,?,?)', usePhoto(user.id, photo),
      code, title, category, emoji, user.id, password ? hash(password) : null, Date.now()).lastInsertRowid);
  }

  function list({ category, q, mine, following, country, sort, userId }) {
    const rows = all(`SELECT r.*, u.name AS host_name, u.avatar AS host_avatar, u.country AS host_country FROM rooms r JOIN users u ON u.id = r.host_id WHERE r.closed = 0
      ${mine ? 'AND r.host_id = ?' : following ? 'AND r.host_id IN (SELECT target_id FROM follows WHERE user_id = ?)' : ''} ORDER BY r.id DESC LIMIT 500`, ...(mine || following ? [userId] : []));
    const needle = q?.toLowerCase();
    return rows.map((r) => {
      const members = [...(live.get(r.id)?.members.values() || [])];
      return { id: r.id, code: r.code, title: r.title, category: r.category, emoji: r.emoji, photo: r.photo, heat: heat(r.id), hostId: r.host_id, locked: !!r.password, hostName: r.host_name, hostAvatar: r.host_avatar, country: r.host_country, pk: !!live.get(r.id)?.pk && !live.get(r.id).pk.over, count: members.length, faces: members.slice(0, 4).map((m) => m.user.avatar) };
    }).filter((r) => (mine || r.count > 0 || (needle && r.code === needle)) && (!category || r.category === category) && (!country || r.country === country)
      && (!needle || r.title.toLowerCase().includes(needle) || r.code === needle || r.hostName.toLowerCase().includes(needle)))
      .map((r) => (sort === 'top' ? { ...r, week: giftsSince(r.id, 7 * 864e5) } : r))
      .sort((a, b) => (sort === 'new' ? b.id - a.id : sort === 'top' ? b.week - a.week || b.heat - a.heat : b.heat - a.heat)).slice(0, 50)
      .map(({ hostId, week, ...r }) => ({ ...r, host: publicUser(getUser(hostId)) }));
  }

  /** What the home page shows around the room list. */
  function home(userId) {
    const hidden = new Set(all('SELECT target_id AS id FROM blocks WHERE user_id = ? UNION SELECT user_id FROM blocks WHERE target_id = ?', userId, userId).map((x) => x.id));
    const friends = [];
    for (const { id } of all('SELECT target_id AS id FROM follows WHERE user_id = ?', userId)) {
      const roomId = !hidden.has(id) && roomOf(id), r = roomId && getRoom(roomId);
      if (r && !r.password) friends.push({ user: live.get(roomId).members.get(id).user, roomId, title: r.title });
    }
    const countries = [...new Set([...live.keys()].map((id) => getRoom(id)).filter(Boolean).map((r) => getUser(r.host_id).country).filter(Boolean))].sort();
    return { friends: friends.slice(0, 30), countries, myRoom: one('SELECT id FROM rooms WHERE host_id = ? AND closed = 0 ORDER BY id DESC LIMIT 1', userId)?.id || null };
  }

  async function join(socket, user, { roomId, password }) {
    const r = getRoom(roomId);
    if (!r) throw new AppError('This room is closed', 404);
    const already = roomOf(user.id);
    let s = live.get(roomId);
    if (s?.kicked.has(user.id)) throw new AppError('The host removed you from this room', 403);
    if (r.password && r.host_id !== user.id && already !== roomId) {
      if (!password) throw new AppError('PASSWORD_REQUIRED', 403);
      if (!verify(password, r.password)) throw new AppError('Wrong password', 403);
    }
    if (already && already !== roomId) leave(user.id);
    if (!s) live.set(roomId, s = { members: new Map(), seats: Array(SEATS).fill(null), chat: [], kicked: new Set(), pk: null });
    let m = s.members.get(user.id);
    const fresh = !m;
    if (!m) s.members.set(user.id, m = { sockets: new Set() });
    clearTimeout(m.timer);
    m.user = publicUser(user); m.sockets.add(socket.id);
    if (r.host_id === user.id && !s.seats[0]) s.seats[0] = { userId: user.id, muted: true, hostMuted: false };
    socket.join(chan(roomId));
    if (fresh) system(roomId, `${m.user.name} joined`);
    push(roomId);
    return { state: state(r), chat: s.chat, voice: await voiceToken(roomId, user), voiceEnabled };
  }

  function leave(userId, kicked = false) {
    const id = roomOf(userId);
    if (!id) return;
    const s = live.get(id), m = s.members.get(userId);
    clearTimeout(m.timer);
    s.members.delete(userId);
    s.seats = s.seats.map((x) => (x?.userId === userId ? null : x));
    for (const sid of m.sockets) io.sockets.sockets.get(sid)?.leave(chan(id));
    dropFromVoice(id, userId);
    if (kicked) io.to(`user:${userId}`).emit('room:kicked', { text: kicked });
    if (!s.members.size) { clearTimeout(s.pk?.timer); live.delete(id); return; }
    system(id, `${m.user.name} left`);
    push(id);
  }

  function disconnect(socket, userId) {
    const id = roomOf(userId), m = id && live.get(id).members.get(userId);
    if (!m) return;
    m.sockets.delete(socket.id);
    if (!m.sockets.size) m.timer = setTimeout(() => leave(userId), GRACE_MS);
  }

  const seatOf = (s, userId) => s.seats.findIndex((x) => x?.userId === userId);
  const syncVoice = (id, s, userId) => { const x = s.seats[seatOf(s, userId)]; return setSpeaker(id, userId, !!x && !x.hostMuted); };

  const on = {
    'room:leave': (u) => leave(u.id),
    'voice:ready': (u) => { const { id, s } = ctx(u.id); return syncVoice(id, s, u.id); },
    'room:sit': async (u, { seat }) => {
      const { id, r, s } = ctx(u.id);
      if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) throw new AppError('Pick a seat');
      if (seat === 0 && r.host_id !== u.id) throw new AppError('This seat is for the host');
      if (s.seats[seat]) throw new AppError('Someone is already sitting here');
      const from = seatOf(s, u.id);
      s.seats[seat] = from >= 0 ? s.seats[from] : { userId: u.id, muted: true, hostMuted: false };
      if (from >= 0) s.seats[from] = null;
      push(id); await syncVoice(id, s, u.id);
    },
    'room:stand': async (u, { userId = u.id }) => {
      const { id, s } = ctx(u.id, userId !== u.id), i = seatOf(s, userId);
      if (i < 0) return;
      s.seats[i] = null;
      push(id); await syncVoice(id, s, userId);
    },
    'room:mic': (u, { muted }) => {
      const { id, s } = ctx(u.id), x = s.seats[seatOf(s, u.id)];
      if (!x) throw new AppError('Take a seat to speak');
      if (x.hostMuted && !muted) throw new AppError('The host muted your mic');
      x.muted = !!muted; push(id);
    },
    'room:hostMute': async (u, { userId, muted }) => {
      const { id, s } = ctx(u.id, true), x = s.seats[seatOf(s, userId)];
      if (!x) throw new AppError('This person is not on a seat');
      x.hostMuted = !!muted; if (muted) x.muted = true;
      push(id); await syncVoice(id, s, userId);
    },
    'room:kick': (u, { userId }) => {
      const { s } = ctx(u.id, true);
      if (userId === u.id || !s.members.has(userId)) throw new AppError('This person is not in the room');
      s.kicked.add(userId); leave(userId, 'The host removed you from the room');
    },
    'room:chat': (u, { text }) => {
      const { id } = ctx(u.id), t = String(text || '').trim().slice(0, 300);
      if (t) chat(id, { user: publicUser(u), text: t });
    },
    'room:gift': (u, { toId, giftId, qty }) => {
      const { id, s } = ctx(u.id);
      if (!s.members.has(toId)) throw new AppError('This person has left the room');
      if (![1, 5, 10, 99].includes(qty)) throw new AppError('Pick a quantity');
      const { gift, cost } = sendGift(u.id, toId, giftId, qty, id);
      s.members.get(u.id).user = publicUser(getUser(u.id));
      const i = seatOf(s, toId);
      if (s.pk && !s.pk.over && i > 0) s.pk[i <= 4 ? 'a' : 'b'] += cost;
      chat(id, { user: publicUser(getUser(u.id)), to: s.members.get(toId).user, gift: { icon: gift.icon, name: gift.name, qty } });
      push(id);
      io.to(`user:${u.id}`).to(`user:${toId}`).emit('me:changed');
    },
    'room:pk': (u, { start }) => {
      const { id, s } = ctx(u.id, true);
      clearTimeout(s.pk?.timer);
      if (!start) { s.pk = null; return push(id); }
      const pk = s.pk = { a: 0, b: 0, endsAt: Date.now() + PK_MS, over: false };
      pk.timer = setTimeout(() => {
        pk.over = true;
        system(id, pk.a === pk.b ? 'PK battle ended in a draw' : `Team ${pk.a > pk.b ? 'Mint' : 'Pink'} won the PK battle`);
        push(id);
      }, PK_MS);
      system(id, 'PK battle started. Gifts to your side score points'); push(id);
    },
    'room:settings': (u, { title, password, photo }) => {
      const { id } = ctx(u.id, true), t = String(title || '').trim().slice(0, 40);
      if (!t) throw new AppError('Give your room a name');
      if (photo !== undefined) run('UPDATE rooms SET photo = ? WHERE id = ?', usePhoto(u.id, photo), id);
      run('UPDATE rooms SET title = ? WHERE id = ?', t, id);
      if (password !== undefined) run('UPDATE rooms SET password = ? WHERE id = ?', password ? hash(String(password).slice(0, 32)) : null, id);
      push(id);
    },
    'room:close': (u) => close(ctx(u.id, true).id),
  };
  function close(id, text = 'The host closed this room') {
    run('UPDATE rooms SET closed = 1 WHERE id = ?', id);
    for (const uid of [...(live.get(id)?.members.keys() || [])]) leave(uid, text);
  }
  return { chat, roomOf, create, list, home, join, leave, disconnect, on, close };
}
