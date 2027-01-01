// Comments and sharing, parties people plan (events), and agencies.
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { economy } from './config.js';
import { bump } from './tasks.js';
import { getUser, publicUser, userByEluId } from './auth.js';
import { hiddenFrom } from './discover.js';
import { momentMedia, useMedia, dropMedia } from './media.js';
import { rateLimit } from './limit.js';
import { isBlocked } from './social.js';

const DAY = 864e5, AHEAD = 30 * DAY, STAYS = 4 * 36e5;
const check = (schema, body) => { const p = z.object(schema).safeParse(body || {}); if (!p.success) throw new AppError(p.error.issues[0].message); return p.data; };
const words = (max, what) => z.string({ error: `${what} is required` }).trim().min(1, `${what} is required`).max(max, `${what} is too long`);
export const dropEvent = (id) => { const e = one('SELECT * FROM events WHERE id = ?', id); if (!e) return; if (e.poster) dropMedia([e.poster]); run('DELETE FROM event_fans WHERE event_id = ?', id); run('DELETE FROM events WHERE id = ?', id); };
/** When an account is deleted. */
export function dropExtras(userId) {
  for (const e of all('SELECT id FROM events WHERE user_id = ?', userId)) dropEvent(e.id);
  for (const [t, c] of [['moment_comments', 'user_id'], ['event_fans', 'user_id'], ['room_bans', 'user_id'], ['agency_hosts', 'user_id']]) run(`DELETE FROM ${t} WHERE ${c} = ?`, userId);
  for (const a of all('SELECT id FROM agencies WHERE owner_id = ?', userId)) { run('DELETE FROM agency_hosts WHERE agency_id = ?', a.id); run('DELETE FROM agencies WHERE id = ?', a.id); }
  run('UPDATE agencies SET bd_id = NULL WHERE bd_id = ?', userId);
}

export function extraRoutes(r, { rooms, notify, target, sendMessage, notStranger }) {
  // ---- Comments ----
  const momentOf = (id, userId) => { const m = one('SELECT * FROM moments WHERE id = ?', Number(id)); if (!m || isBlocked(m.user_id, userId)) throw new AppError('This moment was deleted', 404); return m; };
  const comments = (m, userId) => { const hidden = hiddenFrom(userId); return all('SELECT * FROM moment_comments WHERE moment_id = ? ORDER BY id DESC LIMIT 200', m.id).filter((c) => !hidden.has(c.user_id)).reverse().map((c) => ({ id: c.id, text: c.text, at: c.created_at, user: publicUser(getUser(c.user_id)), mine: c.user_id === userId || m.user_id === userId })); };
  r.get('/moments/:id/comments', (req, res) => res.json(comments(momentOf(req.params.id, req.user.id), req.user.id)));
  r.post('/moments/:id/comments', rateLimit(15, 60_000, (req) => `comment:${req.user.id}`), (req, res) => {
    const m = momentOf(req.params.id, req.user.id), b = check({ text: words(300, 'Comment') }, req.body);
    run('INSERT INTO moment_comments (moment_id, user_id, text, created_at) VALUES (?,?,?,?)', m.id, req.user.id, b.text, Date.now());
    bump(req.user.id, 'comment');
    if (m.user_id !== req.user.id) notify(m.user_id, `${req.user.name} commented on your moment`, '/me/profile');
    res.json(comments(m, req.user.id));
  });
  r.delete('/moments/:id/comments/:comment', (req, res) => {
    const m = momentOf(req.params.id, req.user.id);
    run('DELETE FROM moment_comments WHERE id = ? AND moment_id = ? AND (user_id = ? OR ? = ?)', Number(req.params.comment), m.id, req.user.id, m.user_id, req.user.id);
    res.json(comments(m, req.user.id));
  });

  // ---- Sharing: a room or a moment, to people as a message ----
  r.post('/share', rateLimit(20, 60_000, (req) => `share:${req.user.id}`), (req, res) => {
    const b = check({ toIds: z.array(z.number().int()).max(20, 'Pick up to 20 people').default([]), room: z.number().int().optional(), moment: z.number().int().optional() }, req.body);
    if (!b.room === !b.moment) throw new AppError('Pick what to share');
    if (b.room && !rooms.brief(b.room)) throw new AppError('This room is closed', 404);
    if (b.moment) momentOf(b.moment, req.user.id);
    const to = [...new Set(b.toIds)].map(target);
    for (const u of to) if (u.id === req.user.id || isBlocked(u.id, req.user.id)) throw new AppError('You can’t message this person', 403);
    for (const u of to) notStranger(req.user.id, u);
    for (const u of to) sendMessage(req.user, u, b.room ? 'Come and join me in this room' : 'Look at this moment', b.room ? { room: b.room } : { moment: b.moment });
    if (b.moment) run('UPDATE moments SET shares = shares + ? WHERE id = ?', Math.max(1, to.length), b.moment);
    res.json({ sent: to.length });
  });

  // ---- Events: a party in someone's room at a set time ----
  const eventView = (e, userId) => ({ id: e.id, title: e.title, about: e.about, poster: e.poster || null, at: e.starts_at, room: rooms.brief(e.room_id), host: publicUser(getUser(e.user_id)), mine: e.user_id === userId,
    fans: one('SELECT COUNT(*) AS n FROM event_fans WHERE event_id = ?', e.id).n, going: !!one('SELECT 1 FROM event_fans WHERE event_id = ? AND user_id = ?', e.id, userId), live: e.starts_at <= Date.now() });
  const events = (userId, room) => { const hidden = hiddenFrom(userId); return all('SELECT * FROM events WHERE starts_at > ? AND (? = 0 OR room_id = ?) ORDER BY starts_at LIMIT 60', Date.now() - STAYS, room, room).filter((e) => !hidden.has(e.user_id)).map((e) => eventView(e, userId)).filter((e) => e.room); };
  r.get('/events', (req, res) => res.json(events(req.user.id, Number(req.query.room) || 0)));
  r.post('/events', rateLimit(10, 36e5, (req) => `event:${req.user.id}`), (req, res) => {
    const b = check({ title: words(40, 'Title'), about: z.string().trim().max(200, 'Text is too long').default(''), at: z.number({ error: 'Pick a time' }).int(), roomId: z.number({ error: 'Pick your room' }).int(), poster: z.string().max(40).optional() }, req.body);
    if (!one('SELECT 1 FROM rooms WHERE id = ? AND host_id = ? AND closed = 0', b.roomId, req.user.id)) throw new AppError('Open your own room first, then plan the event there');
    if (b.at < Date.now() - 6e4 || b.at > Date.now() + AHEAD) throw new AppError('Pick a time in the next 30 days');
    if (one('SELECT COUNT(*) AS n FROM events WHERE user_id = ? AND starts_at > ?', req.user.id, Date.now()).n >= 5) throw new AppError('You can plan up to 5 events at a time');
    tx(() => { if (b.poster) useMedia(req.user.id, [b.poster], ['photo']); run('INSERT INTO events (user_id, room_id, title, about, poster, starts_at, created_at) VALUES (?,?,?,?,?,?,?)', req.user.id, b.roomId, b.title, b.about, b.poster || '', b.at, Date.now()); });
    res.json(events(req.user.id, 0));
  });
  const eventOf = (id) => { const e = one('SELECT * FROM events WHERE id = ?', Number(id)); if (!e) throw new AppError('This event is over', 404); return e; };
  r.post('/events/:id/remind', (req, res) => {
    const e = eventOf(req.params.id);
    if (!run('DELETE FROM event_fans WHERE event_id = ? AND user_id = ?', e.id, req.user.id).changes) run('INSERT INTO event_fans VALUES (?,?)', e.id, req.user.id);
    res.json(eventView(e, req.user.id));
  });
  r.delete('/events/:id', (req, res) => { const e = eventOf(req.params.id); if (e.user_id !== req.user.id && req.user.role !== 'admin') throw new AppError('This isn’t your event', 403); dropEvent(e.id); res.json({ ok: true }); });
  setInterval(() => {
    for (const e of all('SELECT * FROM events WHERE told = 0 AND starts_at <= ?', Date.now())) {
      run('UPDATE events SET told = 1 WHERE id = ?', e.id);
      for (const id of new Set([e.user_id, ...all('SELECT user_id AS id FROM event_fans WHERE event_id = ?', e.id).map((x) => x.id)])) notify(id, `${e.title} is starting now`, `/room/${e.room_id}`);
    }
    for (const e of all('SELECT id FROM events WHERE starts_at < ?', Date.now() - STAYS)) dropEvent(e.id);
  }, 20_000).unref();

  // ---- Agencies ----
  const month = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
  const earned = (userId, kind, since, note) => one("SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND kind = ? AND created_at >= ? AND (? = '' OR note = ?)", userId, kind, since, note || '', note || '').n;
  const brief = (a) => a && { id: a.id, name: a.name, status: a.status, owner: publicUser(getUser(a.owner_id)) };
  const agencyOf = (id) => one('SELECT * FROM agencies WHERE id = ?', id), owned = (userId) => one('SELECT * FROM agencies WHERE owner_id = ?', userId);
  function page(userId) {
    const a = owned(userId), h = one('SELECT * FROM agency_hosts WHERE user_id = ?', userId), since = month();
    const hosts = a ? all('SELECT * FROM agency_hosts WHERE agency_id = ? ORDER BY joined_at DESC', a.id).map((x) => ({ user: publicUser(getUser(x.user_id)), status: x.status, joined: x.joined_at, beans: x.status === 'host' ? earned(x.user_id, 'gift_received', Math.max(since, x.joined_at)) : 0 })).sort((x, y) => y.beans - x.beans) : [];
    const brought = all('SELECT * FROM agencies WHERE bd_id = ? ORDER BY id DESC', userId);
    return { rates: { share: economy.agency.share, bd: economy.agency.bd }, mine: a && { ...brief(a), hosts, month: earned(userId, 'agency', since), total: earned(userId, 'agency', 0) },
      host: h && { ...brief(agencyOf(h.agency_id)), state: h.status }, bd: { month: earned(userId, 'agency_bd', since), total: earned(userId, 'agency_bd', 0), agencies: brought.map((x) => ({ ...brief(x), hosts: one("SELECT COUNT(*) AS n FROM agency_hosts WHERE agency_id = ? AND status = 'host'", x.id).n, month: earned(userId, 'agency_bd', since, x.name) })) } };
  }
  const openAgency = (userId) => { const a = owned(userId); if (a?.status !== 'open') throw new AppError('Your agency isn’t open yet', 403); return a; };
  const note = (userId, agency, status) => run('INSERT INTO agency_log (user_id, agency_id, status, at) VALUES (?,?,?,?)', userId, agency, status, Date.now());
  const put = (userId, agency, status) => { run('INSERT OR REPLACE INTO agency_hosts VALUES (?,?,?,?)', userId, agency, status, Date.now()); note(userId, agency, status); };
  const roomFor = (a) => { if (one("SELECT COUNT(*) AS n FROM agency_hosts WHERE agency_id = ? AND status = 'host'", a.id).n >= economy.agency.maxHosts) throw new AppError('This agency is full'); };
  r.get('/agency', (req, res) => res.json(page(req.user.id)));
  /** Looks an agency up before asking to join it. */
  r.get('/agency/find', (req, res) => {
    const u = userByEluId(req.query.id), a = u && owned(u.id);
    res.json({ agency: a?.status === 'open' ? { ...brief(a), hosts: one("SELECT COUNT(*) AS n FROM agency_hosts WHERE agency_id = ? AND status = 'host'", a.id).n } : null });
  });
  r.get('/agency/record', (req, res) => res.json(all('SELECT l.id, l.status, l.at, a.name FROM agency_log l JOIN agencies a ON a.id = l.agency_id WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 50', req.user.id)));
  r.post('/agency/open', (req, res) => {
    const b = check({ name: words(24, 'Name'), bd: z.string().trim().max(12).default('') }, req.body), id = req.user.id, by = b.bd && userByEluId(b.bd);
    if (owned(id)) throw new AppError('You already have an agency');
    if (one("SELECT 1 FROM agency_hosts WHERE user_id = ? AND status = 'host'", id)) throw new AppError('Leave your agency first');
    if (b.bd && (!by?.onboarded || by.banned || by.id === id)) throw new AppError('No one has this ELU ID');
    if (one('SELECT 1 FROM agencies WHERE name = ?', b.name)) throw new AppError('This name is taken');
    run('DELETE FROM agency_hosts WHERE user_id = ?', id);
    run('INSERT INTO agencies (name, owner_id, bd_id, created_at) VALUES (?,?,?,?)', b.name, id, by?.id || null, Date.now());
    res.json(page(id));
  });
  r.post('/agency/ask', (req, res) => {
    const u = userByEluId(check({ code: words(12, 'ELU ID') }, req.body).code), a = u && owned(u.id), old = one('SELECT * FROM agency_hosts WHERE user_id = ?', req.user.id);
    if (a?.status !== 'open') throw new AppError('No agency has this ELU ID');
    if (owned(req.user.id)) throw new AppError('You have your own agency');
    if (old?.status === 'host') throw new AppError('Leave your agency first');
    roomFor(a); put(req.user.id, a.id, 'asked');
    notify(a.owner_id, `${req.user.name} asked to join your agency`, '/agency');
    res.json(page(req.user.id));
  });
  r.post('/agency/invite', rateLimit(30, 60_000, (req) => `agency:${req.user.id}`), (req, res) => {
    const a = openAgency(req.user.id), u = userByEluId(check({ eluId: words(12, 'ELU ID') }, req.body).eluId), old = u && one('SELECT * FROM agency_hosts WHERE user_id = ?', u.id);
    if (!u?.onboarded || u.banned || u.deleted || u.id === req.user.id || isBlocked(u.id, req.user.id)) throw new AppError('No one has this ELU ID');
    if (old?.status === 'host' || owned(u.id)) throw new AppError(`${u.name} already has an agency`);
    roomFor(a); put(u.id, a.id, old?.status === 'asked' && old.agency_id === a.id ? 'host' : 'invited');
    notify(u.id, `${a.name} invites you to be its host`, '/agency');
    res.json(page(req.user.id));
  });
  /** The person who was invited says yes or no. */
  r.post('/agency/answer', (req, res) => {
    const { yes } = check({ yes: z.boolean() }, req.body), h = one("SELECT * FROM agency_hosts WHERE user_id = ? AND status = 'invited'", req.user.id), a = h && agencyOf(h.agency_id);
    if (!h) throw new AppError('This invitation is gone', 404);
    if (yes) { roomFor(a); put(req.user.id, a.id, 'host'); notify(a.owner_id, `${req.user.name} is now a host of your agency`, '/agency'); } else { run('DELETE FROM agency_hosts WHERE user_id = ?', req.user.id); note(req.user.id, a.id, 'declined'); }
    res.json(page(req.user.id));
  });
  r.post('/agency/host', (req, res) => {
    const b = check({ userId: z.number().int(), yes: z.boolean() }, req.body), a = openAgency(req.user.id), h = one('SELECT * FROM agency_hosts WHERE user_id = ? AND agency_id = ?', b.userId, a.id);
    if (!h) throw new AppError('They aren’t in your agency', 404);
    if (b.yes) { if (h.status !== 'asked') throw new AppError('They have to say yes themselves'); roomFor(a); put(h.user_id, a.id, 'host'); notify(h.user_id, `You’re now a host of ${a.name}`, '/agency'); }
    else { run('DELETE FROM agency_hosts WHERE user_id = ?', h.user_id); note(h.user_id, a.id, h.status === 'host' ? 'removed' : 'refused'); if (h.status === 'host') notify(h.user_id, `You’re no longer a host of ${a.name}`, '/agency'); }
    res.json(page(req.user.id));
  });
  r.post('/agency/leave', (req, res) => { const h = one('SELECT * FROM agency_hosts WHERE user_id = ?', req.user.id); if (h) { run('DELETE FROM agency_hosts WHERE user_id = ?', req.user.id); note(req.user.id, h.agency_id, h.status === 'host' ? 'left' : 'cancelled'); if (h.status === 'host') notify(agencyOf(h.agency_id).owner_id, `${req.user.name} left your agency`, '/agency'); } res.json(page(req.user.id)); });

  /** A message's card: the room or moment it shares. */
  const cardOf = (m) => {
    if (!m.card) return undefined;
    const c = JSON.parse(m.card);
    if (c.room) return { room: rooms.brief(c.room) };
    const x = one('SELECT * FROM moments WHERE id = ?', c.moment);
    return { moment: x && { id: x.id, text: x.text, media: momentMedia(x).slice(0, 1), user: publicUser(getUser(x.user_id)) } };
  };
  return { cardOf };
}
export const agencyList = () => all(`SELECT a.*, (SELECT COUNT(*) FROM agency_hosts h WHERE h.agency_id = a.id AND h.status = 'host') AS hosts FROM agencies a ORDER BY a.status = 'waiting' DESC, a.id DESC LIMIT 200`)
  .map((a) => ({ id: a.id, name: a.name, status: a.status, hosts: a.hosts, at: a.created_at, owner: publicUser(getUser(a.owner_id)), bd: a.bd_id ? publicUser(getUser(a.bd_id)) : null, paid: one("SELECT COALESCE(SUM(delta), 0) AS n FROM ledger WHERE user_id = ? AND kind = 'agency'", a.owner_id).n }));
