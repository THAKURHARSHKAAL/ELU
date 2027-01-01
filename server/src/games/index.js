import { randomUUID } from 'node:crypto';
import { all, one, run, tx, AppError } from '../db.js';
import { economy } from '../config.js';
import { move, spendInGame } from '../wallet.js';
import { progress } from '../pass.js';
import { bump } from '../tasks.js';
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

// Server restarted during a match: give stakes back.
for (const g of all("SELECT * FROM games WHERE status = 'playing'")) {
  tx(() => {
    if (g.stake) for (const id of JSON.parse(g.players)) move(id, 'coins', g.stake, 'game_refund', 'Match cancelled');
    run("UPDATE games SET status = 'refunded' WHERE id = ?", g.id);
  });
}

export function createGames(io) {
  const chan = (id) => `user:${id}`;
  const summary = (t) => ({
    id: t.id, type: t.type, stake: t.stake, status: t.status, hostId: t.hostId, roomId: t.roomId, size: t.size, practice: t.practice,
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

  function create(user, { type, stake, size, practice, roomId = null }) {
    const e = Object.hasOwn(ENGINES, type) && ENGINES[type];
    if (!e) throw new AppError('Unknown game');
    if (!economy.stakes.includes(stake)) throw new AppError('Pick a stake');
    if (!(Number.isInteger(size) && size >= e.min && size <= e.max)) throw new AppError('Pick the number of players');
    if (tableOf(user.id)) throw new AppError('Leave your current game first');
    if (practice) stake = 0;
    if (getUser(user.id).coins < stake) throw new AppError('Not enough coins', 402);
    const t = { id: randomUUID(), type, stake, size, practice: !!practice, roomId, hostId: user.id, status: 'waiting', players: [{ id: user.id, info: publicUser(user), missed: 0 }] };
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
    if (getUser(user.id).coins < t.stake) throw new AppError('Not enough coins', 402);
    t.players.push({ id: user.id, info: publicUser(user), missed: 0 });
    if (t.players.length === t.size) start(t); else push(t);
    lobbyChanged();
    return t.id;
  }

  function start(t) {
    const humans = t.players.filter((p) => !p.bot).map((p) => p.id);
    // Everyone pays or nobody does; whoever ran out of coins loses the chair.
    const broke = humans.filter((id) => getUser(id).coins < t.stake);
    if (broke.length) {
      for (const id of broke) removeWaiting(t, id);
      if (tables.has(t.id)) push(t);
      return;
    }
    tx(() => {
      if (t.stake) for (const id of humans) move(id, 'coins', -t.stake, 'game_stake', label(t));
      run("INSERT INTO games VALUES (?,?,?,?,'playing',?)", t.id, t.type, t.stake, JSON.stringify(humans), Date.now());
    });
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
    const winners = t.state.winners, pot = t.stake * t.players.length, share = Math.floor(pot / winners.length);
    tx(() => {
      if (pot) for (const id of winners) move(id, 'coins', share, 'game_win', label(t));
      run("UPDATE games SET status = 'done' WHERE id = ?", t.id);
    });
    t.result = { winners, share };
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
