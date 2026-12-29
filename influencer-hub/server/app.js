import express from 'express';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { config, PLATFORMS, METRICS, RADII, TOPICS, isConfigured } from './config.js';
import { hashPassword, checkPassword, newToken, sha, seal, unseal, rateLimiter } from './security.js';
import { cityById, searchCities, nearestCity, countryName, distanceKm, bearing } from './cities.js';
import { providers, authUrl, ConnectError } from './providers.js';

const DAY = 864e5;
const SESSION_MS = 30 * DAY;
const STALE_MS = 30 * DAY; // stats we could not renew for this long leave the leaderboard
const PAGE = 50;
const root = fileURLToPath(new URL('..', import.meta.url));

class Bad extends Error { constructor(status, message) { super(message); this.status = status; } }
const text = (v, name, min, max) => {
  if (v != null && typeof v !== 'string') throw new Bad(400, `${name} must be text.`);
  const s = (v || '').trim();
  if (s.length < min) throw new Bad(400, min === 1 ? `${name} is required.` : `${name} needs at least ${min} characters.`);
  if (s.length > max) throw new Bad(400, `${name} can be at most ${max} characters.`);
  return s;
};
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);

export function createApp(db) {
  const app = express();
  const allow = rateLimiter();
  const live = new Map(); // chat room -> set of open streams
  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
    });
    next();
  });
  app.use('/fonts', express.static(join(root, 'node_modules/@fontsource-variable/archivo'), { maxAge: '30d' }));
  app.use(express.static(join(root, 'public'), { index: false }));
  app.use(express.json({ limit: '32kb' }));

  app.use((req, res, next) => {
    // Browsers cannot send JSON cross-site without permission, so this blocks forged requests.
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('json')) throw new Bad(415, 'Send JSON.');
    const token = /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
    if (token) {
      req.sid = sha(token);
      req.user = db.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', req.sid, Date.now());
    }
    next();
  });
  const auth = (req, res, next) => { if (!req.user) throw new Bad(401, 'Log in first.'); next(); };
  const isAdmin = (u) => Boolean(u && config.admins.includes(u.handle));
  const admin = (req, res, next) => { if (!isAdmin(req.user)) throw new Bad(403, 'Admins only.'); next(); };
  const limit = (name, max, ms) => (req, res, next) => {
    if (!allow(`${name}:${req.user?.id ?? req.ip}`, max, ms)) throw new Bad(429, 'That was a lot at once. Wait a minute and try again.');
    next();
  };

  const cookie = { httpOnly: true, sameSite: 'lax', secure: config.baseUrl.startsWith('https'), path: '/' };
  const startSession = (res, userId) => {
    const token = newToken();
    db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
    db.run('INSERT INTO sessions VALUES (?, ?, ?)', sha(token), userId, Date.now() + SESSION_MS);
    res.cookie('sid', token, { ...cookie, maxAge: SESSION_MS });
  };

  const publicUser = (u) => ({
    handle: u.handle, name: u.name, bio: u.bio, niche: u.niche,
    city: u.city, country: u.country, countryName: u.country && countryName(u.country), createdAt: u.created_at,
  });
  const privateUser = (u) => ({ ...publicUser(u), email: u.email, cityId: u.city_id, admin: isAdmin(u) });
  const byHandle = (h) => {
    const u = db.get('SELECT * FROM users WHERE handle = ?', String(h).toLowerCase());
    if (!u) throw new Bad(404, 'No creator with that handle.');
    return u;
  };
  const accountsOf = (id) => db.all('SELECT * FROM accounts WHERE user_id = ? ORDER BY followers DESC', id);
  const accountView = (a) => ({
    platform: a.platform, username: a.username, url: a.url, followers: a.followers, reactions: a.reactions, fetchedAt: a.fetched_at,
  });
  const profileFields = (b) => {
    const city = cityById(b.cityId);
    if (!city) throw new Bad(400, 'Pick your city from the list, so we can rank you near home.');
    return [text(b.name, 'Name', 1, 50), text(b.bio, 'Bio', 0, 200), text(b.niche, 'Niche', 0, 30),
      city.id, city.name, city.country, city.lat, city.lon];
  };

  // ---- Accounts and profiles ----
  app.get('/api/config', (req, res) => res.json({
    demo: config.demo, topics: TOPICS, radii: RADII,
    platforms: Object.fromEntries(PLATFORMS.map((p) => [p, isConfigured(p)])),
    me: req.user ? privateUser(req.user) : null,
  }));

  app.post('/api/signup', limit('signup', 10, 36e5), async (req, res) => {
    const b = req.body || {};
    const email = text(b.email, 'Email', 3, 200).toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Bad(400, 'That email address does not look right.');
    const handle = text(b.handle, 'Handle', 3, 20).toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) throw new Bad(400, 'Handles use 3 to 20 letters, numbers or underscores.');
    if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) throw new Bad(400, 'Password needs at least 8 characters.');
    const fields = profileFields(b);
    const hash = await hashPassword(b.password);
    if (db.get('SELECT 1 FROM users WHERE handle = ?', handle)) throw new Bad(409, 'That handle is taken.');
    if (db.get('SELECT 1 FROM users WHERE email = ?', email)) throw new Bad(409, 'That email already has an account. Log in instead.');
    const { lastInsertRowid: id } = db.run(
      'INSERT INTO users (email, password, handle, created_at, name, bio, niche, city_id, city, country, lat, lon) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      email, hash, handle, Date.now(), ...fields);
    startSession(res, id);
    res.status(201).json(privateUser(db.get('SELECT * FROM users WHERE id = ?', id)));
  });

  app.post('/api/login', async (req, res) => {
    const email = text(req.body?.email, 'Email', 1, 200).toLowerCase();
    if (!allow(`login:${req.ip}:${email}`, 10, 9e5) || !allow(`login:${req.ip}`, 50, 9e5)) throw new Bad(429, 'Too many tries. Wait 15 minutes and try again.');
    const u = db.get('SELECT * FROM users WHERE email = ?', email);
    if (!await checkPassword(String(req.body?.password || '').slice(0, 200), u?.password)) throw new Bad(401, 'Email or password is wrong.');
    startSession(res, u.id);
    res.json(privateUser(u));
  });
  app.post('/api/logout', (req, res) => {
    if (req.sid) db.run('DELETE FROM sessions WHERE token_hash = ?', req.sid);
    res.clearCookie('sid', cookie).json({ ok: true });
  });

  app.patch('/api/me', auth, (req, res) => {
    db.run('UPDATE users SET name=?, bio=?, niche=?, city_id=?, city=?, country=?, lat=?, lon=? WHERE id=?', ...profileFields(req.body || {}), req.user.id);
    res.json(privateUser(db.get('SELECT * FROM users WHERE id = ?', req.user.id)));
  });
  app.delete('/api/me', auth, limit('delete', 5, 9e5), async (req, res) => {
    if (!await checkPassword(String(req.body?.password || '').slice(0, 200), req.user.password)) throw new Bad(403, 'Password is wrong.');
    db.tx(() => {
      db.run("UPDATE comments SET deleted = 1, body = '' WHERE user_id = ?", req.user.id);
      db.run('DELETE FROM users WHERE id = ?', req.user.id);
    });
    res.clearCookie('sid', cookie).json({ ok: true });
  });

  app.get('/api/cities', (req, res) => res.json(searchCities(req.query.q || '')));
  // POST keeps coordinates out of access logs. They are used once and not stored.
  app.post('/api/cities/nearest', (req, res) => {
    const { lat, lon } = req.body || {};
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Bad(400, 'Bad coordinates.');
    res.json(nearestCity(Number(lat), Number(lon)));
  });

  // ---- Leaderboard ----
  /** Builds the ranked table for a scope. Near = everyone within `radius` km of `center`. */
  function ranking({ scope, platform, metric, center, radius, country }) {
    const args = [Date.now() - STALE_MS];
    let where = 'a.fetched_at > ?';
    if (platform !== 'all') { where += ' AND a.platform = ?'; args.push(platform); }
    if (scope === 'country') { where += ' AND u.country = ?'; args.push(country); }
    if (scope === 'near') {
      where += ' AND u.lat BETWEEN ? AND ? AND km(u.lat, u.lon, ?, ?) <= ?';
      args.push(center.lat - radius / 110, center.lat + radius / 110, center.lat, center.lon, radius);
    }
    return { args, sql: `WITH scored AS (
        SELECT u.id, SUM(a.${metric}) AS value FROM users u JOIN accounts a ON a.user_id = u.id
        WHERE ${where} GROUP BY u.id
      ), ranked AS (SELECT id, value, RANK() OVER (ORDER BY value DESC) AS rank FROM scored)` };
  }
  function standing(opts, userId) {
    const { sql, args } = ranking(opts);
    const row = db.get(`${sql} SELECT rank, value, (SELECT COUNT(*) FROM ranked) AS total FROM ranked WHERE id = ?`, ...args, userId);
    if (!row) return null;
    const next = db.get(`${sql} SELECT u.handle, r.value FROM ranked r JOIN users u ON u.id = r.id WHERE r.value > ? ORDER BY r.value, r.id LIMIT 1`, ...args, row.value);
    return { ...row, next: next ? { handle: next.handle, gap: next.value - row.value } : null };
  }

  app.get('/api/leaderboard', (req, res) => {
    const q = req.query;
    const scope = oneOf(q.scope, ['near', 'country', 'world'], 'world');
    const platform = oneOf(q.platform, [...PLATFORMS, 'all'], 'instagram');
    const metric = oneOf(q.metric, METRICS, 'followers');
    const radius = oneOf(Number(q.radius), RADII, 100);
    const offset = Math.max(0, Math.trunc(Number(q.offset)) || 0);
    const center = cityById(q.cityId) || cityById(req.user?.city_id);
    if (scope !== 'world' && !center) throw new Bad(400, 'Pick a city first.');
    const opts = { scope, platform, metric, center, radius, country: center?.country };
    const { sql, args } = ranking(opts);
    const total = db.get(`${sql} SELECT COUNT(*) AS n FROM ranked`, ...args).n;
    const rows = db.all(`${sql} SELECT r.rank, r.value, u.* FROM ranked r JOIN users u ON u.id = r.id ORDER BY r.rank, r.id LIMIT ${PAGE} OFFSET ?`, ...args, offset);
    const out = {
      total, more: offset + rows.length < total,
      center: center && { id: center.id, name: center.name, country: center.country, countryName: countryName(center.country) },
      entries: rows.map((r) => ({
        rank: r.rank, value: r.value, handle: r.handle, name: r.name, niche: r.niche, city: r.city, country: r.country,
        km: scope === 'near' ? Math.round(distanceKm(center.lat, center.lon, r.lat, r.lon)) : undefined,
      })),
      me: req.user ? standing(opts, req.user.id) : null,
    };
    if (scope === 'near' && offset === 0) {
      // The map always covers the widest ring, so people see what the next ring holds.
      const wide = ranking({ ...opts, radius: RADII.at(-1) });
      out.places = db.all(`${wide.sql}, top AS (
          SELECT u.city, u.lat, u.lon, u.handle, COUNT(*) OVER (PARTITION BY u.city_id) AS count,
            ROW_NUMBER() OVER (PARTITION BY u.city_id ORDER BY r.value DESC, r.id) AS n
          FROM ranked r JOIN users u ON u.id = r.id)
        SELECT * FROM top WHERE n = 1 ORDER BY count DESC LIMIT 40`, ...wide.args)
        .map((p) => ({
          city: p.city, count: p.count, top: p.handle,
          km: distanceKm(center.lat, center.lon, p.lat, p.lon), bearing: bearing(center.lat, center.lon, p.lat, p.lon),
        }));
    }
    res.json(out);
  });

  app.get('/api/users/:handle', (req, res) => {
    const u = byHandle(req.params.handle);
    const accounts = accountsOf(u.id);
    const ranks = accounts.map((a) => {
      const base = { platform: a.platform, metric: 'followers', center: u, radius: 100, country: u.country };
      const pick = (scope) => { const s = standing({ ...base, scope }, u.id); return s && { rank: s.rank, total: s.total }; };
      return { platform: a.platform, near: u.city_id ? pick('near') : null, country: pick('country'), world: pick('world') };
    });
    res.json({ user: publicUser(u), accounts: accounts.map(accountView), ranks, posts: listPosts(req, { userId: u.id, sort: 'new' }).posts });
  });

  // ---- Connecting social accounts ----
  function saveAccount(userId, platform, s) {
    const owner = db.get('SELECT user_id FROM accounts WHERE platform = ? AND external_id = ?', platform, s.externalId);
    if (owner && owner.user_id !== userId) throw new ConnectError('That account is already connected to another profile here.');
    db.run(`INSERT INTO accounts (user_id, platform, external_id, username, url, followers, reactions, tokens, fetched_at, error)
      VALUES (?,?,?,?,?,?,?,?,?,NULL)
      ON CONFLICT (user_id, platform) DO UPDATE SET external_id=excluded.external_id, username=excluded.username, url=excluded.url,
        followers=excluded.followers, reactions=excluded.reactions, tokens=excluded.tokens, fetched_at=excluded.fetched_at, error=NULL`,
      userId, platform, s.externalId, s.username, s.url, s.followers, s.reactions, s.tokens ? seal(s.tokens) : null, Date.now());
  }
  async function refreshAccount(a) {
    if (!a.tokens || !isConfigured(a.platform)) return;
    try {
      const s = await providers[a.platform].stats(unseal(a.tokens));
      // UPDATE, not upsert: the person may have disconnected while we were waiting.
      db.run('UPDATE accounts SET username=?, url=?, followers=?, reactions=?, tokens=?, fetched_at=?, error=NULL WHERE id=? AND external_id=?',
        s.username, s.url, s.followers, s.reactions, seal(s.tokens), Date.now(), a.id, s.externalId);
    } catch (e) {
      console.error(`Refresh failed for account ${a.id}: ${e.message}`);
      db.run('UPDATE accounts SET error = ? WHERE id = ?', 'We could not update this account. Reconnect it to stay on the leaderboard.', a.id);
    }
  }
  app.refreshAll = async () => {
    for (const a of db.all('SELECT * FROM accounts WHERE tokens IS NOT NULL AND fetched_at < ?', Date.now() - DAY / 2)) await refreshAccount(a);
  };

  app.get('/api/accounts', auth, (req, res) => res.json(accountsOf(req.user.id).map((a) => ({ ...accountView(a), error: a.error }))));
  app.post('/api/accounts/:platform/refresh', auth, limit('refresh', 6, 36e5), async (req, res) => {
    const a = db.get('SELECT * FROM accounts WHERE user_id = ? AND platform = ?', req.user.id, req.params.platform);
    if (!a) throw new Bad(404, 'That account is not connected.');
    await refreshAccount(a);
    res.json({ ok: true });
  });
  app.delete('/api/accounts/:platform', auth, (req, res) => {
    db.run('DELETE FROM accounts WHERE user_id = ? AND platform = ?', req.user.id, req.params.platform);
    res.json({ ok: true });
  });
  if (config.demo) {
    app.post('/api/accounts/demo', auth, (req, res) => {
      const b = req.body || {};
      const platform = oneOf(b.platform, PLATFORMS);
      const nums = [b.followers, b.reactions].map(Number);
      if (!platform || nums.some((n) => !Number.isSafeInteger(n) || n < 0 || n > 1e9)) throw new Bad(400, 'Enter whole numbers.');
      saveAccount(req.user.id, platform, {
        externalId: `demo-${req.user.id}`, username: text(b.username, 'Username', 1, 50), url: '', followers: nums[0], reactions: nums[1],
      });
      res.json({ ok: true });
    });
  }

  const CONNECT_FAILED = 'The platform did not let us read your stats. Try again in a few minutes.';
  const newState = (userId, platform, prefix = '') => {
    const state = prefix + newToken();
    db.run('DELETE FROM oauth_states WHERE expires_at < ?', Date.now());
    db.run('INSERT INTO oauth_states VALUES (?,?,?,?)', state, userId, platform, Date.now() + 6e5);
    return state;
  };
  const settingsMsg = (res, msg) => res.redirect(`/settings?notice=${encodeURIComponent(msg)}`);
  app.get('/connect/:platform', limit('connect', 20, 36e5), (req, res) => {
    const { platform } = req.params;
    if (!req.user) return res.redirect('/login');
    if (!PLATFORMS.includes(platform) || !isConfigured(platform)) return settingsMsg(res, 'That platform is not set up yet.');
    res.redirect(authUrl(platform, newState(req.user.id, platform)));
  });
  // The Android app signs in to Instagram and Facebook in the phone's browser, which has no session here.
  // So the callback only parks the result, and the app claims it with its own session. That way nobody
  // can attach another person's account to their profile by sending them a link.
  app.post('/api/connect/:platform/app', auth, limit('connect', 20, 36e5), (req, res) => {
    const { platform } = req.params;
    if (!PLATFORMS.includes(platform) || !isConfigured(platform)) throw new Bad(400, 'That platform is not set up yet.');
    res.json({ url: authUrl(platform, newState(req.user.id, platform, 'app.')) });
  });
  app.post('/api/connect/finish', auth, limit('finish', 20, 36e5), (req, res) => {
    const link = db.get('DELETE FROM app_links WHERE code = ? AND user_id = ? AND expires_at > ? RETURNING platform, data',
      sha(String(req.body?.code || '')), req.user.id, Date.now());
    if (!link) throw new Bad(400, 'That connection link expired. Try connecting again.');
    try { saveAccount(req.user.id, link.platform, unseal(link.data)); }
    catch (e) { if (e instanceof ConnectError) throw new Bad(409, e.message); throw e; }
    res.json({ ok: true });
  });
  async function appCallback(req, res) {
    const { platform } = req.params;
    const { code, state } = req.query;
    const back = (params) => {
      const url = `influencerhub://linked?${new URLSearchParams(params)}`.replace(/&/g, '&amp;');
      res.set('Cache-Control', 'no-store').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=${url}"><title>Influencer Hub</title><body style="font:1.1rem system-ui;padding:3rem 1.5rem"><p>Almost done.</p><p><a href="${url}">Return to Influencer Hub</a></p>`);
    };
    const known = db.get('DELETE FROM oauth_states WHERE state = ? AND platform = ? AND expires_at > ? RETURNING user_id', state, platform, Date.now());
    if (!known) return back({ notice: 'That connection link expired. Try connecting again.' });
    if (typeof code !== 'string') return back({ notice: 'Connection cancelled. Nothing was linked.' });
    try {
      const stats = await providers[platform].stats(await providers[platform].exchange(code));
      const claim = newToken();
      db.run('DELETE FROM app_links WHERE expires_at < ?', Date.now());
      db.run('INSERT INTO app_links VALUES (?,?,?,?,?)', sha(claim), known.user_id, platform, seal(stats), Date.now() + 6e5);
      back({ code: claim });
    } catch (e) {
      if (!(e instanceof ConnectError)) console.error(`Connecting ${platform} failed: ${e.message}`);
      back({ notice: e instanceof ConnectError ? e.message : CONNECT_FAILED });
    }
  }
  app.get('/connect/:platform/callback', async (req, res) => {
    const { platform } = req.params;
    const { code, state } = req.query;
    if (typeof state === 'string' && state.startsWith('app.')) return appCallback(req, res);
    if (!req.user) return res.redirect('/login');
    const known = typeof state === 'string' && db.get(
      'DELETE FROM oauth_states WHERE state = ? AND user_id = ? AND platform = ? AND expires_at > ? RETURNING state',
      state, req.user.id, platform, Date.now());
    if (!known) return settingsMsg(res, 'That connection link expired. Try connecting again.');
    if (typeof code !== 'string') return settingsMsg(res, 'Connection cancelled. Nothing was linked.');
    try {
      const provider = providers[platform];
      saveAccount(req.user.id, platform, await provider.stats(await provider.exchange(code)));
      settingsMsg(res, 'Connected. You are on the leaderboard.');
    } catch (e) {
      if (!(e instanceof ConnectError)) console.error(`Connecting ${platform} failed: ${e.message}`);
      settingsMsg(res, e instanceof ConnectError ? e.message : CONNECT_FAILED);
    }
  });

  // ---- Feed ----
  const POST_SQL = `SELECT p.*, u.handle, u.name, u.city, u.country,
      COALESCE((SELECT SUM(value) FROM post_votes WHERE post_id = p.id), 0) AS score,
      (SELECT COUNT(*) FROM comments WHERE post_id = p.id AND deleted = 0) AS comments,
      COALESCE((SELECT value FROM post_votes WHERE post_id = p.id AND user_id = ?), 0) AS my_vote
    FROM posts p JOIN users u ON u.id = p.user_id`;
  const postView = (p) => ({
    id: p.id, topic: p.topic, title: p.title, body: p.body, link: p.link, createdAt: p.created_at,
    handle: p.handle, name: p.name, city: p.city, country: p.country, score: p.score, comments: p.comments, myVote: p.my_vote,
  });
  function listPosts(req, { sort = 'hot', topic, tag, userId, nearby, offset = 0 }) {
    const args = [req.user?.id ?? 0];
    const where = [];
    if (topic) { where.push('p.topic = ?'); args.push(topic); }
    if (tag) { where.push('p.id IN (SELECT post_id FROM post_tags WHERE tag = ?)'); args.push(tag); }
    if (userId) { where.push('p.user_id = ?'); args.push(userId); }
    if (nearby && req.user?.lat != null) { where.push('km(u.lat, u.lon, ?, ?) <= 100'); args.push(req.user.lat, req.user.lon); }
    if (sort === 'top') { where.push('p.created_at > ?'); args.push(Date.now() - 7 * DAY); }
    let order = 'created_at DESC';
    if (sort === 'top') order = 'score DESC, created_at DESC';
    if (sort === 'hot') { order = 'hot(score, ? - created_at) DESC, id DESC'; args.push(Date.now()); }
    const rows = db.all(`SELECT * FROM (${POST_SQL} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}) ORDER BY ${order} LIMIT 21 OFFSET ?`, ...args, offset);
    return { posts: rows.slice(0, 20).map(postView), more: rows.length > 20 };
  }
  const getPost = (req, id) => {
    const p = db.get(`${POST_SQL} WHERE p.id = ?`, req.user?.id ?? 0, Number(id) || 0);
    if (!p) throw new Bad(404, 'That post is gone.');
    return p;
  };

  app.get('/api/posts', (req, res) => {
    const q = req.query;
    if (q.nearby && !req.user) throw new Bad(401, 'Log in to see posts near you.');
    res.json(listPosts(req, {
      sort: oneOf(q.sort, ['hot', 'new', 'top'], 'hot'), topic: oneOf(q.topic, Object.keys(TOPICS)),
      tag: typeof q.tag === 'string' ? q.tag.toLowerCase() : undefined, nearby: q.nearby === '1',
      offset: Math.max(0, Math.trunc(Number(q.offset)) || 0),
    }));
  });
  app.get('/api/trends', (req, res) => res.json(db.all(`SELECT t.tag, COUNT(DISTINCT p.user_id) AS people, COUNT(*) AS posts
    FROM post_tags t JOIN posts p ON p.id = t.post_id WHERE p.created_at > ? GROUP BY t.tag ORDER BY people DESC, posts DESC, t.tag LIMIT 8`, Date.now() - 7 * DAY)));

  app.post('/api/posts', auth, limit('post', 10, 6e5), (req, res) => {
    const b = req.body || {};
    const topic = oneOf(b.topic, Object.keys(TOPICS));
    if (!topic) throw new Bad(400, 'Pick a topic.');
    const title = text(b.title, 'Title', 3, 140);
    const body = text(b.body, 'Text', 0, 5000);
    const link = text(b.link, 'Link', 0, 500);
    if (link && !/^https?:\/\//i.test(link)) throw new Bad(400, 'Links start with http:// or https://');
    const tags = new Set([...`${title} ${body}`.matchAll(/#([\p{L}\p{M}\p{N}_]{2,40})/gu)].map((m) => m[1].toLowerCase()).slice(0, 10));
    const id = db.tx(() => {
      const { lastInsertRowid } = db.run('INSERT INTO posts (user_id, topic, title, body, link, created_at) VALUES (?,?,?,?,?,?)', req.user.id, topic, title, body, link, Date.now());
      for (const t of tags) db.run('INSERT OR IGNORE INTO post_tags VALUES (?, ?)', lastInsertRowid, t);
      return lastInsertRowid;
    });
    res.status(201).json(postView(getPost(req, id)));
  });

  app.get('/api/posts/:id', (req, res) => {
    const p = getPost(req, req.params.id);
    const comments = db.all(`SELECT c.*, u.handle, u.name, COALESCE((SELECT SUM(value) FROM comment_votes WHERE comment_id = c.id), 0) AS score,
        COALESCE((SELECT value FROM comment_votes WHERE comment_id = c.id AND user_id = ?), 0) AS my_vote
      FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY score DESC, c.id`, req.user?.id ?? 0, p.id);
    res.json({
      post: postView(p),
      comments: comments.map((c) => (c.deleted
        ? { id: c.id, parentId: c.parent_id, deleted: true, createdAt: c.created_at }
        : { id: c.id, parentId: c.parent_id, body: c.body, handle: c.handle, name: c.name, score: c.score, myVote: c.my_vote, createdAt: c.created_at })),
    });
  });
  app.post('/api/posts/:id/comments', auth, limit('comment', 20, 6e4), (req, res) => {
    const p = getPost(req, req.params.id);
    const body = text(req.body?.body, 'Comment', 1, 2000);
    const parentId = req.body?.parentId == null ? null : Number(req.body.parentId) || 0;
    if (parentId !== null && !db.get('SELECT 1 FROM comments WHERE id = ? AND post_id = ? AND deleted = 0', parentId, p.id)) throw new Bad(400, 'That comment is gone.');
    const { lastInsertRowid } = db.run('INSERT INTO comments (post_id, parent_id, user_id, body, created_at) VALUES (?,?,?,?,?)', p.id, parentId, req.user.id, body, Date.now());
    res.status(201).json({ id: lastInsertRowid });
  });
  for (const kind of ['post', 'comment']) {
    app.post(`/api/${kind}s/:id/vote`, auth, limit('vote', 60, 6e4), (req, res) => {
      const id = Number(req.params.id) || 0;
      const value = req.body?.value;
      if (![-1, 0, 1].includes(value)) throw new Bad(400, 'Bad vote.');
      if (!db.get(`SELECT 1 FROM ${kind}s WHERE id = ?`, id)) throw new Bad(404, 'That is gone.');
      if (value) db.run(`INSERT INTO ${kind}_votes VALUES (?,?,?) ON CONFLICT DO UPDATE SET value = excluded.value`, id, req.user.id, value);
      else db.run(`DELETE FROM ${kind}_votes WHERE ${kind}_id = ? AND user_id = ?`, id, req.user.id);
      res.json(db.get(`SELECT COALESCE(SUM(value), 0) AS score FROM ${kind}_votes WHERE ${kind}_id = ?`, id));
    });
  }

  // ---- Live chat: one room for the world, one per country, one per city ----
  const roomsFor = (u) => [
    { id: 'world', name: 'World' },
    ...(u.country ? [{ id: `country:${u.country}`, name: countryName(u.country) }] : []),
    ...(u.city_id ? [{ id: `city:${u.city_id}`, name: u.city }] : []),
  ];
  const room = (req, res, next) => {
    if (!roomsFor(req.user).some((r) => r.id === req.params.room)) throw new Bad(403, 'You can only join rooms for your own city and country.');
    next();
  };
  const MSG_SQL = 'SELECT m.id, m.room, m.body, m.created_at AS createdAt, u.handle, u.name FROM messages m JOIN users u ON u.id = m.user_id';
  const send = (roomId, event, data) => { for (const s of live.get(roomId) || []) s.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  app.get('/api/rooms', auth, (req, res) => res.json(roomsFor(req.user)));
  app.get('/api/rooms/:room/messages', auth, room, (req, res) =>
    res.json(db.all(`${MSG_SQL} WHERE m.room = ? ORDER BY m.id DESC LIMIT 100`, req.params.room).reverse()));
  app.post('/api/rooms/:room/messages', auth, room, limit('chat', 20, 3e4), (req, res) => {
    const { lastInsertRowid } = db.run('INSERT INTO messages (room, user_id, body, created_at) VALUES (?,?,?,?)', req.params.room, req.user.id, text(req.body?.body, 'Message', 1, 500), Date.now());
    const m = db.get(`${MSG_SQL} WHERE m.id = ?`, lastInsertRowid);
    send(m.room, 'message', m);
    res.status(201).json(m);
  });
  app.get('/api/rooms/:room/stream', auth, room, (req, res) => {
    const id = req.params.room;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    if (!live.has(id)) live.set(id, new Set());
    live.get(id).add(res);
    const beat = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(beat);
      live.get(id)?.delete(res);
      if (!live.get(id)?.size) live.delete(id);
    });
  });

  // ---- Deleting and reporting ----
  const TABLES = { post: 'posts', comment: 'comments', message: 'messages' };
  const target = (kind, id) => {
    const row = TABLES[kind] && db.get(`SELECT * FROM ${TABLES[kind]} WHERE id = ?`, Number(id) || 0);
    if (!row) throw new Bad(404, 'That is already gone.');
    return row;
  };
  app.delete('/api/content/:kind/:id', auth, (req, res) => {
    const { kind } = req.params;
    const row = target(kind, req.params.id);
    if (row.user_id !== req.user.id && !isAdmin(req.user)) throw new Bad(403, 'You can only delete your own.');
    // Comments keep an empty shell so replies underneath stay readable.
    if (kind === 'comment') db.run("UPDATE comments SET deleted = 1, body = '' WHERE id = ?", row.id);
    else db.run(`DELETE FROM ${TABLES[kind]} WHERE id = ?`, row.id);
    if (kind === 'message') send(row.room, 'remove', { id: row.id });
    db.run('UPDATE reports SET resolved = 1 WHERE kind = ? AND target_id = ?', kind, row.id);
    res.json({ ok: true });
  });
  app.post('/api/reports', auth, limit('report', 20, 36e5), (req, res) => {
    const { kind, id } = req.body || {};
    const row = target(kind, id);
    db.run('INSERT OR IGNORE INTO reports (user_id, kind, target_id, reason, created_at) VALUES (?,?,?,?,?)', req.user.id, kind, row.id, text(req.body.reason, 'Reason', 1, 300), Date.now());
    res.status(201).json({ ok: true });
  });
  app.get('/api/reports', auth, admin, (req, res) => res.json(
    db.all('SELECT r.*, u.handle AS reporter FROM reports r JOIN users u ON u.id = r.user_id WHERE resolved = 0 ORDER BY r.id DESC LIMIT 100').map((r) => {
      const t = db.get(`SELECT t.*, u.handle FROM ${TABLES[r.kind]} t LEFT JOIN users u ON u.id = t.user_id WHERE t.id = ?`, r.target_id);
      return { id: r.id, kind: r.kind, targetId: r.target_id, reason: r.reason, reporter: r.reporter, author: t?.handle, text: t ? [t.title, t.body].filter(Boolean).join(': ') : '(deleted)' };
    })));
  app.post('/api/reports/:id/resolve', auth, admin, (req, res) => {
    db.run('UPDATE reports SET resolved = 1 WHERE id = ?', Number(req.params.id) || 0);
    res.json({ ok: true });
  });

  app.use('/api', () => { throw new Bad(404, 'Not found.'); });
  app.get('/{*path}', (req, res) => res.sendFile(join(root, 'public/index.html')));
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    if (res.headersSent) return next(err);
    res.status(status).json({ error: err instanceof Bad ? err.message : status < 500 ? 'Bad request.' : 'Something broke on our side. Try again.' });
  });
  return app;
}
