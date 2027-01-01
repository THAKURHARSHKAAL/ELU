// Medals for what someone did on ELU. Nothing is stored but which ones they wear: the server counts again every time.
import { one, run, AppError } from './db.js';
import { levelOf, svipOf } from './ranks.js';
import { vipLevel } from './items.js';
import { BADGES } from './medals.js';

function stats(u) {
  const n = (sql, ...a) => one(sql, ...a)?.n || 0, id = u.id;
  return {
    friends: n('SELECT COUNT(*) AS n FROM follows f JOIN follows g ON g.user_id = f.target_id AND g.target_id = f.user_id WHERE f.user_id = ?', id), fans: n('SELECT COUNT(*) AS n FROM follows WHERE target_id = ?', id), wealth: levelOf(u.gift_sent), charm: levelOf(u.gift_got),
    wins: n("SELECT COUNT(*) AS n FROM ledger WHERE user_id = ? AND kind = 'game_win'", id), posts: n('SELECT COUNT(*) AS n FROM moments WHERE user_id = ?', id), days: n("SELECT COUNT(*) AS n FROM ledger WHERE user_id = ? AND kind = 'daily'", id), invited: n('SELECT COUNT(*) AS n FROM users WHERE invited_by = ? AND onboarded = 1', id),
    cp: one("SELECT 1 FROM couples WHERE status = 'active' AND (a = ? OR b = ?)", id, id) ? 1 : 0, cptop: n('SELECT COUNT(*) AS n FROM cp_tops WHERE rewarded = 1 AND (a = ? OR b = ?)', id, id), vip: vipLevel(u), svip: svipOf(u.recharged), verified: +(u.verified_until > Date.now()),
    members: n('SELECT COUNT(*) AS n FROM room_members m JOIN rooms r ON r.id = m.room_id WHERE r.host_id = ?', id), roomgifts: n('SELECT SUM(g.cost) AS n FROM gifts g JOIN rooms r ON r.id = g.room_id WHERE r.host_id = ?', id),
    guests: n('SELECT COUNT(DISTINCT v.user_id) AS n FROM room_visits v JOIN rooms r ON r.id = v.room_id WHERE r.host_id = ? AND v.user_id != ?', id, id), parties: n('SELECT COUNT(*) AS n FROM event_fans f JOIN events e ON e.id = f.event_id WHERE e.user_id = ? AND f.user_id != ?', id, id),
  };
}
export function badgesOf(u) { const s = stats(u); return BADGES.map((b) => ({ ...b, have: Math.min(s[b.stat], b.need), got: s[b.stat] >= b.need })); }
/** Up to three, shown on your profile and your card in rooms. */
export function wearBadges(u, ids) {
  const list = [...new Set(ids)], mine = badgesOf(u);
  if (list.length > 3) throw new AppError('You can show up to 3 badges');
  if (!list.every((id) => mine.find((b) => b.id === id)?.got)) throw new AppError('You don’t have this badge yet');
  run('UPDATE users SET badges = ? WHERE id = ?', JSON.stringify(list), u.id);
}
