// Families and couples (CP). Their points come from the gifts table.
import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, tx, AppError } from './db.js';
import { economy } from './config.js';
import { getUser, publicUser, userByEluId } from './auth.js';
import { move } from './wallet.js';
import { familyLevel, familyRoom } from './ranks.js';

const WEEK = 7 * 864e5;
const check = (schema, body) => { const p = z.object(schema).safeParse(body || {}); if (!p.success) throw new AppError(p.error.issues[0].message); return p.data; };
export const isBlocked = (a, b) => !!one('SELECT 1 FROM blocks WHERE (user_id = ? AND target_id = ?) OR (user_id = ? AND target_id = ?)', a, b, b, a);

// ---- Families ----
const POINTS = `(SELECT COALESCE(SUM(g.cost), 0) FROM family_members m JOIN gifts g ON g.from_id = m.user_id AND g.created_at > MAX(m.joined_at, ?) WHERE m.family_id = f.id AND m.status = 'member')`;
const everGiven = (id) => one(`SELECT ${POINTS} AS n FROM families f WHERE f.id = ?`, 0, id).n;
/** Without words, the week's best. With words, families by name or by their leader's ID. */
export const topFamilies = (limit, q = '') => all(`SELECT f.id, f.name, f.emoji, f.owner_id, ${POINTS} AS points, (SELECT COUNT(*) FROM family_members m WHERE m.family_id = f.id AND m.status = 'member') AS members
  FROM families f WHERE ? = '' OR f.name LIKE ? ESCAPE '\\' OR f.owner_id = ? ORDER BY points DESC, members DESC, f.id LIMIT ?`, Date.now() - WEEK, q, `%${q.replace(/[\\%_]/g, '\\$&')}%`, (q && userByEluId(q)?.id) || 0, limit)
  .map(({ owner_id, ...f }) => { const boss = getUser(owner_id), level = familyLevel(everGiven(f.id)); return { ...f, avatar: boss.avatar, leader: boss.name, level, room: familyRoom(level) }; });
const seatIn = (userId) => one('SELECT * FROM family_members WHERE user_id = ?', userId);
const familyOr404 = (id) => { const f = one('SELECT * FROM families WHERE id = ?', Number(id)); if (!f) throw new AppError('This family no longer exists', 404); return f; };
function info(f, viewer) {
  const people = (status) => all(`SELECT u.*, m.joined_at FROM family_members m JOIN users u ON u.id = m.user_id WHERE m.family_id = ? AND m.status = ? ORDER BY m.joined_at`, f.id, status).map(publicUser);
  const mine = seatIn(viewer), total = everGiven(f.id), level = familyLevel(total);
  return {
    level, total, room: familyRoom(level), next: level < 10 ? 2000 * level ** 2 : null,
    id: f.id, name: f.name, emoji: f.emoji, notice: f.notice, ownerId: f.owner_id, points: one(`SELECT ${POINTS} AS n FROM families f WHERE f.id = ?`, Date.now() - WEEK, f.id).n,
    members: people('member'), requests: f.owner_id === viewer ? people('pending') : [], status: mine?.family_id === f.id ? mine.status : mine ? 'other' : null,
  };
}
export function removeFamily(id) { run('DELETE FROM family_members WHERE family_id = ?', id); run('DELETE FROM families WHERE id = ?', id); }
/** Leaving hands a family to its longest-standing member, or closes it when nobody is left. */
export const leaveFamily = (userId) => tx(() => {
  const s = seatIn(userId);
  if (!s) return;
  run('DELETE FROM family_members WHERE user_id = ?', userId);
  if (one('SELECT owner_id FROM families WHERE id = ?', s.family_id).owner_id !== userId) return;
  const next = one("SELECT user_id FROM family_members WHERE family_id = ? AND status = 'member' ORDER BY joined_at LIMIT 1", s.family_id);
  if (next) run('UPDATE families SET owner_id = ? WHERE id = ?', next.user_id, s.family_id); else removeFamily(s.family_id);
});

export function familyRoutes({ notify }) {
  const r = Router();
  r.get('/top', (req, res) => res.json(topFamilies(50, String(req.query.q || '').trim().slice(0, 30))));
  r.get('/mine', (req, res) => { const s = seatIn(req.user.id); res.json({ family: s ? info(familyOr404(s.family_id), req.user.id) : null }); });
  r.get('/:id/info', (req, res) => res.json(info(familyOr404(req.params.id), req.user.id)));
  r.post('/create', (req, res) => {
    const b = check({ name: z.string().trim().min(2, 'Give your family a name').max(20, 'Use 20 letters or fewer'), emoji: z.string().min(1).max(16), notice: z.string().trim().max(200).default('') }, req.body);
    const id = tx(() => {
      if (seatIn(req.user.id)) throw new AppError('Leave your current family first');
      if (one('SELECT 1 FROM families WHERE name = ? COLLATE NOCASE', b.name)) throw new AppError('Another family has this name');
      move(req.user.id, 'coins', -economy.familyCoins, 'family', `Started ${b.name}`);
      const { lastInsertRowid } = run('INSERT INTO families (name, emoji, notice, owner_id, created_at) VALUES (?,?,?,?,?)', b.name, b.emoji, b.notice, req.user.id, Date.now());
      run("INSERT INTO family_members VALUES (?,?,'member',?)", req.user.id, Number(lastInsertRowid), Date.now());
      return Number(lastInsertRowid);
    });
    res.json({ id });
  });
  r.post('/:id/join', (req, res) => {
    const f = familyOr404(req.params.id), s = seatIn(req.user.id);
    if (s) throw new AppError(s.status === 'pending' ? 'You already asked a family. Cancel that request first' : 'Leave your current family first');
    if (isBlocked(req.user.id, f.owner_id)) throw new AppError('You can’t join this family', 403);
    run("INSERT INTO family_members VALUES (?,?,'pending',?)", req.user.id, f.id, Date.now());
    notify(f.owner_id, `${req.user.name} wants to join ${f.name}`, `/family/${f.id}`);
    res.json({ ok: true });
  });
  r.post('/leave', (req, res) => { leaveFamily(req.user.id); res.json({ ok: true }); });
  const owned = (req) => { const f = familyOr404(req.params.id); if (f.owner_id !== req.user.id) throw new AppError('Only the family leader can do this', 403); return f; };
  r.post('/:id/notice', (req, res) => { run('UPDATE families SET notice = ? WHERE id = ?', check({ notice: z.string().trim().max(200) }, req.body).notice, owned(req).id); res.json({ ok: true }); });
  r.post('/:id/member', (req, res) => {
    const f = owned(req), b = check({ userId: z.number().int(), accept: z.boolean() }, req.body), s = seatIn(b.userId);
    if (!s || s.family_id !== f.id || b.userId === f.owner_id) throw new AppError('This person is not in your family');
    if (!b.accept) run('DELETE FROM family_members WHERE user_id = ?', b.userId);
    else if (s.status === 'pending') {
      const most = familyRoom(familyLevel(everGiven(f.id)));
      if (one("SELECT COUNT(*) AS n FROM family_members WHERE family_id = ? AND status = 'member'", f.id).n >= most) throw new AppError(`A family at this level can have ${most} members`);
      run("UPDATE family_members SET status = 'member', joined_at = ? WHERE user_id = ?", Date.now(), b.userId);
      notify(b.userId, `Welcome to ${f.name} ${f.emoji}`, `/family/${f.id}`);
    }
    res.json({ ok: true });
  });
  return r;
}

// ---- Couples ----
const LOVE = '(SELECT COALESCE(SUM(g.cost), 0) FROM gifts g WHERE g.created_at >= c.created_at AND ((g.from_id = c.a AND g.to_id = c.b) OR (g.from_id = c.b AND g.to_id = c.a)))';
const couple = (c) => ({ id: c.id, a: publicUser(getUser(c.a)), b: publicUser(getUser(c.b)), points: c.points, days: 1 + Math.floor((Date.now() - c.created_at) / 864e5) });
export const topCouples = (limit) => all(`SELECT c.*, ${LOVE} AS points FROM couples c WHERE c.status = 'active' ORDER BY points DESC, c.created_at LIMIT ?`, limit).map(couple);
export const coupleOf = (id) => { const c = one(`SELECT c.*, ${LOVE} AS points FROM couples c WHERE c.status = 'active' AND (c.a = ? OR c.b = ?)`, id, id); return c ? couple(c) : null; };
export const endCouples = (id) => run('DELETE FROM couples WHERE a = ? OR b = ?', id, id);
const accept = (c) => tx(() => {
  if (coupleOf(c.a) || coupleOf(c.b)) throw new AppError('One of you already has a CP');
  run('DELETE FROM couples WHERE id != ? AND (a IN (?,?) OR b IN (?,?))', c.id, c.a, c.b, c.a, c.b);
  run("UPDATE couples SET status = 'active', created_at = ? WHERE id = ?", Date.now(), c.id);
});

export function cpRoutes({ notify }) {
  const r = Router();
  r.get('/home', (req, res) => {
    const id = req.user.id, ask = (mine) => all(`SELECT * FROM couples WHERE status = 'pending' AND ${mine ? 'a' : 'b'} = ? ORDER BY id DESC LIMIT 30`, id).map((c) => ({ id: c.id, user: publicUser(getUser(mine ? c.b : c.a)) }));
    res.json({ mine: coupleOf(id), received: ask(false), sent: ask(true), top: topCouples(30) });
  });
  r.post('/ask', (req, res) => {
    const id = req.user.id, u = getUser(check({ userId: z.number().int() }, req.body).userId);
    if (!u || u.deleted) throw new AppError('User not found', 404);
    if (u.id === id) throw new AppError('That’s you');
    if (isBlocked(id, u.id)) throw new AppError('You can’t ask this person', 403);
    if (coupleOf(id)) throw new AppError('You already have a CP');
    if (coupleOf(u.id)) throw new AppError(`${u.name} already has a CP`);
    const back = one("SELECT * FROM couples WHERE a = ? AND b = ? AND status = 'pending'", u.id, id);
    if (back) { accept(back); notify(u.id, `${req.user.name} is now your CP`, '/cp'); return res.json({ active: true }); }
    if (one('SELECT 1 FROM couples WHERE a = ? AND b = ?', id, u.id)) throw new AppError('You already asked. Wait for the answer');
    run("INSERT INTO couples (a, b, status, created_at) VALUES (?,?,'pending',?)", id, u.id, Date.now());
    notify(u.id, `${req.user.name} asked you to be their CP`, '/cp');
    res.json({ active: false });
  });
  r.post('/answer', (req, res) => {
    const b = check({ id: z.number().int(), yes: z.boolean() }, req.body), c = one("SELECT * FROM couples WHERE id = ? AND status = 'pending'", b.id), me = req.user.id;
    if (!c || (c.b !== me && (b.yes || c.a !== me))) throw new AppError('This request is gone', 404);
    if (b.yes) { accept(c); notify(c.a, `${req.user.name} said yes. You’re CP now`, '/cp'); } else run('DELETE FROM couples WHERE id = ?', c.id);
    res.json({ ok: true });
  });
  r.post('/end', (req, res) => {
    const c = coupleOf(req.user.id);
    if (c) { run('DELETE FROM couples WHERE id = ?', c.id); notify(c.a.id === req.user.id ? c.b.id : c.a.id, `${req.user.name} ended your CP`, '/cp'); }
    res.json({ ok: true });
  });
  return r;
}
