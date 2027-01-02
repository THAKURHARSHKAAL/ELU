import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { getUser, publicUser } from './auth.js';
import { move } from './wallet.js';
import { VIP_END, VIP_MAX } from './items.js';
import { removePhotos } from './photos.js';
import { removeFamily } from './social.js';
import { ADD_KINDS } from './added.js';
import { dropMoment, momentMedia } from './media.js';
import { agencyList, dropEvent } from './extra.js';
import { addToStore, detail, editStore, nameOf, removeFromStore, findUsers, grant, inventory, openRooms, posts } from './panel.js';

export function adminRoutes({ io, rooms, notify }) {
  const r = Router();
  r.use((req, res, next) => { if (req.user.role !== 'admin') throw new AppError('Not found', 404); next(); });
  const log = (req, action, userId = null) => run('INSERT INTO admin_log (admin_id, action, user_id, created_at) VALUES (?,?,?,?)', req.user.id, action, userId, Date.now());
  const check = (schema, body) => { const p = schema.safeParse(body); if (!p.success) throw new AppError('Check the values and try again'); return p.data; };

  r.get('/stats', (req, res) => {
    const day = Date.now() - 864e5, n = (sql, ...a) => one(sql, ...a).n || 0;
    res.json({
      users: n('SELECT COUNT(*) AS n FROM users WHERE deleted = 0'), vip: n(`SELECT COUNT(*) AS n FROM users WHERE deleted = 0 AND ${VIP_END} > ?`, Date.now()), rooms: n('SELECT COUNT(*) AS n FROM rooms WHERE closed = 0'), newUsers: n('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', day),
      online: io.engine.clientsCount, revenue: n("SELECT SUM(price) AS n FROM orders WHERE status = 'paid' AND provider != 'test'"),
      revenueDay: n("SELECT SUM(price) AS n FROM orders WHERE status = 'paid' AND provider != 'test' AND created_at > ?", day),
      reports: n("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"), feedback: n("SELECT COUNT(*) AS n FROM feedback WHERE status = 'open'"),
      log: all('SELECT l.id, l.action, l.created_at AS at, u.name FROM admin_log l JOIN users u ON u.id = l.admin_id ORDER BY l.id DESC LIMIT 60'),
    });
  });
  r.get('/users', (req, res) => res.json(findUsers({ q: String(req.query.q || ''), filter: String(req.query.filter || 'all'), before: Number(req.query.before) || 0 })));
  r.get('/users/:id', (req, res) => res.json(detail(Number(req.params.id))));
  const days = z.number().int().min(1).max(3650);
  const CHANGE = z.object({
    banned: z.boolean().optional(), verifyBlocked: z.boolean().optional(), removePhotos: z.literal(true).optional(), clearText: z.literal(true).optional(), role: z.enum(['user', 'seller']).optional(),
    adjust: z.object({ currency: z.enum(['coins', 'stock']), amount: z.number().int().min(-1e8).max(1e8) }).optional(),
    vip: z.object({ level: z.number().int().min(1).max(VIP_MAX), days: days.or(z.literal(0)) }).optional(), verifyDays: days.or(z.literal(0)).optional(),
    give: z.object({ id: z.string().max(40), days: days.or(z.literal(0)) }).optional(), take: z.string().max(40).optional(), passPlus: z.literal(true).optional(),
    message: z.string().trim().min(1).max(300).optional(), reason: z.string().trim().max(200).default(''),
  });
  r.post('/users/:id', (req, res) => {
    const u = getUser(Number(req.params.id));
    if (!u || u.deleted) throw new AppError('User not found', 404);
    const b = check(CHANGE, req.body);
    if (u.role === 'admin' && (b.banned || b.role)) throw new AppError('Admins can’t be changed here');
    tx(() => {
      const who = `${u.name} (#${u.hash_id})`, note = (text) => log(req, `${text} ${who}${b.reason ? `. ${b.reason}` : ''}`, u.id);
      if (b.banned !== undefined) { run('UPDATE users SET banned = ? WHERE id = ?', +b.banned, u.id); note(b.banned ? 'Suspended' : 'Restored'); }
      if (b.verifyBlocked !== undefined) { run('UPDATE users SET verify_blocked = ?, verified_until = CASE WHEN ? THEN 0 ELSE verified_until END WHERE id = ?', +b.verifyBlocked, +b.verifyBlocked, u.id); note(b.verifyBlocked ? 'Removed and blocked the verified badge of' : 'Allowed the verified badge for'); }
      if (b.removePhotos) { removePhotos(u.id); note('Removed the photos of'); }
      if (b.clearText) { run("UPDATE users SET name = 'ELU member', bio = '', link = '', handle = NULL WHERE id = ?", u.id); note('Cleared the name, username, bio and link of'); }
      if (b.role) { run('UPDATE users SET role = ? WHERE id = ?', b.role, u.id); note(b.role === 'seller' ? 'Made a seller:' : 'Ended selling for'); }
      if (b.adjust?.amount) { move(u.id, b.adjust.currency, b.adjust.amount, 'admin', 'Adjusted by ELU team'); note(`${b.adjust.amount > 0 ? 'Added' : 'Took'} ${Math.abs(b.adjust.amount)} ${b.adjust.currency === 'stock' ? 'seller stock' : b.adjust.currency} ${b.adjust.amount > 0 ? 'to' : 'from'}`); }
      for (const text of grant(u, b)) note(text);
      if (b.message) { notify(u.id, `ELU team: ${b.message}`); note('Sent a notice to'); }
    });
    if (b.banned) { rooms.leave(u.id); io.in(`user:${u.id}`).disconnectSockets(true); } else io.to(`user:${u.id}`).emit('me:changed');
    res.json(detail(u.id));
  });

  r.get('/agencies', (req, res) => res.json(agencyList()));
  r.post('/agencies/:id', (req, res) => {
    const a = one('SELECT * FROM agencies WHERE id = ?', Number(req.params.id)), { status } = check(z.object({ status: z.enum(['open', 'closed']) }), req.body);
    if (!a) throw new AppError('Not found', 404);
    run('UPDATE agencies SET status = ? WHERE id = ?', status, a.id);
    log(req, `${status === 'open' ? 'Opened' : 'Closed'} the agency ${a.name}`, a.owner_id);
    notify(a.owner_id, status === 'open' ? `Your agency ${a.name} is open` : `Your agency ${a.name} was closed by the ELU team`, '/agency');
    res.json(agencyList());
  });
  r.get('/inventory', (req, res) => res.json(inventory()));
  const colour = z.string().regex(/^#[0-9a-f]{6}$/i), price = z.number().int().min(1).max(1e6);
  const NEW = z.object({
    kind: z.enum(ADD_KINDS), name: z.string().trim().min(2).max(24), line: z.string().trim().max(40).default(''), icon: z.string().trim().max(16).regex(/^[^\x00-\x7f]*$/).default(''), a: colour.default('#2a9fd6'), b: colour.default('#8ee9d8'),
    price: price.optional(), picture: z.string().max(40).optional(), prices: z.partialRecord(z.enum(['0', '7', '30']), price).optional(),
  });
  // Phones that are open right now get the new list too.
  const storeChanged = () => io.emit('config:changed');
  r.post('/inventory', (req, res) => {
    const item = addToStore(req.user.id, check(NEW, req.body));
    log(req, `Added a new ${item.kind}: ${item.name}`); storeChanged();
    res.json(inventory());
  });
  r.delete('/inventory/:id', (req, res) => {
    const item = removeFromStore(String(req.params.id));
    log(req, `Removed the ${item.kind} ${item.name}`); storeChanged();
    res.json(inventory());
  });
  r.post('/inventory/:id', (req, res) => {
    const b = check(z.object({ off: z.boolean(), prices: z.record(z.string(), z.number().int().min(1).max(1e6)) }), req.body), id = String(req.params.id);
    editStore(id, b);
    log(req, `Changed ${nameOf(id)} in the store: ${b.off ? 'not on sale' : inventory().find((x) => x.id === id).plans.map((p) => `${p.days ? `${p.days} days` : 'for good'} ${p.price}`).join(', ')}`);
    storeChanged();
    res.json(inventory());
  });
  r.get('/rooms', (req, res) => res.json(openRooms().map((x) => ({ ...x, live: rooms.count(x.id) })).sort((a, b) => b.live - a.live)));
  r.post('/rooms/:id', (req, res) => {
    const x = one('SELECT * FROM rooms WHERE id = ? AND closed = 0', Number(req.params.id));
    if (!x) throw new AppError('This room is closed', 404);
    if (req.body?.close) { rooms.close(x.id, 'This room was closed by the ELU team'); log(req, `Closed the room ${x.title} (${x.code})`, x.host_id); }
    else if (req.body?.clean) { rooms.clean(x.id); log(req, `Cleared the name, rules and cover of room ${x.code}`, x.host_id); }
    res.json({ ok: true });
  });
  /** Every purchase that was paid, newest first. */
  r.get('/orders', (req, res) => res.json(all("SELECT rowid AS n, * FROM orders WHERE status != 'pending' AND (? = 0 OR rowid < ?) ORDER BY rowid DESC LIMIT 30", Number(req.query.before) || 0, Number(req.query.before) || 0)
    .map((o) => ({ n: o.n, id: o.id, coins: o.coins, price: o.price, provider: o.provider, ref: o.provider_ref, status: o.status, at: o.created_at, user: publicUser(getUser(o.user_id)) }))));
  r.get('/families', (req, res) => res.json(all("SELECT f.*, (SELECT COUNT(*) FROM family_members m WHERE m.family_id = f.id AND m.status = 'member') AS members FROM families f ORDER BY members DESC, f.id DESC LIMIT 200")
    .map((f) => ({ id: f.id, name: f.name, emoji: f.emoji, notice: f.notice, members: f.members, owner: publicUser(getUser(f.owner_id)) }))));
  r.delete('/families/:id', (req, res) => {
    const f = one('SELECT * FROM families WHERE id = ?', Number(req.params.id));
    if (!f) throw new AppError('This family is already gone', 404);
    removeFamily(f.id); log(req, `Closed the family ${f.name}`, f.owner_id); notify(f.owner_id, `Your family ${f.name} was closed by the ELU team`);
    res.json({ ok: true });
  });
  r.get('/events', (req, res) => res.json(all('SELECT e.*, r.title AS room FROM events e LEFT JOIN rooms r ON r.id = e.room_id ORDER BY e.starts_at DESC LIMIT 100')
    .map((e) => ({ id: e.id, title: e.title, about: e.about, poster: e.poster, startsAt: e.starts_at, room: e.room || '', user: publicUser(getUser(e.user_id)) }))));
  r.delete('/events/:id', (req, res) => {
    const e = one('SELECT * FROM events WHERE id = ?', Number(req.params.id));
    if (!e) throw new AppError('This event is over', 404);
    dropEvent(e.id); log(req, `Removed the event ${e.title}`, e.user_id); notify(e.user_id, `Your event ${e.title} was removed by the ELU team`);
    res.json({ ok: true });
  });
  r.get('/posts', (req, res) => res.json(posts(Number(req.query.before) || 0)));
  r.delete('/posts/:id', (req, res) => {
    const m = one('SELECT * FROM moments WHERE id = ?', Number(req.params.id));
    if (!m) throw new AppError('This post is already gone', 404);
    dropMoment(m.id); log(req, `Removed a post: ${m.text.slice(0, 80) || 'photo or video'}`, m.user_id);
    res.json({ ok: true });
  });
  /** A notice to everyone. It arrives in Notifications. */
  r.post('/announce', (req, res) => {
    const { text } = check(z.object({ text: z.string().trim().min(3).max(300) }), req.body), at = Date.now();
    const { changes } = run("INSERT INTO notifications (user_id, text, link, created_at) SELECT id, ?, NULL, ? FROM users WHERE deleted = 0 AND banned = 0 AND onboarded = 1", `ELU team: ${text}`, at);
    io.emit('me:changed');
    log(req, `Sent a notice to ${changes} people: ${text}`);
    res.json({ sent: changes });
  });

  r.get('/feedback', (req, res) => res.json(all("SELECT * FROM feedback WHERE text != '' ORDER BY status = 'open' DESC, id DESC LIMIT 100").map((x) => ({ id: x.id, reason: x.reason, text: x.text, media: x.media ? JSON.parse(x.media) : [], status: x.status, reply: x.reply, at: x.created_at, user: publicUser(getUser(x.user_id)) }))));
  r.post('/feedback/:id', (req, res) => {
    const x = one('SELECT * FROM feedback WHERE id = ?', Number(req.params.id)), { reply } = check(z.object({ reply: z.string().trim().max(300).default('') }), req.body);
    if (!x) throw new AppError('Not found', 404);
    run("UPDATE feedback SET status = 'closed', reply = ? WHERE id = ?", reply, x.id);
    if (reply) notify(x.user_id, `ELU team: ${reply}`, '/feedback');
    log(req, `Answered feedback #${x.id}`, x.user_id);
    res.json({ ok: true });
  });
  r.get('/reports', (req, res) => res.json(all("SELECT * FROM reports WHERE status = 'open' ORDER BY id LIMIT 100").map((x) => {
    const m = x.target_type === 'moment' ? one('SELECT * FROM moments WHERE id = ?', x.target_id) : null;
    const room = x.target_type === 'room' ? one('SELECT * FROM rooms WHERE id = ?', x.target_id) : null;
    const family = x.target_type === 'family' ? one('SELECT * FROM families WHERE id = ?', x.target_id) : null;
    const owner = getUser(x.target_type === 'user' ? x.target_id : m?.user_id ?? room?.host_id ?? family?.owner_id);
    return { id: x.id, type: x.target_type, targetId: x.target_id, reason: x.reason, details: x.details, at: x.created_at, reporter: publicUser(getUser(x.reporter_id)), owner: owner && publicUser(owner), photo: room?.photo || '', media: m ? momentMedia(m) : [], content: m?.text ?? (room ? [room.title, room.rules].filter(Boolean).join('\n') : null) ?? (family ? `${family.name}\n${family.notice}` : '') };
  })));
  r.post('/reports/:id', (req, res) => {
    const x = one('SELECT * FROM reports WHERE id = ?', Number(req.params.id));
    if (!x) throw new AppError('Report not found', 404);
    if (req.body?.remove) {
      if (x.target_type === 'moment') dropMoment(x.target_id);
      if (x.target_type === 'family') removeFamily(x.target_id);
      if (x.target_type === 'room') rooms.close(x.target_id, 'This room was closed by the ELU team');
    }
    if (req.body?.clean && x.target_type === 'room') { rooms.clean(x.target_id); log(req, `Cleared the name, rules and cover of room #${x.target_id}`); }
    run("UPDATE reports SET status = 'closed' WHERE id = ?", x.id);
    log(req, `Closed report #${x.id}${req.body?.remove ? ` and removed the ${x.target_type}` : ''}`);
    res.json({ ok: true });
  });
  return r;
}
