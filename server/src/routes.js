import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { config, economy, today } from './config.js';
import { getUser, loginDev, loginWithFirebase, publicUser, userFromToken } from './auth.js';
import * as wallet from './wallet.js';
import { checkout, confirmPayment, payProvider } from './payments.js';
import { voiceEnabled } from './voice.js';
import { CATEGORIES } from './rooms.js';
import { spin, SYMBOLS, TRIPLE, PAIR, BETS } from './games/spin.js';
import { rateLimit } from './limit.js';
import { adminRoutes } from './admin.js';

const MIN_AGE = 18;
const parse = (schema, body) => {
  const r = z.object(schema).safeParse(body || {});
  if (!r.success) throw new AppError(r.error.issues[0].message);
  return r.data;
};
const text = (max, what) => z.string({ error: `${what} is required` }).trim().min(1, `${what} is required`).max(max, `${what} is too long`);
const posInt = (what) => z.number({ error: `Enter ${what}` }).int(`Enter ${what}`).positive(`Enter ${what}`).max(1e9);

export function createRoutes({ io, rooms, games }) {
  const r = Router();
  const notify = (userId, msg, link) => {
    run('INSERT INTO notifications (user_id, text, link, created_at) VALUES (?,?,?,?)', userId, msg, link || null, Date.now());
    io.to(`user:${userId}`).emit('me:changed');
  };
  const target = (id) => {
    const u = getUser(Number(id));
    if (!u || u.deleted) throw new AppError('User not found', 404);
    return u;
  };
  const blocked = (a, b) => !!one('SELECT 1 FROM blocks WHERE (user_id = ? AND target_id = ?) OR (user_id = ? AND target_id = ?)', a, b, b, a);

  r.get('/config', (req, res) => res.json({
    firebase: config.firebase.projectId && config.firebase.apiKey ? config.firebase : null,
    devMode: config.devMode, payments: payProvider, voice: voiceEnabled, economy, categories: CATEGORIES,
    spin: { symbols: SYMBOLS, triple: TRIPLE, pair: PAIR, bets: BETS },
  }));
  const loginLimit = rateLimit(20, 60_000, (req) => req.ip);
  r.post('/auth/firebase', loginLimit, async (req, res) => res.json(await loginWithFirebase(parse({ idToken: z.string().max(5000) }, req.body).idToken)));
  r.post('/auth/dev', loginLimit, async (req, res) => res.json(await loginDev(parse({ name: text(24, 'Name') }, req.body).name)));

  r.use(async (req, res, next) => { req.user = await userFromToken((req.headers.authorization || '').replace(/^Bearer /, '')); next(); });
  r.use(rateLimit(300, 60_000, (req) => req.user.id));

  const me = (id) => {
    const u = getUser(id);
    return {
      ...publicUser(u), name: u.name, onboarded: !!u.onboarded, diamonds: u.diamonds, beans: u.beans, coins: u.coins, stock: u.stock, vipUntil: u.vip_until,
      dailyReady: u.last_daily !== today(),
      items: all('SELECT item_id FROM owned_items WHERE user_id = ?', id).map((x) => x.item_id),
      blocked: all('SELECT target_id FROM blocks WHERE user_id = ?', id).map((x) => x.target_id),
      unread: one('SELECT COUNT(*) AS n FROM messages WHERE to_id = ? AND read = 0', id).n,
      alerts: one('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0', id).n,
    };
  };
  r.get('/me', (req, res) => res.json(me(req.user.id)));
  r.put('/me', (req, res) => {
    const b = parse({ name: text(24, 'Name'), avatar: text(16, 'Avatar'), bio: z.string().trim().max(160).default(''), country: z.string().trim().max(40).default(''), birthdate: z.iso.date('Enter your date of birth').optional() }, req.body);
    if (!req.user.onboarded) {
      if (!b.birthdate) throw new AppError('Enter your date of birth');
      const cutoff = new Date(); cutoff.setUTCFullYear(cutoff.getUTCFullYear() - MIN_AGE);
      if (new Date(b.birthdate) > cutoff) throw new AppError(`You must be ${MIN_AGE} or older to use ELU`, 403);
      run('UPDATE users SET birthdate = ?, onboarded = 1 WHERE id = ?', b.birthdate, req.user.id);
    }
    run('UPDATE users SET name = ?, avatar = ?, bio = ?, country = ? WHERE id = ?', b.name, b.avatar, b.bio, b.country, req.user.id);
    res.json(me(req.user.id));
  });
  r.delete('/me', (req, res) => {
    const id = req.user.id;
    rooms.leave(id);
    for (const x of all('SELECT id FROM rooms WHERE host_id = ? AND closed = 0', id)) rooms.close(x.id);
    tx(() => {
      // Money records stay for accounting; everything personal goes.
      run(`UPDATE users SET deleted = 1, auth_uid = 'deleted:' || id, name = 'Deleted user', avatar = '👤', bio = '', country = '', birthdate = NULL WHERE id = ?`, id);
      run('DELETE FROM moment_likes WHERE user_id = ? OR moment_id IN (SELECT id FROM moments WHERE user_id = ?)', id, id);
      run('DELETE FROM moments WHERE user_id = ?', id);
      run('DELETE FROM messages WHERE from_id = ? OR to_id = ?', id, id);
      run('DELETE FROM follows WHERE user_id = ? OR target_id = ?', id, id);
      run('DELETE FROM blocks WHERE user_id = ? OR target_id = ?', id, id);
      run('DELETE FROM notifications WHERE user_id = ?', id);
    });
    io.in(`user:${id}`).disconnectSockets(true);
    res.json({ ok: true });
  });

  // Everything below needs a finished, age-checked profile.
  r.use((req, res, next) => { if (!req.user.onboarded) throw new AppError('Finish your profile first', 403); next(); });
  r.post('/me/daily', (req, res) => res.json({ coins: wallet.claimDaily(req.user.id) }));

  // ---- People ----
  r.get('/users', (req, res) => {
    const q = String(req.query.q || '').trim();
    const rows = q
      ? all("SELECT * FROM users WHERE deleted = 0 AND banned = 0 AND onboarded = 1 AND (elu_id = ? OR name LIKE ? ESCAPE '\\') LIMIT 30", q, `%${q.replace(/[\\%_]/g, '\\$&')}%`)
      : all('SELECT * FROM users WHERE deleted = 0 AND banned = 0 AND onboarded = 1 AND id != ? ORDER BY id DESC LIMIT 30', req.user.id);
    res.json(rows.map(publicUser));
  });
  r.get('/users/:id', (req, res) => {
    const u = target(req.params.id);
    res.json({
      ...publicUser(u),
      followers: one('SELECT COUNT(*) AS n FROM follows WHERE target_id = ?', u.id).n, following: one('SELECT COUNT(*) AS n FROM follows WHERE user_id = ?', u.id).n,
      gifts: one("SELECT COUNT(*) AS n FROM ledger WHERE user_id = ? AND kind = 'gift_received'", u.id).n,
      isFollowing: !!one('SELECT 1 FROM follows WHERE user_id = ? AND target_id = ?', req.user.id, u.id),
      isBlocked: !!one('SELECT 1 FROM blocks WHERE user_id = ? AND target_id = ?', req.user.id, u.id),
      moments: moments('m.user_id = ?', req.user.id, u.id),
    });
  });
  r.get('/users/:id/:list', (req, res) => {
    const [a, b] = req.params.list === 'followers' ? ['user_id', 'target_id'] : ['target_id', 'user_id'];
    res.json(all(`SELECT u.* FROM follows f JOIN users u ON u.id = f.${a} WHERE f.${b} = ? LIMIT 200`, Number(req.params.id)).map(publicUser));
  });
  r.post('/users/:id/follow', (req, res) => {
    const u = target(req.params.id);
    if (u.id === req.user.id) throw new AppError('That’s you');
    if (run('DELETE FROM follows WHERE user_id = ? AND target_id = ?', req.user.id, u.id).changes) return res.json({ following: false });
    if (blocked(req.user.id, u.id)) throw new AppError('You can’t follow this person', 403);
    run('INSERT INTO follows VALUES (?,?)', req.user.id, u.id);
    notify(u.id, `${req.user.name} started following you`, `/u/${req.user.id}`);
    res.json({ following: true });
  });
  r.post('/users/:id/block', (req, res) => {
    const u = target(req.params.id);
    if (u.id === req.user.id) throw new AppError('That’s you');
    if (run('DELETE FROM blocks WHERE user_id = ? AND target_id = ?', req.user.id, u.id).changes) return res.json({ blocked: false });
    tx(() => {
      run('INSERT INTO blocks VALUES (?,?)', req.user.id, u.id);
      run('DELETE FROM follows WHERE (user_id = ? AND target_id = ?) OR (user_id = ? AND target_id = ?)', req.user.id, u.id, u.id, req.user.id);
    });
    res.json({ blocked: true });
  });
  r.post('/reports', rateLimit(10, 60_000, (req) => `report:${req.user.id}`), (req, res) => {
    const b = parse({ type: z.enum(['user', 'room', 'moment']), id: posInt('a target'), reason: text(60, 'Reason'), details: z.string().trim().max(500).default('') }, req.body);
    run('INSERT INTO reports (reporter_id, target_type, target_id, reason, details, created_at) VALUES (?,?,?,?,?,?)', req.user.id, b.type, b.id, b.reason, b.details, Date.now());
    res.json({ ok: true });
  });

  // ---- Rooms ----
  r.get('/rooms', (req, res) => res.json(rooms.list({ category: req.query.category, q: req.query.q, mine: !!req.query.mine, userId: req.user.id })));
  r.post('/rooms', (req, res) => {
    const b = parse({ title: text(40, 'Room name'), category: z.enum(CATEGORIES), emoji: text(16, 'Icon'), password: z.string().max(32).optional() }, req.body);
    res.json({ id: rooms.create(req.user, b) });
  });

  // ---- Direct messages ----
  r.get('/chats', (req, res) => {
    const id = req.user.id;
    res.json(all(`SELECT other, MAX(id) AS last, SUM(to_id = ? AND read = 0) AS unread FROM
      (SELECT id, to_id, read, CASE WHEN from_id = ? THEN to_id ELSE from_id END AS other FROM messages WHERE from_id = ? OR to_id = ?)
      GROUP BY other ORDER BY last DESC LIMIT 100`, id, id, id, id).map((c) => {
      const m = one('SELECT * FROM messages WHERE id = ?', c.last);
      return { user: publicUser(getUser(c.other)), text: m.text, mine: m.from_id === id, at: m.created_at, unread: c.unread };
    }));
  });
  const msg = (m) => ({ id: m.id, from: m.from_id, to: m.to_id, text: m.text, at: m.created_at });
  r.get('/chats/:id', (req, res) => {
    const u = target(req.params.id);
    run('UPDATE messages SET read = 1 WHERE from_id = ? AND to_id = ? AND read = 0', u.id, req.user.id);
    res.json({
      user: publicUser(u),
      messages: all('SELECT * FROM messages WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?) ORDER BY id DESC LIMIT 100', req.user.id, u.id, u.id, req.user.id).reverse().map(msg),
    });
  });
  r.post('/chats/:id', rateLimit(40, 60_000, (req) => `dm:${req.user.id}`), (req, res) => {
    const u = target(req.params.id), b = parse({ text: text(1000, 'Message') }, req.body);
    if (u.id === req.user.id) throw new AppError('That’s you');
    if (blocked(req.user.id, u.id)) throw new AppError('You can’t message this person', 403);
    const { lastInsertRowid } = run('INSERT INTO messages (from_id, to_id, text, created_at) VALUES (?,?,?,?)', req.user.id, u.id, b.text, Date.now());
    const m = msg(one('SELECT * FROM messages WHERE id = ?', lastInsertRowid));
    io.to(`user:${u.id}`).to(`user:${req.user.id}`).emit('dm', m);
    io.to(`user:${u.id}`).emit('me:changed');
    res.json(m);
  });

  // ---- Moments ----
  const moments = (where, meId, ...args) => all(`SELECT m.*, (SELECT COUNT(*) FROM moment_likes l WHERE l.moment_id = m.id) AS likes,
      EXISTS (SELECT 1 FROM moment_likes l WHERE l.moment_id = m.id AND l.user_id = ?) AS liked
      FROM moments m WHERE ${where} AND m.user_id NOT IN (SELECT target_id FROM blocks WHERE user_id = ?) ORDER BY m.id DESC LIMIT 50`, meId, ...args, meId)
    .map((m) => ({ id: m.id, text: m.text, at: m.created_at, likes: m.likes, liked: !!m.liked, user: publicUser(getUser(m.user_id)) }));
  r.get('/moments', (req, res) => res.json(req.query.following
    ? moments('m.user_id IN (SELECT target_id FROM follows WHERE user_id = ?)', req.user.id, req.user.id)
    : moments('1 = 1', req.user.id)));
  r.post('/moments', rateLimit(10, 60_000, (req) => `moment:${req.user.id}`), (req, res) => {
    run('INSERT INTO moments (user_id, text, created_at) VALUES (?,?,?)', req.user.id, parse({ text: text(500, 'Text') }, req.body).text, Date.now());
    res.json({ ok: true });
  });
  r.post('/moments/:id/like', (req, res) => {
    const m = one('SELECT * FROM moments WHERE id = ?', Number(req.params.id));
    if (!m) throw new AppError('This moment was deleted', 404);
    if (!run('DELETE FROM moment_likes WHERE moment_id = ? AND user_id = ?', m.id, req.user.id).changes) run('INSERT INTO moment_likes VALUES (?,?)', m.id, req.user.id);
    res.json({ ok: true });
  });
  r.delete('/moments/:id', (req, res) => {
    const id = Number(req.params.id);
    if (run('DELETE FROM moments WHERE id = ? AND user_id = ?', id, req.user.id).changes) run('DELETE FROM moment_likes WHERE moment_id = ?', id);
    res.json({ ok: true });
  });

  r.get('/notifications', (req, res) => {
    const rows = all('SELECT id, text, link, read, created_at AS at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', req.user.id);
    run('UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0', req.user.id);
    res.json(rows);
  });
  r.get('/leaderboard/:kind', (req, res) => {
    const kind = { senders: 'gift_sent', receivers: 'gift_received', games: 'game_win' }[req.params.kind];
    if (!kind) throw new AppError('Unknown leaderboard', 404);
    res.json(all(`SELECT user_id, SUM(ABS(delta)) AS score FROM ledger WHERE kind = ? AND created_at > ? GROUP BY user_id ORDER BY score DESC LIMIT 50`, kind, Date.now() - 7 * 864e5)
      .map((x) => ({ score: x.score, user: publicUser(getUser(x.user_id)) })));
  });

  // ---- Wallet ----
  r.get('/wallet', (req, res) => res.json({
    ledger: all('SELECT id, currency, delta, kind, note, created_at AS at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 60', req.user.id),
    withdrawals: all('SELECT id, beans, paise, method, status, created_at AS at FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 20', req.user.id),
    sellers: all("SELECT * FROM users WHERE role = 'seller' AND stock > 0 AND banned = 0 AND deleted = 0 LIMIT 20").map(publicUser),
  }));
  r.post('/pay/checkout', async (req, res) => res.json(await checkout(req.user, parse({ packId: z.string() }, req.body).packId)));
  r.post('/pay/confirm', async (req, res) => res.json(await confirmPayment(req.user, parse({ orderId: z.string().max(60), paymentId: z.string().max(60), signature: z.string().max(200) }, req.body))));
  r.post('/wallet/exchange', (req, res) => res.json({ diamonds: wallet.exchange(req.user.id, parse({ beans: posInt('an amount') }, req.body).beans) }));
  r.post('/wallet/withdraw', (req, res) => {
    const b = parse({ beans: posInt('an amount'), method: z.enum(['UPI', 'Bank transfer']), account: text(120, 'Account details') }, req.body);
    if (b.method === 'UPI' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(b.account)) throw new AppError('Enter a UPI ID like name@bank');
    if (b.method === 'Bank transfer' && !/\b[A-Z]{4}0[A-Z0-9]{6}\b/i.test(b.account)) throw new AppError('Include the bank’s IFSC code, like SBIN0001234');
    wallet.requestWithdrawal(req.user.id, b.beans, b.method, b.account);
    res.json({ ok: true });
  });
  r.post('/wallet/transfer', (req, res) => {
    const b = parse({ eluId: text(10, 'ELU ID'), diamonds: posInt('an amount') }, req.body);
    const u = one('SELECT * FROM users WHERE elu_id = ? AND deleted = 0', b.eluId);
    if (!u) throw new AppError('No user has this ELU ID', 404);
    wallet.sellerTransfer(req.user, u, b.diamonds);
    notify(u.id, `You received ${b.diamonds} diamonds from ${req.user.name}`, '/wallet');
    res.json({ name: u.name });
  });
  r.post('/store/buy', (req, res) => { wallet.buyItem(req.user.id, parse({ id: z.string() }, req.body).id); res.json(me(req.user.id)); });
  r.post('/store/wear', (req, res) => {
    const { id } = parse({ id: z.string().nullable() }, req.body);
    if (id && !one('SELECT 1 FROM owned_items WHERE user_id = ? AND item_id = ?', req.user.id, id)) throw new AppError('You don’t own this');
    run('UPDATE users SET frame = ? WHERE id = ?', id, req.user.id);
    res.json(me(req.user.id));
  });

  // ---- Games ----
  r.get('/games', (req, res) => res.json(games.list()));
  r.post('/games/spin', (req, res) => res.json(spin(req.user.id, parse({ bet: posInt('a bet') }, req.body).bet)));

  r.use('/admin', adminRoutes({ io, rooms, notify }));
  return r;
}
