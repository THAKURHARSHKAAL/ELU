import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { getUser, publicUser } from './auth.js';
import { move, settleWithdrawal } from './wallet.js';
import { removePhotos } from './photos.js';
import { removeFamily } from './social.js';

export function adminRoutes({ io, rooms, notify }) {
  const r = Router();
  r.use((req, res, next) => { if (req.user.role !== 'admin') throw new AppError('Not found', 404); next(); });
  const log = (req, action) => run('INSERT INTO admin_log (admin_id, action, created_at) VALUES (?,?,?)', req.user.id, action, Date.now());
  const full = (u) => ({ ...publicUser(u), banned: !!u.banned, verifyBlocked: !!u.verify_blocked, diamonds: u.diamonds, beans: u.beans, coins: u.coins, stock: u.stock, createdAt: u.created_at });

  r.get('/stats', (req, res) => {
    const day = Date.now() - 864e5, n = (sql, ...a) => one(sql, ...a).n || 0;
    res.json({
      users: n('SELECT COUNT(*) AS n FROM users WHERE deleted = 0'), newUsers: n('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', day),
      online: io.engine.clientsCount, revenue: n("SELECT SUM(price) AS n FROM orders WHERE status = 'paid' AND provider != 'test'"),
      revenueDay: n("SELECT SUM(price) AS n FROM orders WHERE status = 'paid' AND provider != 'test' AND created_at > ?", day),
      reports: n("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"), withdrawals: n("SELECT COUNT(*) AS n FROM withdrawals WHERE status = 'pending'"),
      log: all('SELECT l.id, l.action, l.created_at AS at, u.name FROM admin_log l JOIN users u ON u.id = l.admin_id ORDER BY l.id DESC LIMIT 30'),
    });
  });
  r.get('/users', (req, res) => {
    const q = String(req.query.q || '').trim();
    res.json(all('SELECT * FROM users WHERE deleted = 0 AND (? = ? OR elu_id = ? OR name LIKE ?) ORDER BY id DESC LIMIT 50', q, '', q, `%${q}%`).map(full));
  });
  r.post('/users/:id', (req, res) => {
    const u = getUser(Number(req.params.id));
    if (!u || u.deleted) throw new AppError('User not found', 404);
    const p = z.object({
      banned: z.boolean().optional(), verifyBlocked: z.boolean().optional(), removePhotos: z.literal(true).optional(), role: z.enum(['user', 'seller']).optional(),
      adjust: z.object({ currency: z.enum(['diamonds', 'coins', 'stock']), amount: z.number().int().min(-1e8).max(1e8) }).optional(),
    }).safeParse(req.body);
    if (!p.success) throw new AppError('Check the values and try again');
    const b = p.data;
    if (u.role === 'admin' && (b.banned || b.role)) throw new AppError('Admins can’t be changed here');
    tx(() => {
      const who = `${u.name} (${u.elu_id})`;
      if (b.banned !== undefined) { run('UPDATE users SET banned = ? WHERE id = ?', +b.banned, u.id); log(req, `${b.banned ? 'Suspended' : 'Restored'} ${who}`); }
      if (b.verifyBlocked !== undefined) { run('UPDATE users SET verify_blocked = ?, verified_until = CASE WHEN ? THEN 0 ELSE verified_until END WHERE id = ?', +b.verifyBlocked, +b.verifyBlocked, u.id); log(req, `${b.verifyBlocked ? 'Removed the verified badge from' : 'Allowed the verified badge for'} ${who}`); }
      if (b.removePhotos) { removePhotos(u.id); log(req, `Removed the photos of ${who}`); }
      if (b.role) { run('UPDATE users SET role = ? WHERE id = ?', b.role, u.id); log(req, `Set ${who} as ${b.role}`); }
      if (b.adjust?.amount) { move(u.id, b.adjust.currency, b.adjust.amount, 'admin', 'Adjusted by ELU team'); log(req, `${b.adjust.amount > 0 ? '+' : ''}${b.adjust.amount} ${b.adjust.currency} for ${who}`); }
    });
    if (b.banned) { rooms.leave(u.id); io.in(`user:${u.id}`).disconnectSockets(true); } else io.to(`user:${u.id}`).emit('me:changed');
    res.json(full(getUser(u.id)));
  });
  r.get('/reports', (req, res) => res.json(all("SELECT * FROM reports WHERE status = 'open' ORDER BY id LIMIT 100").map((x) => {
    const m = x.target_type === 'moment' ? one('SELECT * FROM moments WHERE id = ?', x.target_id) : null;
    const room = x.target_type === 'room' ? one('SELECT * FROM rooms WHERE id = ?', x.target_id) : null;
    const family = x.target_type === 'family' ? one('SELECT * FROM families WHERE id = ?', x.target_id) : null;
    const owner = getUser(x.target_type === 'user' ? x.target_id : m?.user_id ?? room?.host_id ?? family?.owner_id);
    return { id: x.id, type: x.target_type, targetId: x.target_id, reason: x.reason, details: x.details, at: x.created_at, reporter: publicUser(getUser(x.reporter_id)), owner: owner && publicUser(owner), photo: room?.photo || '', content: m?.text ?? (room ? [room.title, room.rules].filter(Boolean).join('\n') : null) ?? (family ? `${family.name}\n${family.notice}` : '') };
  })));
  r.post('/reports/:id', (req, res) => {
    const x = one('SELECT * FROM reports WHERE id = ?', Number(req.params.id));
    if (!x) throw new AppError('Report not found', 404);
    if (req.body?.remove) {
      if (x.target_type === 'moment') { run('DELETE FROM moment_likes WHERE moment_id = ?', x.target_id); run('DELETE FROM moments WHERE id = ?', x.target_id); }
      if (x.target_type === 'family') removeFamily(x.target_id);
      if (x.target_type === 'room') rooms.close(x.target_id, 'This room was closed by the ELU team');
    }
    if (req.body?.clean && x.target_type === 'room') { rooms.clean(x.target_id); log(req, `Cleared the name, rules and cover of room #${x.target_id}`); }
    run("UPDATE reports SET status = 'closed' WHERE id = ?", x.id);
    log(req, `Closed report #${x.id}${req.body?.remove ? ` and removed the ${x.target_type}` : ''}`);
    res.json({ ok: true });
  });
  r.get('/withdrawals', (req, res) => res.json(all("SELECT * FROM withdrawals WHERE status = 'pending' ORDER BY id LIMIT 100")
    .map((w) => ({ id: w.id, beans: w.beans, paise: w.paise, method: w.method, account: w.account, at: w.created_at, user: publicUser(getUser(w.user_id)) }))));
  r.post('/withdrawals/:id', (req, res) => {
    const status = req.body?.paid ? 'paid' : 'rejected', w = settleWithdrawal(Number(req.params.id), status);
    log(req, `Withdrawal #${w.id} ${status}`);
    notify(w.user_id, status === 'paid' ? `Your withdrawal of ${w.beans} beans was paid` : `Your withdrawal was rejected. ${w.beans} beans are back in your wallet`, '/wallet');
    res.json({ ok: true });
  });
  return r;
}
