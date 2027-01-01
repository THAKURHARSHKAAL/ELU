// The fun side of a room: emojis, sounds, lucky boxes, the Super Player wheel, watching videos together and the rocket.
import { randomInt } from 'node:crypto';
import { all, one, run, tx, AppError } from './db.js';
import { economy, today } from './config.js';
import { getUser, publicUser } from './auth.js';
import { itemOf } from './catalog.js';
import { give, owns } from './items.js';
import { hit } from './limit.js';
import { EMOJIS, SOUNDS } from './reactions.js';
import { move } from './wallet.js';

const WHEEL_MAX = 12, SPIN_MS = 5000, CROWN_MS = 10 * 60_000, QUEUE = 20, BOXES = 5;
const refund = (box) => tx(() => {
  const b = one('SELECT * FROM lucky_boxes WHERE id = ? AND open = 1', box);
  if (!b) return 0;
  run('UPDATE lucky_boxes SET open = 0, left = 0 WHERE id = ?', b.id);
  if (b.left) move(b.user_id, 'diamonds', b.left, 'box_back', 'Lucky box');
  return b.left;
});
// The server restarted while boxes were waiting: their diamonds go back.
for (const b of all('SELECT id FROM lucky_boxes WHERE open = 1')) refund(b.id);

/** Splits diamonds at random. Everyone gets at least one. */
export function split(total, n, random = randomInt) {
  const cuts = Array.from({ length: n - 1 }, () => random(total - n + 1)).sort((a, b) => a - b), all = [0, ...cuts, total - n];
  return all.slice(1).map((x, i) => x - all[i] + 1);
}

export function createFun({ io, chan, ctx, chat, system, push, getRoom, seatOf, adminsOf }) {
  const toRoom = (id, event, data) => io.to(chan(id)).emit(event, data);
  const boss = (r, userId) => r.host_id === userId || adminsOf(r.id).includes(userId);
  const speaker = (u, what) => { const c = ctx(u.id); if (!boss(c.r, u.id) && seatOf(c.s, u.id) < 0) throw new AppError(what); return c; };

  // ---- The rocket ----
  function fuel(id, s) {
    const day = today();
    if (s.fuel?.day !== day) s.fuel = { day, n: one('SELECT COALESCE(SUM(cost), 0) AS n FROM gifts WHERE room_id = ? AND created_at >= ?', id, Date.parse(`${day}T00:00:00+05:30`)).n };
    return s.fuel;
  }
  /** Called before a gift is counted, so the right day's total is there. Returns what to do after it. */
  function gifted(id, s, cost, toIds, fromId) {
    for (const x of toIds) s.hearts.set(x, (s.hearts.get(x) || 0) + cost);
    const f = fuel(id, s), real = toIds.filter((x) => x !== fromId).length * cost, before = f.n;
    f.n += real;
    const won = economy.rocket.findLast((l) => before < l.at && f.n >= l.at);
    if (!won) return;
    const item = itemOf(won.item);
    for (const m of s.members.values()) if (!owns(getUser(m.user.id), item.id)) { give(m.user.id, item.id, 1); io.to(`user:${m.user.id}`).emit('me:changed'); }
    toRoom(id, 'room:rocket', { name: item.name });
    system(id, `The rocket took off! Everyone here got ${item.name} for a day`);
  }

  // ---- Lucky boxes ----
  const boxView = (b) => ({ id: b.id, from: b.from, total: b.total, parts: b.parts, left: b.shares.length, opensAt: b.opensAt, got: [...b.got.keys()] });
  function endBox(id, s, b, back = true) {
    clearTimeout(b.timer);
    s.boxes = s.boxes.filter((x) => x !== b);
    const left = refund(b.id);
    if (left && back) { io.to(`user:${b.from.id}`).emit('me:changed'); system(id, `${b.from.name}’s lucky box closed. ${left} diamonds went back`); }
    if (back) push(id);
  }

  const on = {
    'room:emoji': (u, { id: what }) => {
      hit(`emoji:${u.id}`, 10, 10_000);
      const { id } = ctx(u.id), e = EMOJIS.find((x) => x.id === what);
      if (!e) throw new AppError('Pick an emoji');
      if (e.pack && !owns(u, e.pack)) throw new AppError('This emoji comes with a pack from the store', 403);
      toRoom(id, 'room:emoji', { userId: u.id, name: u.name, id: e.id, result: e.results ? randomInt(e.results.length) : null, key: `${Date.now()}-${randomInt(1e6)}` });
    },
    'room:sound': (u, { id: what }) => {
      const { id, s } = speaker(u, 'Take a seat to play sounds'), x = SOUNDS.find((y) => y.id === what), now = Date.now();
      if (!x) throw new AppError('Pick a sound');
      if (now - (s.beep || 0) < 1500) throw new AppError('Wait a moment, then play the next sound');
      s.beep = now; toRoom(id, 'room:sound', { userId: u.id, id: x.id });
    },
    'room:box': (u, { total, parts, wait, world }) => {
      const { id, r, s } = ctx(u.id), e = economy.box;
      if (!e.amounts.includes(total) || !e.parts.includes(parts) || !e.waits.includes(wait)) throw new AppError('Pick an amount and a number of parts');
      if (world && total < e.worldFrom) throw new AppError(`A box for everyone on ELU starts at ${e.worldFrom} diamonds`);
      if (world && r.password) throw new AppError('This room is locked, so others can’t come in for the box');
      if (s.boxes.length >= BOXES) throw new AppError('There are already 5 boxes here. Wait for one to finish');
      const box = tx(() => { move(u.id, 'diamonds', -total, 'box_out', 'Lucky box'); return Number(run('INSERT INTO lucky_boxes (user_id, room_id, total, left, created_at) VALUES (?,?,?,?,?)', u.id, id, total, total, Date.now()).lastInsertRowid); });
      const b = { id: box, from: publicUser(getUser(u.id)), total, parts, shares: split(total, parts), got: new Map(), opensAt: Date.now() + wait * 1000 };
      b.timer = setTimeout(() => endBox(id, s, b), wait * 1000 + e.openMs);
      s.boxes.push(b);
      system(id, `${u.name} put ${total} diamonds in a lucky box`); push(id);
      io.to(`user:${u.id}`).emit('me:changed');
      if (world) io.emit('world:box', { id: b.id, roomId: id, title: r.title, name: u.name, total, userId: u.id });
    },
    'room:box:take': (u, { id: box }) => {
      const { id, s } = ctx(u.id), b = s.boxes.find((x) => x.id === box);
      const results = () => ({ mine: b.got.get(u.id)?.n || 0, results: [...b.got.values()] });
      if (!b) throw new AppError('This lucky box is empty now');
      if (b.got.has(u.id)) return results();
      if (b.from.id === u.id) throw new AppError('This box is for the others in the room');
      if (Date.now() < b.opensAt) throw new AppError('The box isn’t open yet');
      const n = b.shares.pop();
      tx(() => { run('UPDATE lucky_boxes SET left = left - ? WHERE id = ?', n, b.id); move(u.id, 'diamonds', n, 'box_in', `From ${b.from.name}`); });
      b.got.set(u.id, { user: publicUser(u), n });
      io.to(`user:${u.id}`).emit('me:changed');
      system(id, `${u.name} got ${n} diamonds from the lucky box`);
      if (!b.shares.length) endBox(id, s, b); else push(id);
      return results();
    },
    /** Super Player: people join for free and the wheel picks one. The prize is a crown in this room, nothing else. */
    'room:wheel': (u, { do: what }) => {
      const { id, r, s } = ctx(u.id), w = s.wheel;
      if (what === 'join') {
        if (w?.stage !== 'open') throw new AppError('The wheel isn’t open now');
        if (w.players.some((p) => p.id === u.id)) return;
        if (w.players.length >= WHEEL_MAX) throw new AppError('The wheel is full');
        w.players.push(publicUser(u)); return push(id);
      }
      if (!boss(r, u.id)) throw new AppError('Only the host and room admins can do this', 403);
      if (what === 'open') { if (w && w.stage !== 'done') throw new AppError('The wheel is already open'); s.wheel = { stage: 'open', players: [], winner: null }; system(id, 'Who will be the Super Player? Join the wheel for free'); return push(id); }
      if (what === 'close') { clearTimeout(w?.timer); s.wheel = null; return push(id); }
      if (what !== 'spin' || w?.stage !== 'open') throw new AppError('The wheel isn’t open now');
      w.players = w.players.filter((p) => s.members.has(p.id));
      if (w.players.length < 2) { push(id); throw new AppError('The wheel needs at least 2 people'); }
      const i = randomInt(w.players.length), who = w.players[i];
      Object.assign(w, { stage: 'spin', winner: i });
      w.timer = setTimeout(() => { w.stage = 'done'; s.crown = { userId: who.id, until: Date.now() + CROWN_MS }; system(id, `${who.name} is the Super Player!`); push(id); }, SPIN_MS);
      push(id);
    },
    /** Watching together. `at` is when the video would have started, so every phone shows the same second. */
    'room:video': (u, { do: what, video, title, id: which, pos }) => {
      const { id, s } = speaker(u, 'Take a seat to choose videos'), v = s.video, now = Date.now();
      const show = (x) => { v.now = x ? { ...x, key: `${now}-${randomInt(1e6)}`, at: now, paused: null } : null; };
      if (what === 'open') { if (!v) { s.video = { queue: [], now: null }; system(id, `${u.name} opened the video hall`); push(id); } return; }
      if (!v) throw new AppError('The video hall is closed');
      if (what === 'close') { s.video = null; system(id, `${u.name} closed the video hall`); return push(id); }
      if (what === 'add') {
        if (!/^[\w-]{11}$/.test(video || '')) throw new AppError('This isn’t a YouTube video link');
        if (v.queue.length >= QUEUE) throw new AppError(`Up to ${QUEUE} videos can wait in line`);
        const x = { video, title: String(title || '').replace(/\s+/g, ' ').trim().slice(0, 100), by: u.name };
        if (v.now) { v.queue.push({ ...x, key: `${now}-${randomInt(1e6)}` }); system(id, `${u.name} added a video`); } else { show(x); system(id, `${u.name} started a video`); }
      } else if (what === 'play') { const i = v.queue.findIndex((x) => x.key === which); if (i < 0) return; show(v.queue.splice(i, 1)[0]); }
      else if (what === 'remove') v.queue = v.queue.filter((x) => x.key !== which);
      else if (what === 'next') { if (v.now?.key !== which) return; show(v.queue.shift()); } // two phones can ask at once: the second changes nothing
      else if (!v.now) return;
      else if (what === 'pause') { v.now.paused ??= Math.max(0, now - v.now.at); }
      else if (what === 'resume') { if (v.now.paused !== null) { v.now.at = now - v.now.paused; v.now.paused = null; } }
      else if (what === 'seek') { const p = Math.min(864e5, Math.max(0, Number(pos) || 0)); if (v.now.paused !== null) v.now.paused = p; else v.now.at = now - p; }
      push(id);
    },
    /** Hearts on the seats start again from zero. */
    'room:hearts': (u) => { const { id, s } = ctx(u.id, 'admin'); s.hearts.clear(); push(id); },
  };
  return {
    on, gifted,
    fresh: () => ({ hearts: new Map(), boxes: [], wheel: null, video: null, crown: null }),
    state: (r, s) => {
      const f = fuel(r.id, s).n, level = economy.rocket.findIndex((l) => f < l.at), next = economy.rocket[level];
      return { boxes: s.boxes.map(boxView), wheel: s.wheel && { stage: s.wheel.stage, players: s.wheel.players, winner: s.wheel.winner }, video: s.video, crown: s.crown?.until > Date.now() ? s.crown : null,
        rocket: next ? { fuel: f, goal: next.at, from: economy.rocket[level - 1]?.at || 0, level: level + 1, item: itemOf(next.item).name } : { fuel: f, goal: 0, level: economy.rocket.length + 1 } };
    },
    /** The last person left: boxes that are still waiting go back to whoever paid. */
    ended: (id, s) => { clearTimeout(s.wheel?.timer); for (const b of [...s.boxes]) endBox(id, s, b, false); },
  };
}
