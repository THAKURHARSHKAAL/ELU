import { randomUUID } from 'node:crypto';
import { one, run, tx, AppError } from '../db.js';
import { economy } from '../config.js';
import { move, spendInGame } from '../wallet.js';
import { progress } from '../pass.js';
import { bump } from '../tasks.js';
import { dayStart } from '../periods.js';
import { getUser, publicUser } from '../auth.js';
import * as ludo from './ludo.js';
import * as domino from './domino.js';
import * as cards from './cards.js';
import * as climb from './climb.js';
import * as carrom from './carrom.js';
import * as pool from './pool.js';

export const GAME_NAMES = { ludo: 'Fruit Ludo', domino: 'Fruit Dominoes', cards: 'Fruit Clash', climb: 'Fruit Climb', carrom: 'Fruit Carrom', pool: 'Fruit Pool' };
const ENGINES = { ludo, domino, cards, climb, carrom, pool };
const TURN_MS = 25_000, BOT_MS = 900, MAX_MISSED = 3;
const BOTS = [['Pixel', '🤖'], ['Mochi', '🐼'], ['Ziggy', '🦊']];
const tables = new Map(); // id -> table

// Matches that were running when the server stopped are over.
run("UPDATE games SET status = 'refunded' WHERE status = 'playing'");
const wonToday = (userId) => one("SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND kind = 'game_win' AND created_at >= ?", userId, dayStart()).n;

export function createGames(io) {
  const chan = (id) => `user:${id}`;
  const summary = (t) => ({
    id: t.id, type: t.type, status: t.status, hostId: t.hostId, roomId: t.roomId, size: t.size, practice: t.practice,
    players: t.players.map((p) => p.info),
  });
  const lobbyChanged = () => io.emit('games:changed');
  function push(t) {
    for (const p of t.players) {
      if (p.bot || p.left) continue;
      io.to(chan(p.id)).emit('game:state', {
        ...summary(t), result: t.result, deadline: t.deadline, now: Date.now(),
        game: t.state && ENGINES[t.type].view(t.state, p.id),
      });
    }
  }
  const tableOf = (userId) => [...tables.values()].find((t) => t.status !== 'done' && t.players.some((p) => p.id === userId && !p.left));

  function create(user, { type, size, practice, roomId = null }) {
    const e = Object.hasOwn(ENGINES, type) && ENGINES[type];
    if (!e) throw new AppError('Unknown game');
    if (!(Number.isInteger(size) && size >= e.min && size <= e.max)) throw new AppError('Pick the number of players');
    if (tableOf(user.id)) throw new AppError('Leave your current game first');
    const t = { id: randomUUID(), type, size, practice: !!practice, roomId, hostId: user.id, status: 'waiting', players: [{ id: user.id, info: publicUser(user), missed: 0 }] };
    if (practice) {
      for (let i = 1; i < size; i++) t.players.push({ id: -i, bot: true, missed: 0, info: { id: -i, name: BOTS[i - 1][0], avatar: BOTS[i - 1][1], bot: true } });
    }
    tables.set(t.id, t);
    if (practice) start(t); else { push(t); lobbyChanged(); }
    return t.id;
  }

  function join(user, id) {
    const t = tables.get(id);
    if (!t) throw new AppError('This game is over', 404);
    if (t.players.some((p) => p.id === user.id && !p.left)) { push(t); return t.id; }
    if (t.status !== 'waiting' || t.players.length >= t.size) throw new AppError('This table is full');
    if (tableOf(user.id)) throw new AppError('Leave your current game first');
    t.players.push({ id: user.id, info: publicUser(user), missed: 0 });
    if (t.players.length === t.size) start(t); else push(t);
    lobbyChanged();
    return t.id;
  }

  function start(t) {
    const humans = t.players.filter((p) => !p.bot).map((p) => p.id);
    run("INSERT INTO games VALUES (?,?,0,?,'playing',?)", t.id, t.type, JSON.stringify(humans), Date.now());
    t.status = 'playing';
    t.state = ENGINES[t.type].init(t.players.map((p) => p.id));
    schedule(t); push(t);
  }
  const label = (t) => GAME_NAMES[t.type];

  function schedule(t) {
    clearTimeout(t.timer);
    const e = ENGINES[t.type], id = e.current(t.state), p = t.players.find((x) => x.id === id);
    const ms = (p.bot ? BOT_MS : TURN_MS) + (e.delay?.(t.state) || 0); // time to watch the last move
    t.deadline = Date.now() + ms;
    t.timer = setTimeout(() => {
      if (!p.bot && ++p.missed >= MAX_MISSED) return quit(t, p);
      try { e.act(t.state, id, e.auto(t.state)); } catch (err) { console.error('auto move failed', err); return quit(t, p); }
      advance(t);
    }, ms);
  }
  function advance(t) {
    if (t.state.winners) finish(t); else schedule(t);
    push(t);
  }
  function finish(t) {
    clearTimeout(t.timer);
    t.status = 'done';
    // Nobody pays to play. ELU gives the winner a small prize, only for games between people.
    const winners = t.state.winners, prizes = {};
    tx(() => {
      if (!t.practice) for (const id of winners) {
        run('INSERT INTO game_wins VALUES (?,?)', id, Date.now());
        const n = Math.min(Math.floor(economy.win.coins / winners.length), Math.max(0, economy.win.daily - wonToday(id)));
        if (n) { move(id, 'coins', n, 'game_win', label(t)); prizes[id] = n; }
      }
      run("UPDATE games SET status = 'done' WHERE id = ?", t.id);
    });
    t.result = { winners, prizes };
    for (const p of t.players) if (!p.bot && !p.left) { progress(p.id, 'game'); bump(p.id, t.type); if (winners.includes(p.id)) bump(p.id, 'win'); }
    setTimeout(() => tables.delete(t.id), 60_000).unref();
    lobbyChanged();
  }
  function quit(t, p) {
    if (p.left) return;
    ENGINES[t.type].drop(t.state, p.id);
    if (!p.bot) io.to(chan(p.id)).emit('game:closed', { id: t.id });
    p.left = true;
    if (t.players.every((x) => x.bot || x.left)) t.state.winners ||= t.players.filter((x) => !x.left).map((x) => x.id);
    advance(t);
  }
  function removeWaiting(t, userId) {
    t.players = t.players.filter((p) => p.id !== userId);
    io.to(chan(userId)).emit('game:closed', { id: t.id });
    if (!t.players.length) tables.delete(t.id); else if (t.hostId === userId) t.hostId = t.players[0].id;
  }
  function leave(userId, id) {
    const t = tables.get(id), p = t?.players.find((x) => x.id === userId && !x.left);
    if (!p) return;
    if (t.status === 'playing') return quit(t, p);
    if (t.status === 'waiting') { removeWaiting(t, userId); if (tables.has(t.id)) push(t); lobbyChanged(); }
  }
  function action(userId, id, a) {
    const t = tables.get(id), p = t?.players.find((x) => x.id === userId && !x.left);
    if (!p || t.status !== 'playing') throw new AppError('This game is over');
    ENGINES[t.type].act(t.state, userId, a);
    p.missed = 0;
    advance(t);
  }
  /** Something thrown at another player for fun. Bots can be hit too. It never touches the game itself. */
  function toss(user, id, { to, what }) {
    const t = tables.get(id), me = t?.players.find((x) => x.id === user.id && !x.left), x = economy.throws.find((y) => y.id === what);
    if (!me || t.status === 'waiting') throw new AppError('This game is over');
    if (!x || to === user.id || !t.players.some((p) => p.id === to && !p.left)) throw new AppError('Pick a player');
    if (x.price) { spendInGame(user.id, x.price, `${x.name} in ${label(t)}`); io.to(chan(user.id)).emit('me:changed'); }
    for (const p of t.players) if (!p.bot && !p.left) io.to(chan(p.id)).emit('game:toss', { id: t.id, key: randomUUID(), from: user.id, to, icon: x.icon });
  }
  return {
    create, join, leave, action, toss,
    list: () => [...tables.values()].filter((t) => t.status === 'waiting').map(summary),
    resume: (userId) => { const t = tableOf(userId); if (t) push(t); return t?.id || null; },
    /** Offline while waiting: free the chair. During a match the turn timer handles it. */
    offline: (userId) => { const t = tableOf(userId); if (t?.status === 'waiting') leave(userId, t.id); },
  };
}
