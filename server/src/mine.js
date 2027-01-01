// Everything behind the Me tab: visitors, level, badges, bag, tasks, feedback, invitations, privacy settings and wallet history.
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { economy } from './config.js';
import { getUser, publicUser, userByEluId } from './auth.js';
import { addVip, bagOf, give, takenIds } from './items.js';
import { levelAt, levelOf, SVIP, svipOf } from './ranks.js';
import { badgesOf, wearBadges } from './badges.js';
import { span } from './periods.js';
import { bump, claimTask, LUCKY_FIRST, openBox, tasksOf } from './tasks.js';
import { hiddenFrom } from './discover.js';
import { move } from './wallet.js';
import { useMedia } from './media.js';
import { rateLimit } from './limit.js';

const DAY = 864e5, INVITE_DAYS = 7;
const check = (schema, body) => { const p = z.object(schema).safeParse(body || {}); if (!p.success) throw new AppError(p.error.issues[0].message); return p.data; };
const kinds = (list) => list.map((k) => `'${k}'`).join(', ');
const TYPES = { recharge: ['purchase', 'refund', 'seller_in', 'seller_out', 'exchange', 'withdraw', 'withdraw_refund'], gift: ['gift_sent', 'gift_received', 'gift_self', 'box_out', 'box_in', 'box_back', 'agency', 'agency_bd'], game: ['game_stake', 'game_win', 'game_refund', 'game_extra', 'arcade', 'spin', 'spin_win'] };
export const FEEDBACK = ['Something doesn’t work', 'Payment or diamonds', 'My account', 'An idea for ELU', 'Something else'];
const KEEP_VISITS = 200;

/** Someone opened a profile. */
export function visited(ownerId, u) {
  if (ownerId === u.id) { bump(u.id, 'page'); return; }
  bump(u.id, 'look');
  if (u.incognito || hiddenFrom(ownerId).has(u.id)) return;
  run('INSERT INTO visits (owner_id, user_id, at) VALUES (?,?,?) ON CONFLICT (owner_id, user_id) DO UPDATE SET n = n + 1, at = excluded.at', ownerId, u.id, Date.now());
}
/** What only you see about yourself, on top of what everyone sees. */
export const privately = (u) => ({
  giftSent: u.gift_sent, giftGot: u.gift_got, recharged: u.recharged, mySvip: svipOf(u.recharged), hideSvip: !!u.hide_svip, noStrangers: !!u.no_strangers, incognito: !!u.incognito,
  visitors: one('SELECT COUNT(*) AS n FROM visits WHERE owner_id = ? AND at > ?', u.id, u.visits_seen).n, ready: u.onboarded ? tasksOf(u).filter((t) => t.ready).length : 0, bag: bagOf(u.id),
  firstBuy: !one("SELECT 1 FROM orders WHERE user_id = ? AND status IN ('paid', 'refunded')", u.id), plainId: `#${u.hash_id}`,
  canClaimInvite: !u.invited_by && Date.now() - u.created_at < INVITE_DAYS * DAY,
});
/** The gift for people who came with a friend's code. */
export function welcomeInvited(userId, friendId) {
  const u = getUser(userId), friend = getUser(friendId), n = economy.newcomer;
  run('UPDATE users SET invited_by = ? WHERE id = ?', friend.id, userId);
  move(userId, 'coins', economy.inviteCoins, 'invite', `Invited by ${friend.name}`);
  if (one('SELECT COUNT(*) AS n FROM users WHERE invited_by = ?', friend.id).n <= 50) move(friend.id, 'coins', economy.inviteCoins, 'invite', `${u.name || 'A friend'} joined with your code`);
  addVip(u, 1, n.vipDays * DAY); give(userId, n.item, n.days);
}

export function mineRoutes(r, { notify, me }) {
  const now = (req) => getUser(req.user.id);
  r.get('/mine/visitors', (req, res) => {
    const id = req.user.id, hidden = hiddenFrom(id), seen = req.user.visits_seen;
    const list = (mine, other) => all(`SELECT v.${other} AS id, v.n, v.at FROM visits v JOIN users u ON u.id = v.${other} WHERE v.${mine} = ? AND u.deleted = 0 AND u.banned = 0 ORDER BY v.at DESC LIMIT 60`, id).filter((x) => !hidden.has(x.id)).map((x) => ({ user: publicUser(getUser(x.id)), times: x.n, at: x.at, fresh: mine === 'owner_id' && x.at > seen }));
    res.json({ visitors: list('owner_id', 'user_id'), viewed: list('user_id', 'owner_id') });
    run('UPDATE users SET visits_seen = ? WHERE id = ?', Date.now(), id);
    run('DELETE FROM visits WHERE owner_id = ? AND user_id NOT IN (SELECT user_id FROM visits WHERE owner_id = ? ORDER BY at DESC LIMIT ?)', id, id, KEEP_VISITS);
  });
  r.get('/mine/level', (req, res) => {
    const u = now(req), side = (n) => { const level = levelOf(n); return { level, points: n, from: levelAt(level), next: level >= 100 ? null : levelAt(level + 1) }; };
    res.json({ wealth: side(u.gift_sent), charm: side(u.gift_got) });
  });
  r.get('/mine/svip', (req, res) => { const u = now(req); res.json({ steps: SVIP, total: u.recharged, level: svipOf(u.recharged), hidden: !!u.hide_svip,
    top: all('SELECT * FROM users WHERE recharged >= ? AND hide_svip = 0 AND deleted = 0 AND banned = 0 ORDER BY recharged DESC LIMIT 30', SVIP[0]).map((x) => publicUser(x)) }); });
  r.get('/mine/badges', (req, res) => res.json({ list: badgesOf(now(req)), worn: JSON.parse(req.user.badges) }));
  r.post('/mine/badges', (req, res) => { wearBadges(now(req), check({ ids: z.array(z.string().max(30)).max(10) }, req.body).ids); res.json(me(req.user.id)); });
  r.get('/mine/tasks', (req, res) => res.json({ tasks: tasksOf(now(req)), first: LUCKY_FIRST, ends: span('day')[1] }));
  r.post('/mine/tasks', (req, res) => { claimTask(now(req), check({ id: z.string().max(20) }, req.body).id); res.json({ tasks: tasksOf(now(req)), first: LUCKY_FIRST, ends: span('day')[1], me: me(req.user.id) }); });
  r.post('/mine/box', (req, res) => { const got = openBox(req.user.id); res.json({ got, me: me(req.user.id) }); });
  r.get('/store/ids', (req, res) => res.json(takenIds()));
  r.post('/mine/settings', (req, res) => {
    const b = check({ noStrangers: z.boolean().optional(), incognito: z.boolean().optional(), hideSvip: z.boolean().optional() }, req.body);
    for (const [k, col] of [['noStrangers', 'no_strangers'], ['incognito', 'incognito'], ['hideSvip', 'hide_svip']]) if (b[k] !== undefined) run(`UPDATE users SET ${col} = ? WHERE id = ?`, +b[k], req.user.id);
    res.json(me(req.user.id));
  });
  r.get('/mine/blocked', (req, res) => res.json(all('SELECT u.* FROM blocks b JOIN users u ON u.id = b.target_id WHERE b.user_id = ? AND u.deleted = 0 ORDER BY b.rowid DESC', req.user.id).map(publicUser)));
  r.get('/mine/account', (req, res) => { const u = req.user; res.json({ id: `#${u.hash_id}`, login: u.auth_uid.startsWith('dev:') ? 'Test login' : 'Google, Facebook, mobile or email', since: u.created_at, born: u.birthdate }); });
  /** Clears the chats on your side only. The other person keeps theirs. */
  r.post('/mine/clear-chats', (req, res) => {
    run('UPDATE messages SET read = 1 WHERE to_id = ? AND read = 0', req.user.id);
    run('UPDATE users SET chats_from = (SELECT COALESCE(MAX(id), 0) FROM messages) WHERE id = ?', req.user.id);
    res.json(me(req.user.id));
  });
  r.get('/mine/ledger', (req, res) => {
    const cur = ['diamonds', 'beans', 'coins'].includes(req.query.cur) ? req.query.cur : 'diamonds', type = String(req.query.type || 'all'), before = Number(req.query.before) || 0;
    const only = type === 'all' ? '1' : TYPES[type] ? `kind IN (${kinds(TYPES[type])})` : `kind NOT IN (${kinds(Object.values(TYPES).flat())})`;
    const rows = all(`SELECT id, currency, delta, kind, note, created_at AS at FROM ledger WHERE user_id = ? AND currency = ? AND ${only} AND (? = 0 OR id < ?) ORDER BY id DESC LIMIT 41`, req.user.id, cur, before, before);
    res.json({ rows: rows.slice(0, 40), more: rows.length > 40 });
  });
  r.get('/mine/feedback', (req, res) => res.json({ reasons: FEEDBACK, sent: all('SELECT id, reason, text, reply, status, created_at AS at FROM feedback WHERE user_id = ? ORDER BY id DESC LIMIT 20', req.user.id) }));
  r.post('/mine/feedback', rateLimit(5, 600_000, (req) => `feedback:${req.user.id}`), (req, res) => {
    const b = check({ reason: z.enum(FEEDBACK), text: z.string().trim().min(5, 'Tell us a little more').max(500, 'Text is too long'), media: z.string().max(40).optional() }, req.body);
    tx(() => { const m = b.media ? useMedia(req.user.id, [b.media]) : []; run('INSERT INTO feedback (user_id, reason, text, media, created_at) VALUES (?,?,?,?,?)', req.user.id, b.reason, b.text, m.length ? JSON.stringify(m) : '', Date.now()); });
    res.json({ ok: true });
  });
  r.get('/mine/invites', (req, res) => {
    const list = all('SELECT * FROM users WHERE invited_by = ? AND deleted = 0 ORDER BY id DESC LIMIT 100', req.user.id), by = req.user.invited_by && getUser(req.user.invited_by);
    res.json({ list: list.map((u) => ({ user: publicUser(u), at: u.created_at })), total: one('SELECT COUNT(*) AS n FROM users WHERE invited_by = ?', req.user.id).n, coins: one("SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND kind = 'invite'", req.user.id).n, by: by && !by.deleted ? publicUser(by) : null });
  });
  r.post('/mine/invited', rateLimit(10, 600_000, (req) => `invited:${req.user.id}`), (req, res) => {
    const u = now(req), friend = userByEluId(check({ code: z.string().trim().min(1, 'Enter a code').max(12) }, req.body).code);
    if (u.invited_by) throw new AppError('You already used an invitation code');
    if (Date.now() - u.created_at > INVITE_DAYS * DAY) throw new AppError(`Invitation codes work in your first ${INVITE_DAYS} days`);
    if (!friend?.onboarded || friend.banned || friend.id === u.id) throw new AppError('No one has this invitation code. Check it and try again');
    if (friend.invited_by === u.id) throw new AppError('You invited this person yourself');
    tx(() => welcomeInvited(u.id, friend.id));
    notify(friend.id, `${u.name} joined ELU with your code`, `/u/${u.id}`);
    res.json(me(u.id));
  });
}
export const dropMine = (id) => {
  for (const t of ['bag', 'task_daily', 'task_claims', 'agency_log']) run(`DELETE FROM ${t} WHERE user_id = ?`, id);
  run('DELETE FROM visits WHERE owner_id = ? OR user_id = ?', id, id); run("UPDATE feedback SET text = '', media = '' WHERE user_id = ?", id);
};
