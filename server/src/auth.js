import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { randomInt } from 'node:crypto';
import { config, economy } from './config.js';
import { freeHashId, one, run, tx, AppError } from './db.js';
import { cleanId } from './ids.js';
import { move } from './wallet.js';
import { realId, vipLevel, worn } from './items.js';
import { levelOf, svipOf } from './ranks.js';

const secret = new TextEncoder().encode(config.sessionSecret);
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

export const getUser = (id) => one('SELECT * FROM users WHERE id = ?', id);
/** Finds someone by the ID people share. The 7-digit numbers from before hash IDs still work. */
export const userByEluId = (text) => { const id = realId(cleanId(text)); return id ? one('SELECT * FROM users WHERE (hash_id = ? OR elu_id = ?) AND deleted = 0', id, id) : undefined; };

const NOT_ADMIN = 'This account isn’t an ELU admin. Use the team’s email, and make sure it is verified';
/** Google, Facebook and phone logins all arrive as a Firebase ID token. adminOnly is the app's separate admin login: it never makes an ordinary account. */
export async function loginWithFirebase(idToken, adminOnly) {
  if (!config.firebase.projectId) throw new AppError('Login is not configured on this server', 503);
  let claims;
  try {
    ({ payload: claims } = await jwtVerify(idToken, googleKeys, {
      algorithms: ['RS256'], audience: config.firebase.projectId, issuer: `https://securetoken.google.com/${config.firebase.projectId}`,
    }));
  } catch { throw new AppError('Login expired. Please try again', 401); }
  const isAdmin = !!claims.email_verified && config.adminEmails.includes(String(claims.email).toLowerCase());
  if (adminOnly && !isAdmin) throw new AppError(NOT_ADMIN, 403);
  return startSession(`fb:${claims.sub}`, claims.name || '', isAdmin);
}

export function loginDev(name, adminOnly) {
  if (!config.devMode) throw new AppError('Not available', 404);
  if (adminOnly && name.toLowerCase() !== 'admin') throw new AppError(NOT_ADMIN, 403);
  return startSession(`dev:${name.toLowerCase()}`, name, name.toLowerCase() === 'admin');
}

async function startSession(uid, name, isAdmin) {
  const user = tx(() => {
    let u = one('SELECT * FROM users WHERE auth_uid = ?', uid);
    if (!u) {
      let eluId;
      do eluId = String(randomInt(1e6, 1e7)); while (one('SELECT 1 FROM users WHERE elu_id = ?', eluId));
      const { lastInsertRowid } = run('INSERT INTO users (auth_uid, elu_id, hash_id, name, created_at) VALUES (?,?,?,?,?)', uid, eluId, freeHashId(), name.slice(0, 24), Date.now());
      move(Number(lastInsertRowid), 'coins', economy.welcomeCoins, 'welcome', 'Welcome gift');
      u = getUser(lastInsertRowid);
    }
    if (isAdmin && u.role !== 'admin') run("UPDATE users SET role = 'admin' WHERE id = ?", u.id);
    return getUser(u.id);
  });
  if (user.banned) throw new AppError('This account is suspended', 403);
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(String(user.id))
    .setIssuedAt().setExpirationTime('30d').sign(secret);
  return { token };
}

export async function userFromToken(token) {
  let id;
  try { id = Number((await jwtVerify(token || '', secret, { algorithms: ['HS256'] })).payload.sub); } catch { throw new AppError('Please log in', 401); }
  const u = getUser(id);
  if (!u || u.deleted) throw new AppError('Please log in', 401);
  if (u.banned) throw new AppError('This account is suspended', 403);
  return u;
}

const familyOf = (id) => one("SELECT f.id, f.name, f.emoji FROM family_members m JOIN families f ON f.id = m.family_id WHERE m.user_id = ? AND m.status = 'member'", id) || null;
export const publicUser = (u) => { const on = worn(u); return {
  id: u.id, eluId: `#${on.nice ? on.nice.slice(3) : u.hash_id}`, name: u.name || 'New user', avatar: u.avatar, bio: u.bio, country: u.country,
  ...on, badges: JSON.parse(u.badges), svip: u.hide_svip ? 0 : svipOf(u.recharged), vip: vipLevel(u), verified: u.verified_until > Date.now(), handle: u.handle, profession: u.profession, gender: u.gender, family: familyOf(u.id), level: levelOf(u.gift_sent), charm: levelOf(u.gift_got), role: u.role,
}; };
