// The leaderboards: six of them, each for today, this week and this month. Nobody sees anyone else's amounts.
import { all, one, AppError } from './db.js';
import { getUser, publicUser } from './auth.js';
import { hiddenFrom } from './discover.js';
import { span } from './periods.js';

// Each one gives rows of id and score for everything since a moment.
const BOARDS = {
  send: 'SELECT from_id AS id, SUM(cost) AS score FROM gifts WHERE created_at >= ? GROUP BY from_id',
  receive: 'SELECT to_id AS id, SUM(cost) AS score FROM gifts WHERE created_at >= ? GROUP BY to_id',
  // Whoever hides their SVIP level is left out here too.
  recharge: "SELECT l.user_id AS id, SUM(l.delta) AS score FROM ledger l JOIN users h ON h.id = l.user_id AND h.hide_svip = 0 WHERE l.kind IN ('purchase', 'seller_in', 'refund') AND l.created_at >= ? AND l.currency = 'diamonds' GROUP BY l.user_id",
  lucky: "SELECT user_id AS id, -SUM(delta) AS score FROM ledger WHERE kind IN ('box_out', 'box_back') AND created_at >= ? GROUP BY user_id",
  // Coins won, never money or diamonds spent: playing more for money must not be what wins here.
  games: "SELECT user_id AS id, SUM(delta) AS score FROM ledger WHERE kind = 'game_win' AND created_at >= ? GROUP BY user_id",
};
// Gifts in locked rooms stay private.
const ROOMS = 'SELECT g.room_id AS id, SUM(g.cost) AS score FROM gifts g JOIN rooms r ON r.id = g.room_id JOIN users o ON o.id = r.host_id WHERE g.created_at >= ? AND r.closed = 0 AND r.password IS NULL AND o.deleted = 0 AND o.banned = 0 GROUP BY g.room_id';
const PEOPLE = (sql) => `SELECT x.id, x.score FROM (${sql}) x JOIN users u ON u.id = x.id WHERE x.score > 0 AND u.deleted = 0 AND u.banned = 0`;
const MOST = 50;

const roomOf = (id) => { const r = one('SELECT * FROM rooms WHERE id = ?', id); return { id, title: r.title, photo: r.photo || '', category: r.category, emoji: r.emoji, host: publicUser(getUser(r.host_id)) }; };

export function board(me, kind, period) {
  if (kind !== 'room' && !BOARDS[kind]) throw new AppError('Unknown leaderboard', 404);
  if (!['day', 'week', 'month'].includes(period)) throw new AppError('Unknown leaderboard', 404);
  const room = kind === 'room', sql = room ? ROOMS : PEOPLE(BOARDS[kind]), [from, ends] = span(period), hidden = hiddenFrom(me.id);
  const rows = all(`SELECT * FROM (${sql}) ORDER BY score DESC, id LIMIT ?`, from, MOST + hidden.size);
  const list = rows.map((x) => room ? { room: roomOf(x.id) } : { user: publicUser(getUser(x.id)) }).filter((x) => !hidden.has((x.user || x.room.host).id)).slice(0, MOST);
  const isMine = (x) => (x.user || x.room.host).id === me.id;
  // Your own place, counted for everyone, not only for those on the list.
  const own = room ? one(`SELECT x.* FROM (${ROOMS}) x JOIN rooms r ON r.id = x.id WHERE r.host_id = ? ORDER BY x.score DESC LIMIT 1`, from, me.id) : one(`SELECT * FROM (${BOARDS[kind]}) WHERE id = ? AND score > 0`, from, me.id);
  const at = list.findIndex(isMine);
  return { list, ends, mine: own ? { rank: at >= 0 ? at + 1 : one(`SELECT COUNT(*) AS n FROM (${sql}) WHERE score > ?`, from, own.score).n + 1, score: own.score } : null };
}
