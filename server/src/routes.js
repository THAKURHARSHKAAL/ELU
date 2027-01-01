import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { config, contact, coinsFor, COVERS, economy, handleProblem, PREMIUM_AVATARS, PROFESSIONS, ROOM_NAME, ROOM_RULES, ROOM_THEMES, today } from './config.js';
import { getUser, loginDev, loginWithFirebase, publicUser, userByEluId, userFromToken } from './auth.js';
import * as wallet from './wallet.js';
import { buyItem, wear } from './store.js';
import { itemOf, PREMIUM_THEMES } from './catalog.js';
import { ownedItems, vipUntils } from './items.js';
import { bump, gameOfDay } from './tasks.js';
import { buyPass, onReward, passOf, progress } from './pass.js';
import { addMedia, dropMoment, dropMomentsOf, LIMITS, mediaInfo, mediaPart, momentMedia, useMedia } from './media.js';
import { arcadeBoard, boostArcade, finishArcade, startArcade } from './games/arcade.js';
import { checkout, confirmPayment, payProvider } from './payments.js';
import { voiceEnabled } from './voice.js';
import { CATEGORIES } from './rooms.js';
import { spin, SYMBOLS, TRIPLE, PAIR, BETS } from './games/spin.js';
import { rateLimit } from './limit.js';
import { adminRoutes } from './admin.js';
import { addPhoto, readPhoto, removePhotos, usePhoto } from './photos.js';
import { board } from './top.js';
import { closeWeeks, coupleOf, cpRoutes, endCouples, familyRoutes, isBlocked as blocked, leaveFamily, topCouples, topFamilies } from './social.js';
import { findPeople, world } from './discover.js';
import { dropExtras, extraRoutes } from './extra.js';
import { dropMine, mineRoutes, privately, visited, welcomeInvited } from './mine.js';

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
  wallet.whenSvip((id, level) => { notify(id, `You reached SVIP ${level}. Your new things are in your bag`, '/svip'); rooms.shout(id, (name) => `${name} is SVIP ${level} now`); });
  onReward((id, msg) => notify(id, msg, '/pass'));
  const target = (id) => {
    const u = getUser(Number(id));
    if (!u || u.deleted) throw new AppError('User not found', 404);
    return u;
  };

  r.get('/config', (req, res) => res.json({
    firebase: config.firebase.projectId && config.firebase.apiKey ? config.firebase : null,
    contact, devMode: config.devMode, payments: payProvider, voice: voiceEnabled, economy, categories: CATEGORIES, professions: PROFESSIONS, covers: COVERS, premiumAvatars: PREMIUM_AVATARS,
    spin: { symbols: SYMBOLS, triple: TRIPLE, pair: PAIR, bets: BETS },
  }));
  r.get('/img/:id', (req, res) => { res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=604800', 'Content-Security-Policy': "default-src 'none'", 'Cross-Origin-Resource-Policy': 'cross-origin' }); res.send(readPhoto(req.params.id)); });
  // Videos ask for one part at a time, so jumping around in them works.
  r.get('/media/:id', (req, res) => {
    const m = mediaInfo(req.params.id), want = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let from = 0, to = m.size - 1;
    if (want && (want[1] || want[2])) {
      from = want[1] ? Number(want[1]) : Math.max(0, m.size - Number(want[2]));
      to = Math.min(to, want[1] && want[2] ? Number(want[2]) : to, from + 2_000_000 - 1);
      if (from > to) { res.set('Content-Range', `bytes */${m.size}`); return res.sendStatus(416); }
      res.status(206).set('Content-Range', `bytes ${from}-${to}/${m.size}`);
    }
    res.set({ 'Content-Type': m.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=604800', 'Content-Security-Policy': "default-src 'none'", 'Cross-Origin-Resource-Policy': 'cross-origin' });
    res.end(mediaPart(m.id, from, to - from + 1));
  });
  const loginLimit = rateLimit(20, 60_000, (req) => req.ip);
  r.post('/auth/firebase', loginLimit, async (req, res) => res.json(await loginWithFirebase(parse({ idToken: z.string().max(5000) }, req.body).idToken)));
  r.post('/auth/dev', loginLimit, async (req, res) => res.json(await loginDev(parse({ name: text(24, 'Name') }, req.body).name)));

  r.use(async (req, res, next) => { req.user = await userFromToken((req.headers.authorization || '').replace(/^Bearer /, '')); next(); });
  r.use(rateLimit(300, 60_000, (req) => req.user.id));

  const me = (id) => {
    const u = getUser(id);
    return {
      ...publicUser(u), name: u.name, onboarded: !!u.onboarded, diamonds: u.diamonds, beans: u.beans, coins: u.coins, stock: u.stock, vipUntil: Math.max(...vipUntils(u)), vipUntils: vipUntils(u), verifiedUntil: u.verified_until, link: u.link, cover: u.cover,
      dailyReady: u.last_daily !== today(), dailyCoins: coinsFor(), today: today(), gameOfDay: gameOfDay(), ...privately(u),
      items: ownedItems(id),
      blocked: all('SELECT target_id FROM blocks WHERE user_id = ?', id).map((x) => x.target_id),
      unread: one('SELECT COUNT(*) AS n FROM messages WHERE to_id = ? AND read = 0', id).n,
      alerts: one('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0', id).n,
    };
  };
  r.post('/photos', rateLimit(15, 600_000, (req) => `photo:${req.user.id}`), (req, res) => res.json({ id: addPhoto(req.user.id, req.body?.data) }));
  r.post('/media', rateLimit(20, 600_000, (req) => `media:${req.user.id}`), (req, res) => { if (!req.user.onboarded) throw new AppError('Finish your profile first', 403); res.json(addMedia(req.user.id, req.body?.data)); });
  r.get('/me', (req, res) => res.json(me(req.user.id)));
  r.put('/me', (req, res) => {
    const b = parse({ name: text(24, 'Name'), avatar: text(40, 'Avatar'), bio: z.string().trim().max(160).default(''), country: z.string().trim().max(40).default(''), birthdate: z.iso.date('Enter your date of birth').optional(),
      handle: z.string().trim().toLowerCase().max(21).optional(), profession: z.enum(['', ...PROFESSIONS]).optional(), link: z.string().trim().max(200).optional(), cover: z.enum(COVERS).optional(),
      gender: z.enum(['', 'male', 'female']).optional(), inviteCode: z.string().trim().max(12).optional() }, req.body);
    if (b.avatar.startsWith('p:') && b.avatar !== req.user.avatar) usePhoto(req.user.id, b.avatar.slice(2));
    const now = req.user;
    if (b.handle && handleProblem(b.handle)) throw new AppError(handleProblem(b.handle));
    if (b.handle && one('SELECT 1 FROM users WHERE handle = ? AND id != ?', b.handle, now.id)) throw new AppError('Someone already has this username');
    if (b.link) {
      if (!/^[a-z][a-z0-9+.-]*:/i.test(b.link)) b.link = `https://${b.link}`;
      let url; try { url = new URL(b.link); } catch { /* handled below */ }
      if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.') || url.username) throw new AppError('Enter a web link like example.com/me');
      b.link = url.href;
    }
    if (PREMIUM_AVATARS.includes(b.avatar) && b.avatar !== now.avatar && !(now.verified_until > Date.now())) throw new AppError('This character is for verified members', 403);
    if (!req.user.onboarded) {
      if (!b.birthdate) throw new AppError('Enter your date of birth');
      const cutoff = new Date(); cutoff.setUTCFullYear(cutoff.getUTCFullYear() - MIN_AGE);
      if (new Date(b.birthdate) > cutoff) throw new AppError(`You must be ${MIN_AGE} or older to use ELU`, 403);
      const friend = b.inviteCode && userByEluId(b.inviteCode);
      if (b.inviteCode && (!friend?.onboarded || friend.banned || friend.id === now.id)) throw new AppError('No one has this invitation code. Check it or leave it empty');
      tx(() => {
        run('UPDATE users SET birthdate = ?, onboarded = 1 WHERE id = ?', b.birthdate, req.user.id);
        if (!friend) return;
        welcomeInvited(req.user.id, friend.id);
        notify(friend.id, `${b.name} joined ELU with your code`, `/u/${req.user.id}`);
      });
    }
    run('UPDATE users SET name = ?, avatar = ?, bio = ?, country = ?, handle = ?, profession = ?, link = ?, cover = ?, gender = ? WHERE id = ?', b.name, b.avatar, b.bio, b.country,
      b.handle === undefined ? now.handle : b.handle || null, b.profession ?? now.profession, b.link ?? now.link, b.cover ?? now.cover, b.gender ?? now.gender, now.id);
    res.json(me(req.user.id));
  });
  r.delete('/me', (req, res) => {
    const id = req.user.id;
    rooms.leave(id); leaveFamily(id); endCouples(id); removePhotos(id); dropMomentsOf(id); dropExtras(id); dropMine(id); run('DELETE FROM media WHERE user_id = ? AND used = 0', id); run('DELETE FROM room_admins WHERE user_id = ?', id);
    for (const x of all('SELECT id FROM rooms WHERE host_id = ? AND closed = 0', id)) rooms.close(x.id);
    tx(() => {
      // Money records stay for accounting; everything personal goes.
      run(`UPDATE users SET deleted = 1, auth_uid = 'deleted:' || id, name = 'Deleted user', avatar = '👤', bio = '', country = '', birthdate = NULL, handle = NULL, profession = '', link = '', cover = 'aqua', gender = '', verified_until = 0, frame = NULL, entry = NULL, bubble = NULL, ring = NULL, page = NULL, card = NULL, box = NULL, plate = NULL, nice = NULL, badges = '[]' WHERE id = ?`, id);
      for (const t of ['pass', 'pass_daily', 'pass_rewards', 'arcade']) run(`DELETE FROM ${t} WHERE user_id = ?`, id);
      run('DELETE FROM moment_likes WHERE user_id = ? OR moment_id IN (SELECT id FROM moments WHERE user_id = ?)', id, id);
      run('DELETE FROM messages WHERE from_id = ? OR to_id = ?', id, id);
      run('DELETE FROM follows WHERE user_id = ? OR target_id = ?', id, id);
      run('DELETE FROM blocks WHERE user_id = ? OR target_id = ?', id, id);
      run('DELETE FROM notifications WHERE user_id = ?', id);
      run('DELETE FROM room_visits WHERE user_id = ?', id); run('DELETE FROM room_members WHERE user_id = ?', id);
    });
    io.in(`user:${id}`).disconnectSockets(true);
    res.json({ ok: true });
  });

  // Everything below needs a finished, age-checked profile.
  r.use((req, res, next) => { if (!req.user.onboarded) throw new AppError('Finish your profile first', 403); next(); });
  r.post('/me/daily', (req, res) => { const coins = wallet.claimDaily(req.user.id); progress(req.user.id, 'daily'); res.json({ coins }); });

  /** Numbers for people with a professional account. */
  r.get('/me/insights', (req, res) => {
    const id = req.user.id, week = Date.now() - 7 * 864e5;
    const g = one("SELECT COUNT(*) AS n, COALESCE(SUM(delta), 0) AS beans FROM ledger WHERE user_id = ? AND kind = 'gift_received' AND created_at > ?", id, week);
    res.json({ gifts: g.n, beans: g.beans, likes: one('SELECT COUNT(*) AS n FROM moment_likes WHERE moment_id IN (SELECT id FROM moments WHERE user_id = ?)', id).n, posts: one('SELECT COUNT(*) AS n FROM moments WHERE user_id = ? AND created_at > ?', id, week).n });
  });

  // ---- People ----
  r.get('/users', (req, res) => {
    res.json(findPeople(req.user.id, req.query.q));
  });
  r.get('/world', (req, res) => res.json(world(req.user.id, String(req.query.country || ''))));
  r.get('/search', (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 40);
    res.json({ people: findPeople(req.user.id, q), rooms: q ? rooms.list({ q, userId: req.user.id }) : [] });
  });
  r.get('/users/:id', (req, res) => {
    const u = target(req.params.id);
    visited(u.id, req.user);
    res.json({
      ...publicUser(u), link: u.link, cover: u.cover, cp: coupleOf(u.id), posts: one('SELECT COUNT(*) AS n FROM moments WHERE user_id = ?', u.id).n,
      followers: one('SELECT COUNT(*) AS n FROM follows WHERE target_id = ?', u.id).n, following: one('SELECT COUNT(*) AS n FROM follows WHERE user_id = ?', u.id).n,
      friends: one('SELECT COUNT(*) AS n FROM follows f JOIN follows g ON g.user_id = f.target_id AND g.target_id = f.user_id WHERE f.user_id = ?', u.id).n,
      gifts: one("SELECT COUNT(*) AS n FROM ledger WHERE user_id = ? AND kind = 'gift_received'", u.id).n,
      isFollowing: !!one('SELECT 1 FROM follows WHERE user_id = ? AND target_id = ?', req.user.id, u.id),
      isBlocked: !!one('SELECT 1 FROM blocks WHERE user_id = ? AND target_id = ?', req.user.id, u.id),
      moments: moments('m.user_id = ?', req.user.id, u.id),
    });
  });
  // Friends are people who follow each other.
  const FRIENDS = 'follows f JOIN follows g ON g.user_id = f.target_id AND g.target_id = f.user_id';
  r.get('/users/:id/:list', (req, res) => {
    const id = Number(req.params.id);
    const from = { friends: `${FRIENDS} JOIN users u ON u.id = f.target_id WHERE f.user_id = ?`, followers: 'follows f JOIN users u ON u.id = f.user_id WHERE f.target_id = ?', following: 'follows f JOIN users u ON u.id = f.target_id WHERE f.user_id = ?' }[req.params.list];
    if (!from) throw new AppError('Not found', 404);
    res.json(all(`SELECT u.* FROM ${from} LIMIT 200`, id).map(publicUser));
  });
  r.post('/users/:id/follow', (req, res) => {
    const u = target(req.params.id);
    if (u.id === req.user.id) throw new AppError('That’s you');
    if (run('DELETE FROM follows WHERE user_id = ? AND target_id = ?', req.user.id, u.id).changes) return res.json({ following: false });
    if (blocked(req.user.id, u.id)) throw new AppError('You can’t follow this person', 403);
    run('INSERT INTO follows VALUES (?,?)', req.user.id, u.id);
    bump(req.user.id, 'follow');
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
    const b = parse({ type: z.enum(['user', 'room', 'moment', 'family']), id: posInt('a target'), reason: text(60, 'Reason'), details: z.string().trim().max(500).default('') }, req.body);
    run('INSERT INTO reports (reporter_id, target_type, target_id, reason, details, created_at) VALUES (?,?,?,?,?,?)', req.user.id, b.type, b.id, b.reason, b.details, Date.now());
    res.json({ ok: true });
  });

  // ---- Rooms ----
  r.get('/rooms', (req, res) => res.json(rooms.list({ category: req.query.category, q: req.query.q, country: req.query.country, sort: req.query.sort, userId: req.user.id })));
  r.get('/rooms/mine', (req, res) => res.json(rooms.mine(req.user.id)));
  r.get('/rooms/suggested', (req, res) => res.json(rooms.suggested(req.user.id)));
  r.get('/home', (req, res) => {
    const top = all("SELECT user_id, SUM(ABS(delta)) AS score FROM ledger WHERE kind = 'gift_sent' AND created_at > ? GROUP BY user_id ORDER BY score DESC LIMIT 3", Date.now() - 7 * 864e5);
    res.json({ ...rooms.home(req.user.id), top: top.map((x) => ({ user: publicUser(getUser(x.user_id)), score: x.score })), couple: topCouples(1)[0] || null, families: topFamilies(3) });
  });
  r.post('/rooms', (req, res) => {
    const b = parse({ title: text(ROOM_NAME, 'Room name'), category: z.enum(CATEGORIES).default('chat'), emoji: text(16, 'Icon').default('💬'),
      rules: z.string().trim().max(ROOM_RULES, `Use ${ROOM_RULES} letters or fewer for the rules`).optional(), country: z.string().max(40).optional(), theme: z.enum([...ROOM_THEMES, ...PREMIUM_THEMES]).optional(), password: z.string().max(32).optional(), photo: z.string().max(40).optional() }, req.body);
    res.json({ id: rooms.create(req.user, b) });
  });

  r.use('/family', familyRoutes({ notify }));
  r.use('/cp', cpRoutes({ notify, me }));
  closeWeeks(notify); setInterval(() => { try { closeWeeks(notify); } catch (e) { console.error(e); } }, 60_000).unref?.();

  // ---- Direct messages ----
  r.get('/chats', (req, res) => {
    const id = req.user.id, from = req.user.chats_from;
    res.json(all(`SELECT other, MAX(id) AS last, SUM(to_id = ? AND read = 0) AS unread FROM
      (SELECT id, to_id, read, CASE WHEN from_id = ? THEN to_id ELSE from_id END AS other FROM messages WHERE (from_id = ? OR to_id = ?) AND id > ?)
      GROUP BY other ORDER BY last DESC LIMIT 100`, id, id, id, id, from).map((c) => {
      const m = one('SELECT * FROM messages WHERE id = ?', c.last);
      return { user: publicUser(getUser(c.other)), text: m.text, mine: m.from_id === id, at: m.created_at, unread: c.unread };
    }));
  });
  /** Some people only want messages from those they follow, or wrote to first. */
  const notStranger = (id, u) => { if (u.no_strangers && !one('SELECT 1 FROM follows WHERE user_id = ? AND target_id = ?', u.id, id) && !one('SELECT 1 FROM messages WHERE from_id = ? AND to_id = ?', u.id, id)) throw new AppError(`${u.name} only takes messages from people they follow`, 403); };
  function sendMessage(from, to, words, card) {
    const { lastInsertRowid } = run('INSERT INTO messages (from_id, to_id, text, card, created_at) VALUES (?,?,?,?,?)', from.id, to.id, words, card ? JSON.stringify(card) : '', Date.now());
    const m = msg(one('SELECT * FROM messages WHERE id = ?', lastInsertRowid));
    io.to(`user:${to.id}`).to(`user:${from.id}`).emit('dm', m);
    io.to(`user:${to.id}`).emit('me:changed');
    return m;
  }
  const { cardOf } = extraRoutes(r, { rooms, notify, target, sendMessage, notStranger });
  mineRoutes(r, { notify, me });
  const msg = (m) => ({ id: m.id, from: m.from_id, to: m.to_id, text: m.text, card: cardOf(m), at: m.created_at });
  r.get('/chats/:id', (req, res) => {
    const u = target(req.params.id);
    run('UPDATE messages SET read = 1 WHERE from_id = ? AND to_id = ? AND read = 0', u.id, req.user.id);
    res.json({
      user: publicUser(u),
      messages: all('SELECT * FROM messages WHERE ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)) AND id > ? ORDER BY id DESC LIMIT 100', req.user.id, u.id, u.id, req.user.id, req.user.chats_from).reverse().map(msg),
    });
  });
  r.post('/chats/:id', rateLimit(40, 60_000, (req) => `dm:${req.user.id}`), (req, res) => {
    const u = target(req.params.id), b = parse({ text: text(1000, 'Message') }, req.body);
    if (u.id === req.user.id) throw new AppError('That’s you');
    if (blocked(req.user.id, u.id)) throw new AppError('You can’t message this person', 403);
    notStranger(req.user.id, u);
    res.json(sendMessage(req.user, u, b.text));
  });

  // ---- Moments ----
  const moments = (where, meId, ...args) => all(`SELECT m.*, (SELECT COUNT(*) FROM moment_likes l WHERE l.moment_id = m.id) AS likes,
      (SELECT COUNT(*) FROM moment_comments c WHERE c.moment_id = m.id) AS comments,
      EXISTS (SELECT 1 FROM moment_likes l WHERE l.moment_id = m.id AND l.user_id = ?) AS liked
      FROM moments m WHERE ${where} AND m.user_id NOT IN (SELECT target_id FROM blocks WHERE user_id = ?) ORDER BY m.id DESC LIMIT 50`, meId, ...args, meId)
    .map((m) => ({ id: m.id, text: m.text, media: momentMedia(m), room: m.room_id ? rooms.brief(m.room_id) : null, at: m.created_at, likes: m.likes, liked: !!m.liked, comments: m.comments, shares: m.shares, user: publicUser(getUser(m.user_id)) }));
  r.get('/moments', (req, res) => res.json(req.query.following
    ? moments('m.user_id IN (SELECT target_id FROM follows WHERE user_id = ?)', req.user.id, req.user.id)
    : moments('1 = 1', req.user.id)));
  r.post('/moments', rateLimit(10, 60_000, (req) => `moment:${req.user.id}`), (req, res) => {
    const b = parse({ text: z.string().trim().max(500, 'Text is too long').default(''), media: z.array(z.string().max(40)).max(LIMITS.photos, `Pick up to ${LIMITS.photos} photos`).default([]), roomId: z.number().int().optional() }, req.body);
    if (!b.text && !b.media.length && !b.roomId) throw new AppError('Write something, or add a photo or video');
    if (b.roomId && !rooms.brief(b.roomId)) throw new AppError('This room is closed', 404);
    tx(() => {
      const media = useMedia(req.user.id, [...new Set(b.media)]);
      if (media.length > 1 && media.some((m) => m.kind === 'video')) throw new AppError('One video, or up to four photos');
      run('INSERT INTO moments (user_id, text, media, room_id, created_at) VALUES (?,?,?,?,?)', req.user.id, b.text, media.length ? JSON.stringify(media) : '', b.roomId || null, Date.now());
    });
    progress(req.user.id, 'moment');
    res.json({ ok: true });
  });
  r.post('/moments/:id/like', (req, res) => {
    const m = one('SELECT * FROM moments WHERE id = ?', Number(req.params.id));
    if (!m) throw new AppError('This moment was deleted', 404);
    if (!run('DELETE FROM moment_likes WHERE moment_id = ? AND user_id = ?', m.id, req.user.id).changes) { run('INSERT INTO moment_likes VALUES (?,?)', m.id, req.user.id); bump(req.user.id, 'like'); }
    res.json({ ok: true });
  });
  r.delete('/moments/:id', (req, res) => {
    const id = Number(req.params.id);
    if (one('SELECT 1 FROM moments WHERE id = ? AND user_id = ?', id, req.user.id)) dropMoment(id);
    res.json({ ok: true });
  });

  // Three piles: what happened with your moments, people, and everything ELU itself has to say.
  const PILE = "CASE WHEN link LIKE '/u/%' THEN 'friends' WHEN link IN ('/me/profile', '/moments') THEN 'feed' ELSE 'system' END";
  r.get('/notifications/counts', (req, res) => res.json({ feed: 0, friends: 0, system: 0, ...Object.fromEntries(all(`SELECT ${PILE} AS pile, COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0 GROUP BY pile`, req.user.id).map((x) => [x.pile, x.n])) }));
  r.get('/notifications', (req, res) => {
    const pile = ['feed', 'friends', 'system'].includes(req.query.show) ? req.query.show : '';
    const rows = all(`SELECT id, text, link, read, created_at AS at FROM notifications WHERE user_id = ? AND (? = '' OR ${PILE} = ?) ORDER BY id DESC LIMIT 50`, req.user.id, pile, pile);
    run(`UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0 AND (? = '' OR ${PILE} = ?)`, req.user.id, pile, pile);
    res.json(rows);
  });
  r.get('/top/:kind/:period', (req, res) => res.json(board(req.user, req.params.kind, req.params.period)));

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
    const b = parse({ eluId: text(12, 'ELU ID'), diamonds: posInt('an amount') }, req.body);
    const u = userByEluId(b.eluId);
    if (!u) throw new AppError('No user has this ELU ID', 404);
    wallet.sellerTransfer(req.user, u, b.diamonds);
    notify(u.id, `You received ${b.diamonds} diamonds from ${req.user.name}`, '/wallet');
    res.json({ name: u.name });
  });
  r.post('/store/buy', (req, res) => {
    const b = parse({ id: z.string().max(40), days: z.number().int().optional(), price: z.number().int().optional(), toId: z.number().int().optional() }, req.body);
    if (b.toId === req.user.id) delete b.toId;
    if (b.toId && blocked(req.user.id, b.toId)) throw new AppError('You can’t send this to them', 403);
    const { item, plan, to } = buyItem(req.user.id, b);
    if (b.toId) notify(to.id, `${req.user.name} gave you ${item.name}${plan.days ? ` for ${plan.days} days` : ''}`, item.kind === 'vip' ? '/vip' : '/store?tab=mine');
    res.json(me(req.user.id));
  });
  r.post('/store/wear', (req, res) => {
    const { id, kind } = parse({ id: z.string().max(40).nullable(), kind: z.string().max(10).optional() }, req.body);
    wear(req.user.id, kind || itemOf(id)?.kind || 'frame', id); rooms.refresh(req.user.id);
    res.json(me(req.user.id));
  });
  r.get('/pass', (req, res) => res.json(passOf(req.user.id)));
  r.post('/pass/buy', (req, res) => { buyPass(req.user.id, parse({ price: z.number().int().optional() }, req.body).price); res.json(passOf(req.user.id)); });

  // ---- Games ----
  r.get('/games', (req, res) => res.json(games.list()));
  r.get('/arcade/:type', (req, res) => res.json(arcadeBoard(req.user.id, req.params.type)));
  r.post('/arcade/start', rateLimit(20, 60_000, (req) => `arcade:${req.user.id}`), (req, res) => res.json(startArcade(req.user.id, parse({ type: z.string() }, req.body).type)));
  r.post('/arcade/boost', (req, res) => { const b = boostArcade(req.user.id, parse({ id: z.string().max(60) }, req.body).id); res.json({ ...b, me: me(req.user.id) }); });
  r.post('/arcade/finish', (req, res) => { const b = parse({ id: z.string().max(60), moves: z.array(z.array(z.number())).max(600) }, req.body); res.json(finishArcade(req.user.id, b.id, b.moves)); });
  r.post('/games/spin', (req, res) => res.json(spin(req.user.id, parse({ bet: posInt('a bet') }, req.body).bet)));

  r.use('/admin', adminRoutes({ io, rooms, notify }));
  return r;
}
