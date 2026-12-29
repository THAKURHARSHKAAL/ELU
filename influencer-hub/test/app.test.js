process.env.DEMO_MODE = '';
process.env.APP_SECRET = 'x'.repeat(32);
process.env.ADMIN_HANDLES = 'boss';
for (const k of ['INSTAGRAM_APP_', 'FACEBOOK_APP_']) { process.env[`${k}ID`] = 'id'; process.env[`${k}SECRET`] = 'shh'; }
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
const { openDb } = await import('../server/db.js');
const { createApp } = await import('../server/app.js');
const { searchCities, nearestCity } = await import('../server/cities.js');

const db = openDb(':memory:');
const app = createApp(db);
let server, base;
before(async () => { server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.closeAllConnections(); server.close(); });

const realFetch = globalThis.fetch;
async function call(path, { method = 'GET', body, sid, headers } = {}) {
  const res = await realFetch(base + path, { method, redirect: 'manual', headers: { ...(sid && { cookie: `sid=${sid}` }), ...(method !== 'GET' && { 'content-type': 'application/json' }), ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
  const txt = await res.text();
  let json; try { json = JSON.parse(txt); } catch { /* page */ }
  return { status: res.status, json, location: res.headers.get('location'), sid: /sid=([\w-]+)/.exec(res.headers.get('set-cookie') || '')?.[1] };
}
const city = (n) => searchCities(n)[0].id;
async function join(handle, cityName, stats = {}) {
  const r = await call('/api/signup', { method: 'POST', body: { handle, name: handle, email: `${handle}@x.test`, password: 'password1', cityId: city(cityName) } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const { id } = db.get('SELECT id FROM users WHERE handle = ?', handle);
  for (const [p, [f, x]] of Object.entries(stats)) db.run('INSERT INTO accounts (user_id,platform,external_id,username,followers,reactions,fetched_at) VALUES (?,?,?,?,?,?,?)', id, p, `ext-${handle}`, handle, f, x, Date.now());
  return { sid: r.sid, id };
}
let boss, ana, ben;

test('ranks by area, platform and metric', async () => {
  boss = await join('boss', 'Jaipur', { instagram: [100, 9], facebook: [5000, 1] });
  ana = await join('ana', 'Ajmer', { instagram: [300, 1] });
  ben = await join('ben', 'Mumbai', { instagram: [900, 5] });
  await join('cat', 'London', { instagram: [5000, 2] });
  await join('nolink', 'Jaipur');
  const board = async (q) => (await call(`/api/leaderboard?${q}`, { sid: boss.sid })).json;
  const names = (b) => b.entries.map((e) => e.handle);
  assert.deepEqual(names(await board('scope=near&radius=25')), ['boss']);
  const mid = await board('scope=near&radius=500');
  assert.deepEqual(names(mid), ['ana', 'boss']);
  assert.deepEqual(mid.me.next, { handle: 'ana', gap: 200 });
  assert.equal(mid.places.length, 2);
  assert.deepEqual(names(await board('scope=country')), ['ben', 'ana', 'boss']);
  assert.deepEqual(names(await board('scope=world')), ['cat', 'ben', 'ana', 'boss']);
  assert.deepEqual(names(await board('scope=world&metric=reactions')), ['boss', 'ben', 'cat', 'ana']);
  assert.deepEqual(names(await board('scope=world&platform=facebook')), ['boss']);
  assert.equal((await board('scope=world&platform=all')).entries[0].value, 5100);
  db.run('UPDATE accounts SET fetched_at = 0 WHERE user_id = ?', ben.id);
  assert.deepEqual(names(await board('scope=country')), ['ana', 'boss'], 'stale stats drop out');
  assert.equal((await call('/api/leaderboard?scope=near')).status, 400);
});

test('GPS resolves to a city and is not stored', () => {
  assert.equal(nearestCity(26.91, 75.79).name, 'Jaipur');
  assert.equal((searchCities('sao paulo')[0]).country, 'BR');
});

test('login, sessions and account deletion', async () => {
  const dup = await call('/api/signup', { method: 'POST', body: { handle: 'ANA', name: 'x', email: 'n@x.test', password: 'password1', cityId: city('Ajmer') } });
  assert.equal(dup.status, 409);
  assert.equal((await call('/api/login', { method: 'POST', body: { email: 'ana@x.test', password: 'nope' } })).status, 401);
  const { sid } = await call('/api/login', { method: 'POST', body: { email: 'ANA@x.test', password: 'password1' } });
  assert.equal((await call('/api/config', { sid })).json.me.handle, 'ana');
  await call('/api/logout', { method: 'POST', sid });
  assert.equal((await call('/api/config', { sid })).json.me, null);
  const form = await call('/api/logout', { method: 'POST', sid: ana.sid, headers: { 'content-type': 'text/plain' } });
  assert.equal(form.status, 415, 'cross-site style request refused');
  const tmp = await join('tmp', 'Jaipur', { instagram: [1, 1] });
  assert.equal((await call('/api/me', { method: 'DELETE', sid: tmp.sid, body: { password: 'bad' } })).status, 403);
  assert.equal((await call('/api/me', { method: 'DELETE', sid: tmp.sid, body: { password: 'password1' } })).status, 200);
  assert.equal((await call('/api/users/tmp')).status, 404);
  assert.equal(db.get('SELECT COUNT(*) n FROM accounts WHERE user_id = ?', tmp.id).n, 0);
  assert.ok(!JSON.stringify((await call('/api/users/ana')).json).includes('@x.test'), 'email stays private');
});

test('posts, votes, threads, trends, moderation', async () => {
  const mk = (sid, title, extra) => call('/api/posts', { method: 'POST', sid, body: { topic: 'trends', title, ...extra } });
  assert.equal((await mk(undefined, 'Hello there')).status, 401);
  assert.equal((await mk(ana.sid, 'Bad link', { link: 'javascript:alert(1)' })).status, 400);
  const p = (await mk(ana.sid, 'Reels are back #Reels', { body: '#हिंदी too' })).json;
  const q = (await mk(ben.sid, 'Second one')).json;
  for (const value of [1, 1]) assert.equal((await call(`/api/posts/${p.id}/vote`, { method: 'POST', sid: ben.sid, body: { value } })).json.score, 1);
  assert.equal((await call('/api/posts?sort=hot')).json.posts[0].id, p.id);
  assert.equal((await call('/api/posts?sort=top', { sid: ben.sid })).json.posts[0].myVote, 1);
  assert.equal((await call('/api/posts?tag=reels')).json.posts.length, 1);
  assert.deepEqual((await call('/api/posts?nearby=1', { sid: boss.sid })).json.posts.map((x) => x.handle), []);
  assert.deepEqual((await call('/api/trends')).json.map((t) => t.tag).sort(), ['reels', 'हिंदी']);
  const c = (await call(`/api/posts/${p.id}/comments`, { method: 'POST', sid: ben.sid, body: { body: 'yes' } })).json;
  assert.equal((await call(`/api/posts/${p.id}/comments`, { method: 'POST', sid: ana.sid, body: { body: 'reply', parentId: c.id } })).status, 201);
  assert.equal((await call(`/api/posts/${q.id}/comments`, { method: 'POST', sid: ana.sid, body: { body: 'x', parentId: c.id } })).status, 400, 'parent from another post');
  assert.equal((await call(`/api/content/post/${p.id}`, { method: 'DELETE', sid: ben.sid })).status, 403);
  await call('/api/reports', { method: 'POST', sid: ana.sid, body: { kind: 'comment', id: c.id, reason: 'spam' } });
  assert.equal((await call('/api/reports', { sid: ana.sid })).status, 403);
  assert.equal((await call('/api/reports', { sid: boss.sid })).json.length, 1);
  await call(`/api/content/comment/${c.id}`, { method: 'DELETE', sid: boss.sid });
  assert.equal((await call('/api/reports', { sid: boss.sid })).json.length, 0);
  const thread = (await call(`/api/posts/${p.id}`)).json;
  assert.equal(thread.comments.length, 2);
  assert.ok(thread.comments.find((x) => x.id === c.id).deleted);
  assert.equal(thread.post.comments, 1);
});

test('chat is live and limited to your own rooms', async () => {
  const ctl = new AbortController();
  const res = await realFetch(`${base}/api/rooms/world/stream`, { headers: { cookie: `sid=${ana.sid}` }, signal: ctl.signal });
  await call('/api/rooms/world/messages', { method: 'POST', sid: ben.sid, body: { body: 'hello world' } });
  let got = '';
  for await (const chunk of res.body) { got += Buffer.from(chunk); if (got.includes('hello world')) break; }
  ctl.abort();
  assert.match(got, /event: message/);
  assert.equal((await call(`/api/rooms/city:${city('Mumbai')}/messages`, { sid: ana.sid })).status, 403);
});

test('connects each platform through OAuth (platform answers are faked)', async (t) => {
  const seen = [];
  globalThis.fetch = async (u) => {
    const url = new URL(u); seen.push(url.hostname + url.pathname);
    const p = url.pathname;
    const body = {
      'api.instagram.com/oauth/access_token': { data: [{ access_token: 's' }] },
      'graph.instagram.com/access_token': { access_token: 'IGLONG' },
      'graph.instagram.com/me': { user_id: '77', username: 'ana.ig', followers_count: 1234 },
      'graph.instagram.com/me/media': { data: [{ like_count: 10, comments_count: 2 }, { comments_count: 3 }] },
      'graph.facebook.com/v23.0/oauth/access_token': { access_token: 'fb' },
      'graph.facebook.com/v23.0/me/accounts': { data: [{ id: '1', followers_count: 5, access_token: 'a' }, { id: '2', followers_count: 50, access_token: 'b' }] },
      'graph.facebook.com/v23.0/2': { id: '2', name: 'Ana Page', followers_count: 50 },
      'graph.facebook.com/v23.0/2/posts': { data: [{ reactions: { summary: { total_count: 7 } }, comments: { summary: { total_count: 1 } } }] },
    }[url.hostname + p];
    return new Response(JSON.stringify(body || { error: { message: 'unexpected' } }), { status: body ? 200 : 400 });
  };
  t.after(() => { globalThis.fetch = realFetch; });
  const connect = async (who, platform) => {
    const go = await call(`/connect/${platform}`, { sid: who.sid });
    const state = new URL(go.location).searchParams.get('state');
    const cb = `/connect/${platform}/callback?code=c&state=${state}`;
    return { cb, r: await call(cb, { sid: who.sid }) };
  };
  db.run('DELETE FROM accounts WHERE user_id IN (?, ?)', ana.id, ben.id);
  const ig = await connect(ana, 'instagram');
  assert.match(decodeURIComponent(ig.r.location), /Connected/);
  assert.match(decodeURIComponent((await call(ig.cb, { sid: ana.sid })).location), /expired/, 'state works once');
  await connect(ana, 'facebook');
  const stats = Object.fromEntries((await call('/api/users/ana')).json.accounts.map((a) => [a.platform, [a.followers, a.reactions]]));
  assert.deepEqual(stats, { instagram: [1234, 15], facebook: [50, 8] });
  assert.ok(!db.get("SELECT tokens FROM accounts WHERE platform='instagram' AND user_id = ?", ana.id).tokens.includes('IGLONG'), 'tokens are encrypted');
  assert.match(decodeURIComponent((await connect(ben, 'instagram')).r.location), /already connected/, 'one owner per social account');
  assert.equal((await call('/api/accounts/demo', { method: 'POST', sid: ana.sid, body: { platform: 'instagram', username: 'x', followers: 9e8, reactions: 1 } })).status, 404, 'no typed-in numbers on the live site');

  // Android app: the browser has no session, and only the person who started can finish.
  const viaApp = async (who) => {
    const { url } = (await call('/api/connect/instagram/app', { method: 'POST', sid: who.sid })).json;
    const page = await realFetch(`${base}/connect/instagram/callback?code=c&state=${new URL(url).searchParams.get('state')}`).then((r) => r.text());
    return /linked\?code=([\w-]+)/.exec(page)[1];
  };
  const finish = (who, code) => call('/api/connect/finish', { method: 'POST', sid: who.sid, body: { code } });
  await call('/api/accounts/instagram', { method: 'DELETE', sid: ana.sid });
  const claim = await viaApp(ana);
  assert.equal((await finish(ben, claim)).status, 400, 'someone else cannot claim it');
  assert.equal((await finish(ana, claim)).status, 200);
  assert.equal((await finish(ana, claim)).status, 400, 'claims work once');
  assert.equal((await finish(ben, await viaApp(ben))).status, 409, 'already connected elsewhere');

  globalThis.fetch = async () => new Response('{"error":{"message":"revoked"}}', { status: 400 });
  await call('/api/accounts/instagram/refresh', { method: 'POST', sid: ana.sid });
  const a = (await call('/api/accounts', { sid: ana.sid })).json.find((x) => x.platform === 'instagram');
  assert.equal(a.followers, 1234); assert.match(a.error, /Reconnect/);
});
