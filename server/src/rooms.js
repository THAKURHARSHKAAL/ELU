import { randomInt, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { one, run, all, tx, AppError } from './db.js';
import { publicUser, getUser } from './auth.js';
import { sendFree, sendGift } from './wallet.js';
import { hiddenFrom } from './discover.js';
import { economy, HEAT, LAYOUTS, ROOM_NAME, ROOM_THEMES, roomLevel } from './config.js';
import { itemOf, PREMIUM_THEMES } from './catalog.js';
import { owns } from './items.js';
import { progress } from './pass.js';
import { bump } from './tasks.js';
import { ROOM_MUSIC } from './music.js';
import { usePhoto } from './photos.js';
import { dropEvent } from './extra.js';
import { dropMedia, inChat, useMedia } from './media.js';
import { createFun } from './roomfun.js';
import { voiceToken, setSpeaker, dropFromVoice, voiceEnabled } from './voice.js';

export const CATEGORIES = ['chat', 'music', 'games', 'karaoke', 'friends', 'pk'];
// Seat 0 belongs to the host.
const GRACE_MS = 15_000, MAX_ADMINS = 10, COMBO_MS = 8_000, PK_MS = 3 * 60_000;
const live = new Map(); // roomId -> state

const hash = (pw, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`;
const verify = (pw, stored) => timingSafeEqual(Buffer.from(hash(pw, stored.split(':')[0])), Buffer.from(stored));

export function createRooms(io) {
  const chan = (id) => `room:${id}`;
  const getRoom = (id) => one('SELECT * FROM rooms WHERE id = ? AND closed = 0', id);

  // Gift totals for every room, kept for a few seconds so busy home pages don't recount them.
  let sums = null;
  function scores() {
    const now = Date.now();
    if (sums?.until > now) return sums;
    const map = (sql, ...a) => new Map(all(sql, ...a).map((x) => [x.id, x.n]));
    return sums = {
      until: now + 3000,
      day: map('SELECT room_id AS id, SUM(cost * (1.0 - (? - created_at) / ?)) AS n FROM gifts WHERE created_at > ? AND room_id IS NOT NULL GROUP BY room_id', now, HEAT.giftMs, now - HEAT.giftMs),
      week: map('SELECT room_id AS id, SUM(cost) AS n FROM gifts WHERE created_at > ? AND room_id IS NOT NULL GROUP BY room_id', now - 7 * 864e5),
      total: map('SELECT room_id AS id, SUM(cost) AS n FROM gifts WHERE room_id IS NOT NULL GROUP BY room_id'),
    };
  }
  /** People here now, plus recent chat and gifts, which fade. */
  function heat(id) {
    const s = live.get(id), now = Date.now();
    const talk = s ? (s.talk = s.talk.filter((t) => now - t < HEAT.chatMs)).reduce((n, t) => n + HEAT.chat * (1 - (now - t) / HEAT.chatMs), 0) : 0;
    return Math.round((scores().day.get(id) || 0) + talk + HEAT.person * (s?.members.size || 0));
  }
  const level = (id) => roomLevel(scores().total.get(id) || 0);
  /** The room's look. A store theme shows while the host still has it. */
  const theme = (r) => (ROOM_THEMES.includes(r.theme) || (PREMIUM_THEMES.includes(r.theme) && owns(getUser(r.host_id), `theme-${r.theme}`)) ? r.theme : ROOM_THEMES[0]);
  const mayUse = (user, t) => { if (PREMIUM_THEMES.includes(t) && !owns(user, `theme-${t}`)) throw new AppError('Get this theme in the store first', 403); };

  /** Wallpapers and seats from the store show while the host still has them. Their own picture is 'm:<id>'. */
  const look = (r, kind) => (r[kind].startsWith('m:') || (itemOf(r[kind])?.kind === (kind === 'skin' ? 'seat' : kind) && owns(getUser(r.host_id), r[kind])) ? r[kind] : '');
  /** The first half of the guest seats is the mint team. */
  const teamOf = (s, seat) => (seat <= Math.floor((s.seats.length - 1) / 2) ? 'a' : 'b');

  function state(r) {
    const s = live.get(r.id);
    return {
      id: r.id, code: r.code, title: r.title, category: r.category, emoji: r.emoji, hostId: r.host_id, locked: !!r.password, photo: r.photo, rules: r.rules, theme: theme(r), country: r.country, level: level(r.id), heat: heat(r.id),
      members: [...s.members.values()].map((m) => m.user), admins: adminsOf(r.id),
      seats: s.seats.map((x) => x && { userId: x.userId, muted: x.muted, hostMuted: x.hostMuted, hearts: s.hearts.get(x.userId) || 0 }),
      pk: s.pk && { a: s.pk.a, b: s.pk.b, endsAt: s.pk.endsAt, over: s.pk.over }, music: s.music, now: Date.now(),
      wall: look(r, 'wall'), skin: look(r, 'skin'), mic: r.mic, asks: [...s.asks.keys()].filter((x) => s.members.has(x)), hushed: [...s.hushed], ...fun.state(r, s),
    };
  }
  const push = (id) => { const r = getRoom(id); if (r && live.has(id)) io.to(chan(id)).emit('room:state', state(r)); };
  const system = (id, text) => chat(id, { system: true, text });
  function chat(id, msg) {
    const m = { id: `${Date.now()}-${randomInt(1e9)}`, at: Date.now(), ...msg }, s = live.get(id);
    if (!s) return;
    s.chat.push(m); if (s.chat.length > 50) forget(s.chat.splice(0, 1));
    io.to(chan(id)).emit('room:message', m);
  }
  /** Pictures from the chat go when their messages go. */
  const dropSong = (s) => { if (s.music?.song) dropMedia([s.music.song.id]); };
  const forget = (list) => dropMedia(list.flatMap((m) => (m.photo ? [m.photo] : [])));
  const roomOf = (userId) => { for (const [id, s] of live) if (s.members.has(userId)) return id; return null; };
  const adminsOf = (id) => all('SELECT user_id AS id FROM room_admins WHERE room_id = ? ORDER BY rowid', id).map((x) => x.id);
  /** need: true for the host only, 'admin' for the host and the room's admins. */
  function ctx(userId, need, targetId) {
    const id = roomOf(userId), r = id && getRoom(id);
    if (!r) throw new AppError('You are not in a room');
    if (need && r.host_id !== userId) {
      const admins = adminsOf(id);
      if (need !== 'admin' || !admins.includes(userId)) throw new AppError(need === 'admin' ? 'Only the host and room admins can do this' : 'Only the host can do this', 403);
      if (targetId === r.host_id || admins.includes(targetId)) throw new AppError('Only the host can do this to an admin', 403);
    }
    return { id, r, s: live.get(id) };
  }

  function create(user, { title, category, emoji, password, photo, rules = '', country = '', theme = '' }) {
    mayUse(user, theme);
    let code;
    do code = String(randomInt(100000, 1000000)); while (one('SELECT 1 FROM rooms WHERE code = ?', code));
    if (one('SELECT COUNT(*) AS n FROM rooms WHERE host_id = ? AND closed = 0', user.id).n >= 5) throw new AppError('You can have up to 5 rooms. Close one first');
    return Number(run('INSERT INTO rooms (photo, rules, country, theme, code, title, category, emoji, host_id, password, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', usePhoto(user.id, photo), rules, country, theme,
      code, title, category, emoji, user.id, password ? hash(password) : null, Date.now()).lastInsertRowid);
  }

  const isMember = (userId, id) => !!one('SELECT 1 FROM room_members WHERE user_id = ? AND room_id = ?', userId, id);
  const SELECT = "SELECT r.*, u.name AS host_name, COALESCE(NULLIF(r.country, ''), u.country) AS place FROM rooms r JOIN users u ON u.id = r.host_id";
  function card(r) {
    const s = live.get(r.id), members = [...(s?.members.values() || [])];
    return { id: r.id, code: r.code, title: r.title, category: r.category, emoji: r.emoji, photo: r.photo, rules: r.rules, theme: theme(r), heat: heat(r.id), level: level(r.id), locked: !!r.password,
      hostName: r.host_name, hostId: r.host_id, country: r.place, pk: !!s?.pk && !s.pk.over, count: members.length, faces: members.slice(0, 4).map((m) => m.user.avatar) };
  }
  const withHost = ({ hostId, ...r }) => ({ ...r, host: publicUser(getUser(hostId)) });

  /** Rooms with people in them. A full room ID also finds an empty room. */
  function list({ category, q, country, sort, userId }) {
    const needle = q?.trim().toLowerCase(), hidden = hiddenFrom(userId), week = scores().week;
    const by = { new: (a, b) => b.id - a.id, top: (a, b) => (week.get(b.id) || 0) - (week.get(a.id) || 0) || b.heat - a.heat }[sort] || ((a, b) => b.heat - a.heat || b.id - a.id);
    return all(`${SELECT} WHERE r.closed = 0 AND (r.id IN (SELECT value FROM json_each(?)) OR r.code = ?)`, JSON.stringify([...live.keys()]), needle || '')
      .filter((r) => !hidden.has(r.host_id) && (!category || r.category === category) && (!country || r.place === country)
        && (!needle || r.title.toLowerCase().includes(needle) || r.code === needle || r.host_name.toLowerCase().includes(needle)))
      .map(card).sort(by).slice(0, 50).map(withHost);
  }
  /** Open, busy rooms to step into, without the one you're in. */
  const suggested = (userId, n = 8) => list({ userId }).filter((r) => !r.locked && r.id !== roomOf(userId)).slice(0, n);

  /** The Mine tab. */
  function mine(userId) {
    const hidden = hiddenFrom(userId);
    const rows = (join, order) => all(`${SELECT} ${join} AND r.closed = 0 ORDER BY ${order} LIMIT 60`, userId).filter((r) => !hidden.has(r.host_id)).slice(0, 20).map(card).map(withHost);
    const recent = rows('JOIN room_visits v ON v.room_id = r.id AND v.user_id = ? WHERE r.host_id != v.user_id', 'v.at DESC');
    const joined = rows('JOIN room_members m ON m.room_id = r.id AND m.user_id = ? WHERE 1 = 1', 'm.at DESC');
    const following = rows('JOIN follows f ON f.target_id = r.host_id AND f.user_id = ? WHERE 1 = 1', 'r.id DESC').sort((a, b) => b.count - a.count);
    return { own: rows('WHERE r.host_id = ?', 'r.id DESC'), recent, joined, following, suggested: suggested(userId, 6) };
  }

  /** What the home page shows around the room list. */
  function home(userId) {
    const hidden = hiddenFrom(userId);
    const friends = [];
    for (const { id } of all('SELECT target_id AS id FROM follows WHERE user_id = ?', userId)) {
      const roomId = !hidden.has(id) && roomOf(id), r = roomId && getRoom(roomId);
      if (r && !r.password) friends.push({ user: live.get(roomId).members.get(id).user, roomId, title: r.title });
    }
    const places = new Map();
    for (const id of live.keys()) { const r = one(`${SELECT} WHERE r.id = ? AND r.closed = 0`, id); if (r?.place && !hidden.has(r.host_id)) places.set(r.place, (places.get(r.place) || 0) + 1); }
    const countries = [...places].map(([name, rooms]) => ({ name, rooms })).sort((a, b) => b.rooms - a.rooms || a.name.localeCompare(b.name));
    return { friends: friends.slice(0, 30), countries, myRoom: one('SELECT id FROM rooms WHERE host_id = ? AND closed = 0 ORDER BY id DESC LIMIT 1', userId)?.id || null };
  }

  async function join(socket, user, { roomId, password }) {
    const r = getRoom(roomId);
    if (!r) throw new AppError('This room is closed', 404);
    const already = roomOf(user.id);
    let s = live.get(roomId);
    if (one('SELECT 1 FROM room_bans WHERE room_id = ? AND user_id = ?', roomId, user.id)) throw new AppError('You’re on this room’s block list', 403);
    if (s?.kicked.has(user.id)) throw new AppError('The host removed you from this room', 403);
    if (r.password && r.host_id !== user.id && already !== roomId) {
      if (!password) throw new AppError('PASSWORD_REQUIRED', 403);
      if (!verify(password, r.password)) throw new AppError('Wrong password', 403);
    }
    if (already && already !== roomId) leave(user.id);
    if (!s) live.set(roomId, s = { members: new Map(), seats: Array(LAYOUTS.includes(r.layout) ? r.layout : 9).fill(null), chat: [], kicked: new Set(), pk: null, music: null, talk: [], spoke: new Map(), asks: new Map(), invited: new Set(), hushed: new Set(), ...fun.fresh() });
    let m = s.members.get(user.id);
    const fresh = !m;
    if (!m) s.members.set(user.id, m = { sockets: new Set() });
    clearTimeout(m.timer);
    m.user = publicUser(user); m.sockets.add(socket.id);
    if (r.host_id === user.id && !s.seats[0]) s.seats[0] = { userId: user.id, muted: true, hostMuted: false };
    socket.join(chan(roomId));
    if (fresh) {
      const entry = m.user.entry && itemOf(m.user.entry);
      if (entry) chat(roomId, { system: true, text: `${m.user.name} ${entry.line}`, entry: { id: entry.id, line: entry.line, user: m.user } });
      else system(roomId, `${m.user.name} joined`);
      if (r.host_id !== user.id) progress(user.id, 'room');
      run('INSERT OR REPLACE INTO room_visits VALUES (?,?,?)', user.id, roomId, Date.now());
      run('DELETE FROM room_visits WHERE user_id = ? AND room_id NOT IN (SELECT room_id FROM room_visits WHERE user_id = ? ORDER BY at DESC LIMIT 30)', user.id, user.id);
    }
    push(roomId);
    return { state: state(r), member: isMember(user.id, roomId), chat: s.chat, voice: await voiceToken(roomId, user), voiceEnabled };
  }

  function leave(userId, kicked = false) {
    const id = roomOf(userId);
    if (!id) return;
    const s = live.get(id), m = s.members.get(userId);
    clearTimeout(m.timer);
    s.members.delete(userId); s.asks.delete(userId); s.invited.delete(userId);
    s.seats = s.seats.map((x) => (x?.userId === userId ? null : x));
    for (const sid of m.sockets) io.sockets.sockets.get(sid)?.leave(chan(id));
    dropFromVoice(id, userId);
    if (kicked) io.to(`user:${userId}`).emit('room:kicked', { text: kicked });
    if (!s.members.size) { clearTimeout(s.pk?.timer); fun.ended(id, s); forget(s.chat); dropSong(s); live.delete(id); return; }
    system(id, `${m.user.name} left`);
    push(id);
  }

  function disconnect(socket, userId) {
    const id = roomOf(userId), m = id && live.get(id).members.get(userId);
    if (!m) return;
    m.sockets.delete(socket.id);
    if (!m.sockets.size) m.timer = setTimeout(() => leave(userId), GRACE_MS);
  }

  /** A line in the room someone is in. */
  const shout = (userId, words) => { const id = roomOf(userId); if (id) system(id, words(getUser(userId).name)); };
  /** Someone changed what they wear: show it in their room right away. */
  const refresh = (userId) => { const id = roomOf(userId); if (id) { live.get(id).members.get(userId).user = publicUser(getUser(userId)); push(id); } };
  // Minutes on a seat, for the daily task.
  setInterval(() => { for (const s of live.values()) for (const x of s.seats) if (x) bump(x.userId, 'mic'); }, 60_000).unref();

  const seatOf = (s, userId) => s.seats.findIndex((x) => x?.userId === userId);
  const syncVoice = (id, s, userId) => { const x = s.seats[seatOf(s, userId)]; return setSpeaker(id, userId, !!x && !x.hostMuted); };

  const fun = createFun({ io, chan, ctx, chat, system, push, getRoom, seatOf, adminsOf });
  const on = {
    'room:leave': (u) => leave(u.id),
    /** A fresh pass into the room's audio, for when the connection was lost. */
    'voice:token': (u) => voiceToken(ctx(u.id).id, u),
    'voice:ready': (u) => { const { id, s } = ctx(u.id); return syncVoice(id, s, u.id); },
    'room:sit': async (u, { seat }) => {
      const { id, r, s } = ctx(u.id);
      if (seat === -1) { seat = s.seats.findIndex((x, i) => i > 0 && !x); if (seat < 0) throw new AppError('Every seat is taken'); }
      if (!Number.isInteger(seat) || seat < 0 || seat >= s.seats.length) throw new AppError('Pick a seat');
      if (seat === 0 && r.host_id !== u.id) throw new AppError('This seat is for the host');
      if (s.seats[seat]) throw new AppError('Someone is already sitting here');
      const from = seatOf(s, u.id);
      if (r.mic === 'ask' && from < 0 && r.host_id !== u.id && !s.invited.has(u.id) && !adminsOf(id).includes(u.id)) { s.asks.set(u.id, seat); push(id); return { asked: true }; }
      s.invited.delete(u.id); s.asks.delete(u.id);
      s.seats[seat] = from >= 0 ? s.seats[from] : { userId: u.id, muted: true, hostMuted: false };
      if (from >= 0) s.seats[from] = null;
      progress(u.id, 'seat');
      push(id); await syncVoice(id, s, u.id);
    },
    'room:stand': async (u, { userId = u.id }) => {
      const { id, s } = ctx(u.id, userId !== u.id && 'admin', userId), i = seatOf(s, userId);
      if (i < 0) return;
      s.seats[i] = null;
      push(id); await syncVoice(id, s, userId);
    },
    'room:mic': (u, { muted }) => {
      const { id, s } = ctx(u.id), x = s.seats[seatOf(s, u.id)];
      if (!x) throw new AppError('Take a seat to speak');
      if (x.hostMuted && !muted) throw new AppError('Your mic was muted by the host or an admin');
      x.muted = !!muted; push(id);
    },
    'room:hostMute': async (u, { userId, muted }) => {
      const { id, s } = ctx(u.id, 'admin', userId), x = s.seats[seatOf(s, userId)];
      if (!x) throw new AppError('This person is not on a seat');
      x.hostMuted = !!muted; if (muted) x.muted = true;
      push(id); await syncVoice(id, s, userId);
    },
    'room:kick': (u, { userId }) => {
      const { id, r, s } = ctx(u.id, 'admin', userId);
      if (userId === u.id || !s.members.has(userId)) throw new AppError('This person is not in the room');
      run('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?', id, userId);
      s.kicked.add(userId); leave(userId, r.host_id === u.id ? 'The host removed you from the room' : 'A room admin removed you from the room');
    },
    /** The host makes someone a room admin, or ends it. */
    'room:admin': (u, { userId, on: make }) => {
      const { id, s } = ctx(u.id, true), who = getUser(Number(userId));
      if (!who || who.id === u.id) throw new AppError('Pick someone else');
      if (!make) { if (run('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?', id, who.id).changes) { system(id, `${who.name} is no longer a room admin`); push(id); } return; }
      if (!s.members.has(who.id)) throw new AppError('This person is not in the room');
      const now = adminsOf(id);
      if (now.includes(who.id)) return;
      if (now.length >= MAX_ADMINS) throw new AppError(`A room can have up to ${MAX_ADMINS} admins`);
      run('INSERT INTO room_admins VALUES (?,?)', id, who.id);
      system(id, `${who.name} is now a room admin`); push(id);
    },
    /** All of the room's admins, also those who aren't here. */
    'room:admins': (u) => adminsOf(ctx(u.id, true).id).map((x) => publicUser(getUser(x))),
    'room:chat': (u, { text, photo, to }) => {
      const { id, s } = ctx(u.id), t = String(text || '').trim().slice(0, 300), now = Date.now();
      if (!t && !photo) return;
      if (s.hushed.has(u.id)) throw new AppError('Your chat was muted by the host or an admin');
      if (photo) { useMedia(u.id, [photo], ['photo']); inChat(photo); }
      if (now - (s.spoke.get(u.id) || 0) > HEAT.chatEveryMs) { s.spoke.set(u.id, now); s.talk.push(now); progress(u.id, 'talk'); }
      chat(id, { user: publicUser(u), text: t, ...(photo && { photo }), ...(s.members.has(to) && { to }) });
    },
    /** To one person, several, or yourself. Sending the same thing again within a few seconds grows one line in the chat. */
    'room:gift': (u, { toId, toIds = [toId], giftId, qty, free }) => {
      const { id, s } = ctx(u.id), to = Array.isArray(toIds) ? [...new Set(toIds)] : [];
      if (!to.length || to.length > 200) throw new AppError('Pick who gets it');
      if (!to.every((x) => s.members.has(x))) throw new AppError(to.length > 1 ? 'Someone has left the room. Pick again' : 'This person has left the room');
      if (!Number.isInteger(qty) || qty < 1 || qty > economy.maxGiftQty) throw new AppError(`Pick a quantity from 1 to ${economy.maxGiftQty}`);
      // Everyone gets it or nobody does.
      if (free && to.includes(u.id)) throw new AppError('Free gifts are for your friends');
      const { gift, cost } = free ? sendFree(u.id, to, giftId, qty) : tx(() => to.map((x) => sendGift(u.id, x, giftId, qty, id)))[0];
      if (!to.every((x) => x === u.id)) bump(u.id, 'gift', qty * to.length);
      sums = null;
      const from = publicUser(getUser(u.id)), now = Date.now(), key = `${u.id}:${giftId}:${to.join()}`;
      s.members.get(u.id).user = from;
      if (s.pk && !s.pk.over) for (const x of to) { const i = seatOf(s, x); if (i > 0 && x !== u.id) s.pk[teamOf(s, i)] += cost; }
      fun.gifted(id, s, cost, to, u.id);
      const old = s.chat.findLast((m) => m.gift?.key === key && now - m.at < COMBO_MS), total = qty + (old?.gift.qty || 0);
      if (old) s.chat.splice(s.chat.indexOf(old), 1);
      chat(id, { ...(old && { id: old.id }), user: from, to: s.members.get(to[0]).user, others: to.length - 1, gift: { id: gift.id, icon: gift.icon, name: gift.name, qty: total, add: qty, key } });
      push(id);
      for (const x of new Set([u.id, ...to])) io.to(`user:${x}`).emit('me:changed');
      return { total };
    },
    'room:pk': (u, { start }) => {
      const { id, s } = ctx(u.id, 'admin');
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
    /** Music for everyone in the room. `at` lets every phone play the same bar, also for people who come in later. */
    'room:music': (u, { track, song, name }) => {
      const { id, r, s } = ctx(u.id);
      if (r.host_id !== u.id && seatOf(s, u.id) < 0 && !adminsOf(id).includes(u.id)) throw new AppError('Take a seat to change the music');
      if (!track) { if (s.music) { dropSong(s); s.music = null; system(id, `${u.name} stopped the music`); push(id); } return; }
      if (track === 'phone') { // a song from someone's phone. It goes when the music changes or the room empties
        useMedia(u.id, [String(song)], ['song']); inChat(song); dropSong(s);
        const title = String(name || '').replace(/[\p{C}]/gu, '').trim().slice(0, 40) || 'Song';
        s.music = { track, song: { id: song, name: title }, at: Date.now(), by: u.name };
        system(id, `${u.name} is playing ${title}`); push(id); return;
      }
      const m = ROOM_MUSIC.find((x) => x.id === track);
      if (!m) throw new AppError('Pick a kind of music');
      if (s.music?.track === m.id) return;
      dropSong(s);
      s.music = { track: m.id, at: Date.now(), by: u.name };
      system(id, `${u.name} is playing ${m.name}`); push(id);
    },
    /** Join or leave the room's members, so it stays in your list. */
    'room:member': (u) => {
      const { id, r } = ctx(u.id);
      if (r.host_id === u.id) throw new AppError('This is your own room');
      if (run('DELETE FROM room_members WHERE user_id = ? AND room_id = ?', u.id, id).changes) return { member: false };
      run('INSERT INTO room_members VALUES (?,?,?)', u.id, id, Date.now());
      return { member: true };
    },
    'room:settings': (u, { title, password, photo, rules, country, theme: look }) => {
      const { id, r } = ctx(u.id, true), t = String(title || '').trim();
      if (!t) throw new AppError('Give your room a name');
      // Rooms named before the limit keep their longer names.
      if (t !== r.title && t.length > ROOM_NAME) throw new AppError(`Use ${ROOM_NAME} letters or fewer for the name`);
      if (rules !== undefined) run('UPDATE rooms SET rules = ? WHERE id = ?', String(rules).trim().slice(0, 100), id);
      if (country !== undefined) run('UPDATE rooms SET country = ? WHERE id = ?', String(country).slice(0, 40), id);
      if (look !== undefined && look !== theme(r)) mayUse(u, look);
      if (ROOM_THEMES.includes(look) || PREMIUM_THEMES.includes(look)) run('UPDATE rooms SET theme = ? WHERE id = ?', look, id);
      if (photo !== undefined) run('UPDATE rooms SET photo = ? WHERE id = ?', usePhoto(u.id, photo), id);
      run('UPDATE rooms SET title = ? WHERE id = ?', t, id);
      if (password !== undefined) run('UPDATE rooms SET password = ? WHERE id = ?', password ? hash(String(password).slice(0, 32)) : null, id);
      push(id);
    },
    'room:close': (u) => close(ctx(u.id, true).id),
    /** Seats, how people get one, and the room's wallpaper and seat style. */
    'room:look': async (u, { seats, mic, wall, skin }) => {
      const { id, r, s } = ctx(u.id, wall !== undefined || skin !== undefined ? true : 'admin');
      if (wall !== undefined) {
        if (wall && !/^m:/.test(wall) && !(itemOf(wall)?.kind === 'wall' && owns(u, wall))) throw new AppError('Get this wallpaper in the store first', 403);
        if (/^m:/.test(wall) && wall !== r.wall) useMedia(u.id, [wall.slice(2)], ['photo']);
        if (r.wall.startsWith('m:') && wall !== r.wall) dropMedia([r.wall.slice(2)]);
        run('UPDATE rooms SET wall = ? WHERE id = ?', wall || '', id);
      }
      if (skin !== undefined) {
        if (skin && !(itemOf(skin)?.kind === 'seat' && owns(u, skin))) throw new AppError('Get these seats in the store first', 403);
        run('UPDATE rooms SET skin = ? WHERE id = ?', skin || '', id);
      }
      if (mic !== undefined) { run('UPDATE rooms SET mic = ? WHERE id = ?', mic === 'ask' ? 'ask' : '', id); if (mic !== 'ask') s.asks.clear(); system(id, mic === 'ask' ? 'You now ask before you take a seat' : 'Anyone can take a seat now'); }
      const lost = [];
      if (seats !== undefined && seats !== s.seats.length) {
        if (!LAYOUTS.includes(seats)) throw new AppError('Pick how many seats');
        run('UPDATE rooms SET layout = ? WHERE id = ?', seats, id);
        const old = s.seats; s.seats = Array.from({ length: seats }, (_, i) => old[i] || null);
        for (const x of old.slice(seats)) { if (!x) continue; const free = s.seats.findIndex((y, i) => i > 0 && !y); if (free > 0) s.seats[free] = x; else lost.push(x.userId); }
        system(id, `This room has ${seats} seats now`);
      }
      push(id); for (const x of lost) await syncVoice(id, s, x);
    },
    /** Someone asked for a seat. */
    'room:answer': async (u, { userId, yes }) => {
      const { id, s } = ctx(u.id, 'admin'), want = s.asks.get(userId);
      if (want === undefined) throw new AppError('They aren’t waiting any more');
      s.asks.delete(userId);
      if (yes && s.members.has(userId) && seatOf(s, userId) < 0) {
        const seat = s.seats[want] ? s.seats.findIndex((x, i) => i > 0 && !x) : want;
        if (seat < 0) { s.asks.set(userId, want); throw new AppError('Every seat is taken'); }
        s.seats[seat] = { userId, muted: true, hostMuted: false };
      }
      push(id); if (yes) await syncVoice(id, s, userId);
    },
    'room:bring': (u, { userId }) => {
      const { id, s } = ctx(u.id, 'admin');
      if (!s.members.has(userId) || seatOf(s, userId) >= 0) throw new AppError('Pick someone who isn’t on a seat');
      s.invited.add(userId); io.to(`user:${userId}`).emit('room:invite', { roomId: id, name: u.name });
    },
    'room:hush': (u, { userId, on: quiet }) => {
      const { id, s } = ctx(u.id, 'admin', userId);
      if (userId === u.id || !s.members.has(userId)) throw new AppError('This person is not in the room');
      if (quiet) s.hushed.add(userId); else s.hushed.delete(userId);
      push(id);
    },
    'room:clear': (u) => { const { id, s } = ctx(u.id, 'admin'); forget(s.chat); s.chat = []; io.to(chan(id)).emit('room:cleared'); system(id, `${u.name} cleared the chat`); },
    /** The block list stays, also when the room is empty for a while. */
    'room:ban': (u, { userId, on: block }) => {
      const { id, r, s } = ctx(u.id, 'admin', userId), who = getUser(Number(userId));
      if (!who || who.id === u.id) throw new AppError('Pick someone else');
      if (!block) { run('DELETE FROM room_bans WHERE room_id = ? AND user_id = ?', id, who.id); s.kicked.delete(who.id); return; }
      run('INSERT OR REPLACE INTO room_bans VALUES (?,?,?)', id, who.id, Date.now());
      run('DELETE FROM room_admins WHERE room_id = ? AND user_id = ?', id, who.id); run('DELETE FROM room_members WHERE room_id = ? AND user_id = ?', id, who.id);
      if (s.members.has(who.id)) leave(who.id, r.host_id === u.id ? 'The host blocked you from this room' : 'A room admin blocked you from this room');
    },
    'room:bans': (u) => all('SELECT user_id AS id FROM room_bans WHERE room_id = ? ORDER BY at DESC LIMIT 200', ctx(u.id, 'admin').id).map((x) => publicUser(getUser(x.id))),
    /** The room's members, with who is here now and when the others were last on ELU. */
    'room:people': (u, { q }) => {
      const { id, r, s } = ctx(u.id), admins = adminsOf(id), words = String(q || '').trim().replace(/^[#@]/, '').toLowerCase();
      const ids = [...new Set([r.host_id, ...admins, ...all('SELECT user_id AS id FROM room_members WHERE room_id = ? ORDER BY at DESC LIMIT 500', id).map((x) => x.id)])], hidden = hiddenFrom(u.id);
      const people = ids.map((x) => getUser(x)).filter((x) => x && !x.deleted && !hidden.has(x.id) && (!words || x.name.toLowerCase().includes(words) || x.hash_id.startsWith(words)))
        .map((x) => ({ ...publicUser(x), role: x.id === r.host_id ? 'host' : admins.includes(x.id) ? 'admin' : '', here: s.members.has(x.id), seen: x.seen_at }));
      return { total: ids.length, people: people.sort((a, b) => b.here - a.here).slice(0, 100) };
    },
    ...fun.on,
  };
  function close(id, text = 'The host closed this room') {
    run('UPDATE rooms SET closed = 1 WHERE id = ?', id);
    run('DELETE FROM room_visits WHERE room_id = ?', id); run('DELETE FROM room_members WHERE room_id = ?', id); run('DELETE FROM room_admins WHERE room_id = ?', id); run('DELETE FROM room_bans WHERE room_id = ?', id); for (const e of all('SELECT id FROM events WHERE room_id = ?', id)) dropEvent(e.id);
    const { wall } = one('SELECT wall FROM rooms WHERE id = ?', id); if (wall.startsWith('m:')) dropMedia([wall.slice(2)]);
    for (const uid of [...(live.get(id)?.members.keys() || [])]) leave(uid, text);
  }
  /** An admin takes down a room's words and picture but leaves it open. */
  function clean(id) { const { wall } = one('SELECT wall FROM rooms WHERE id = ?', id); if (wall.startsWith('m:')) { dropMedia([wall.slice(2)]); run("UPDATE rooms SET wall = '' WHERE id = ?", id); }
    run("UPDATE rooms SET rules = '', photo = '', title = 'Room ' || code WHERE id = ?", id); push(id); }
  /** A room as it shows on a moment. Closed rooms are gone. */
  function brief(id) { const r = getRoom(id); return r ? { id: r.id, title: r.title, emoji: r.emoji, photo: r.photo, category: r.category, locked: !!r.password, count: count(id) } : null; }
  const count = (id) => live.get(id)?.members.size || 0;
  return { shout, refresh, chat, count, brief, roomOf, create, list, home, mine, suggested, clean, join, leave, disconnect, on, close };
}
