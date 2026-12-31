import { run, AppError } from './db.js';
import { getUser, publicUser } from './auth.js';
import { GAME_NAMES } from './games/index.js';
import { hit } from './limit.js';

/** Wires one logged-in socket to rooms and games. */
export function connect(socket, { io, rooms, games }) {
  const uid = socket.data.userId;
  socket.join(`user:${uid}`);
  const seen = () => run('UPDATE users SET seen_at = ? WHERE id = ?', Date.now(), uid);
  seen();
  const handle = (event, fn) => socket.on(event, async (data, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      hit(`ws:${uid}`, 120, 30_000);
      if (event === 'room:chat') hit(`chat:${uid}`, 12, 10_000);
      const user = getUser(uid);
      if (!user || user.banned || user.deleted) { socket.disconnect(true); return; }
      reply({ ok: true, data: await fn(user, data && typeof data === 'object' ? data : {}) });
    } catch (e) {
      if (!(e instanceof AppError)) console.error(e);
      reply({ ok: false, error: e instanceof AppError ? e.message : 'Something went wrong. Please try again' });
    }
  });
  handle('room:join', (u, d) => rooms.join(socket, u, { roomId: Number(d.roomId), password: d.password && String(d.password) }));
  for (const [event, fn] of Object.entries(rooms.on)) handle(event, fn);
  handle('game:create', (u, d) => {
    const roomId = d.inRoom ? rooms.roomOf(u.id) : null;
    const id = games.create(u, { ...d, roomId });
    if (roomId && !d.practice) rooms.chat(roomId, { user: publicUser(u), game: { id, name: GAME_NAMES[d.type], stake: d.stake } });
    return id;
  });
  handle('game:join', (u, d) => games.join(u, d.id));
  handle('game:leave', (u, d) => games.leave(u.id, d.id));
  handle('game:act', (u, d) => games.action(u.id, d.id, d.action || {}));
  handle('game:toss', (u, d) => games.toss(u, d.id, d));
  handle('game:resume', (u) => games.resume(u.id));
  socket.on('disconnect', () => {
    rooms.disconnect(socket, uid); seen();
    setTimeout(() => { if (!io.sockets.adapter.rooms.get(`user:${uid}`)) games.offline(uid); }, 15_000);
  });
}
