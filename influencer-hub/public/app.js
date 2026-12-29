import { html, api, short, full, ago, toast, avatar, icon, PLATFORM, rich, plural } from './ui.js';

const main = document.getElementById('main');
let cfg, me, stream, turn = 0;
const paint = (el, h) => { el.innerHTML = h; };
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();
const RANK_DEFAULTS = { scope: 'near', platform: 'instagram', metric: 'followers', radius: '100' };

// ---------- Shell ----------
const TABS = [['/', 'ranks', 'Ranks'], ['/feed', 'feed', 'Feed'], ['/chat', 'chat', 'Chat']];
function shell(path) {
  const you = me ? `/u/${me.handle}` : '/login';
  const links = [...TABS, [you, 'you', me ? 'You' : 'Log in']].map(([href, ic, label]) => {
    const on = path === href || (href === '/feed' && path.startsWith('/post/')) || (ic === 'you' && ['/settings', '/join'].includes(path));
    return html`<a href="${href}" ${on ? html`aria-current="page"` : ''}>${icon(ic)}<span>${label}</span></a>`;
  });
  paint(document.getElementById('tabs'), html`${links}`);
  paint(document.getElementById('top'), html`<a class="brand" href="/">Influencer Hub</a>
    ${cfg.demo && html`<span class="demo">Demo data</span>`}
    ${me ? html`<a class="btn small" href="/feed?new=1">Post</a>` : html`<a class="btn small" href="/join">Join</a>`}`);
}

// ---------- Leaderboard ----------
const seg = (name, options, value, label) => html`<div class="seg" role="group" aria-label="${label}">${options.map(([v, l]) =>
  html`<button data-set="${name}" data-value="${v}" aria-pressed="${String(v) === String(value)}">${l}</button>`)}</div>`;

/** Rings are evenly spaced; distance is scaled inside each ring so close cities stay apart. */
function radar(data, radius) {
  const R = [0, ...cfg.radii], step = 46;
  const place = (km) => {
    const i = Math.max(1, R.findIndex((r) => km <= r));
    return (i - 1 + (km - R[i - 1]) / (R[i] - R[i - 1])) * step;
  };
  const labels = [], names = [];
  const dots = data.places.map((p) => {
    const home = p.km < 1, d = home ? 0 : Math.max(16, place(p.km)), a = (p.bearing - 90) * Math.PI / 180;
    const x = 160 + d * Math.cos(a), y = 160 + d * Math.sin(a), out = p.km > radius;
    const box = [x, y + (home ? 21 : 15)];
    const free = labels.length < 9 && labels.every(([lx, ly]) => Math.abs(lx - box[0]) > 52 || Math.abs(ly - box[1]) > 11);
    if (free) {
      labels.push(box);
      names.push(html`<text class="${out ? 'far' : ''}" x="${box[0].toFixed(1)}" y="${box[1].toFixed(1)}">${p.city}</text>`);
    }
    return html`<g class="dot ${home ? 'home' : ''} ${out ? 'out' : ''}"><title>${p.city}: ${plural(p.count, 'creator')}, led by @${p.top}</title>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${home ? 9 : 5 + Math.min(4, p.count)}"/></g>`;
  });
  return html`<figure class="radar"><svg viewBox="8 16 304 290" role="img" aria-label="Map of ranked creators around ${data.center.name}, out to ${R.at(-1)} km">
    ${[...cfg.radii].reverse().map((r) => {
      const i = R.indexOf(r) * step;
      return html`<circle class="ring ${r <= radius ? 'in' : ''}" cx="160" cy="160" r="${i}"/><text class="km" x="160" y="${160 - i + 11}">${r} km</text>`;
    })}${dots}${names}</svg></figure>
    ${seg('radius', cfg.radii.map((r) => [r, `${r} km`]), radius, 'Distance')}`;
}

const row = (e, unit) => html`<li class="${e.handle === me?.handle ? 'mine' : ''} ${e.rank <= 3 ? 'podium' : ''}"><a href="/u/${e.handle}">
  <span class="rank">${e.rank}</span>${avatar(e.handle, e.name)}
  <span class="who"><b>${e.name}</b><small>${[e.niche, e.km === undefined ? `${e.city}, ${e.country}` : e.km < 1 ? e.city : `${e.city}, ${e.km} km`].filter(Boolean).join(' · ')}</small></span>
  <span class="value" title="${full(e.value)} ${unit}">${short(e.value)}</span></a></li>`;

async function ranksView(q) {
  const saved = JSON.parse(localStorage.getItem('place') || 'null');
  const s = { ...RANK_DEFAULTS, ...q };
  const cityId = q.cityId || (me ? me.cityId : saved?.id);
  const unit = s.metric === 'reactions' ? 'reactions' : 'followers';
  const controls = html`${seg('scope', [['near', 'Near me'], ['country', 'Country'], ['world', 'World']], s.scope, 'Area')}
    <div class="filters">
      <label><span class="sr">Platform</span><select data-set="platform">${[...Object.entries(PLATFORM), ['all', 'Both together']].map(([v, l]) => html`<option value="${v}" ${v === s.platform ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label><span class="sr">Ranked by</span><select data-set="metric">${[['followers', 'Followers'], ['reactions', 'Reactions']].map(([v, l]) => html`<option value="${v}" ${v === s.metric ? 'selected' : ''}>${l}</option>`)}</select></label>
    </div>`;
  if (s.scope !== 'world' && !cityId) {
    return html`<section class="board"><h1>Who leads near you?</h1>${controls}<form class="card" data-form="place">
      <p>Pick your city to see its leaderboard.</p>${cityField()}<button class="btn">Show leaderboard</button></form></section>`;
  }
  const query = { ...s, cityId };
  const data = await api(`/leaderboard?${qs(query)}`);
  const title = s.scope === 'near' ? `Around ${data.center.name}` : s.scope === 'country' ? data.center.countryName : 'The world';
  const mine = data.me && html`<div class="standing"><span class="big">#${data.me.rank}</span><p><b>Your rank of ${full(data.me.total)}</b><br>
    ${data.me.next ? html`${full(data.me.next.gap)} more ${unit} to pass <a href="/u/${data.me.next.handle}">@${data.me.next.handle}</a>` : 'Nobody is ahead of you here.'}</p></div>`;
  const nudge = !data.me && html`<div class="standing"><p>${me ? html`<b>You are not ranked here yet.</b> <a href="/settings">Connect ${PLATFORM[s.platform] || 'an account'}</a> to get your place.`
    : html`<b>Where would you land?</b> <a href="/join">Make a profile</a> and connect your accounts to find out.`}</p></div>`;
  return html`<div class="ranks ${s.scope}">
    <section class="board"><h1>${title}</h1>${controls}${s.scope === 'near' && html`<div class="map">${radar(data, Number(s.radius))}</div>`}
      ${!me && s.scope !== 'world' && html`<button class="link" data-act="forget-place">Change city</button>`}</section>
    <section class="list" aria-label="Ranking">${mine || nudge}
      ${data.entries.length ? html`<ol class="table" data-query="${qs(query)}" data-unit="${unit}">${data.entries.map((e) => row(e, unit))}</ol>` : html`<p class="empty">No one is ranked here yet. ${s.scope === 'near' ? 'Try a wider ring.' : 'Be the first.'}</p>`}
      ${data.more && html`<button class="btn quiet" data-act="more-ranks">Show more</button>`}
      ${s.metric === 'reactions' && html`<p class="note">Reactions are likes and comments on each creator's latest 25 posts.</p>`}
    </section></div>`;
}

// ---------- Feed ----------
const votes = (kind, x) => html`<span class="votes" data-kind="${kind}" data-id="${x.id}" data-mine="${x.myVote}">
  <button data-act="vote" data-v="1" aria-label="Upvote" aria-pressed="${x.myVote === 1}">${icon('up')}</button><b>${short(x.score)}</b>
  <button data-act="vote" data-v="-1" aria-label="Downvote" aria-pressed="${x.myVote === -1}">${icon('down')}</button></span>`;
const manage = (kind, x) => me && html`${(x.handle === me.handle || me.admin) && html`<button class="link" data-act="delete" data-kind="${kind}" data-id="${x.id}">Delete</button>`}
  ${x.handle !== me.handle && html`<button class="link" data-act="report" data-kind="${kind}" data-id="${x.id}">Report</button>`}`;
const byline = (x) => html`<a class="by" href="/u/${x.handle}">${avatar(x.handle, x.name)}<b>@${x.handle}</b></a>`;
const host = (l) => { try { return new URL(l).hostname.replace(/^www\./, ''); } catch { return l; } };
const post = (p, open) => html`<article class="post">
  <header>${byline(p)}<small>${[p.city, ago(p.createdAt)].filter(Boolean).join(' · ')}</small><a class="topic" href="/feed?topic=${p.topic}">${cfg.topics[p.topic]}</a></header>
  ${open ? html`<h1>${p.title}</h1>` : html`<h2><a href="/post/${p.id}">${p.title}</a></h2>`}
  ${p.body && html`<p class="body ${open ? '' : 'clip'}">${rich(p.body)}</p>`}
  ${p.link && html`<a class="outlink" href="${p.link}" target="_blank" rel="noopener nofollow ugc">${host(p.link)}</a>`}
  <footer>${votes('post', p)}<a href="/post/${p.id}">${plural(p.comments, 'comment')}</a>${manage('post', p)}</footer></article>`;

const composer = (topic) => html`<form class="card composer" data-form="post"><h2>New post</h2>
  <label>Title<input name="title" required minlength="3" maxlength="140" placeholder="What are you seeing?"></label>
  <label>Text (optional)<textarea name="body" rows="4" maxlength="5000" placeholder="Add #tags to join a trend"></textarea></label>
  <label>Link (optional)<input name="link" type="url" maxlength="500" placeholder="https://"></label>
  <label>Topic<select name="topic">${Object.entries(cfg.topics).map(([k, v]) => html`<option value="${k}" ${k === topic ? 'selected' : ''}>${v}</option>`)}</select></label>
  <p class="error" role="alert"></p><div class="actions"><button class="btn">Post</button><a class="btn quiet" href="/feed">Cancel</a></div></form>`;

async function feedView(q) {
  if (q.new && !me) { go('/login'); return null; }
  const sort = q.sort || 'hot';
  const query = { sort, topic: q.topic, tag: q.tag, nearby: q.nearby };
  const [data, trends] = await Promise.all([api(`/posts?${qs(query)}`), api('/trends')]);
  const topics = [['', 'Everything'], ...Object.entries(cfg.topics)];
  return html`<div class="feed"><aside>
      <nav class="topics" aria-label="Topics">${topics.map(([k, l]) => html`<a href="/feed?${qs({ sort: q.sort, topic: k, nearby: q.nearby })}" ${(q.topic || '') === k && !q.tag ? html`aria-current="page"` : ''}>${l}</a>`)}</nav>
      ${trends.length > 0 && html`<section class="trends"><h2>Trending this week</h2><ol>${trends.map((t) => html`<li><a href="/feed?tag=${encodeURIComponent(t.tag)}">#${t.tag}</a><small>${plural(t.people, 'creator')}</small></li>`)}</ol></section>`}
    </aside><section>
      ${q.new ? composer(q.topic) : ''}
      <h1>${q.tag ? `#${q.tag}` : q.topic ? cfg.topics[q.topic] || 'Feed' : 'Feed'}</h1>
      <div class="bar">${seg('sort', [['hot', 'Hot'], ['new', 'New'], ['top', 'Top']], sort, 'Sort')}
      ${me && html`<button class="chip" data-set="nearby" data-value="${q.nearby ? '' : '1'}" aria-pressed="${Boolean(q.nearby)}">Near me</button>`}</div>
      <div id="posts" data-query="${qs(query)}">${data.posts.map((p) => post(p))}</div>
      ${!data.posts.length && html`<p class="empty">Nothing here yet. <a href="/feed?new=1">Start the conversation</a></p>`}
      ${data.more && html`<button class="btn quiet" data-act="more-posts">Show more</button>`}
    </section></div>`;
}

const replyBox = (postId, parentId) => html`<form class="reply" data-form="comment" data-post="${postId}" data-parent="${parentId || ''}">
  <label class="sr" for="c${parentId || 0}">Your comment</label><textarea id="c${parentId || 0}" name="body" rows="2" required maxlength="2000" placeholder="${parentId ? 'Write a reply' : 'Add a comment'}"></textarea>
  <button class="btn small">${parentId ? 'Reply' : 'Comment'}</button><p class="error" role="alert"></p></form>`;
async function postView(id) {
  const { post: p, comments } = await api(`/posts/${id}`);
  const kids = new Map();
  for (const c of comments) kids.set(c.parentId ?? 0, [...(kids.get(c.parentId ?? 0) || []), c]);
  const tree = (parent, depth) => (kids.get(parent) || []).map((c) => {
    const replies = tree(c.id, depth + 1);
    if (c.deleted && !replies.length) return '';
    return html`<li id="comment-${c.id}">${c.deleted ? html`<p class="gone">Deleted comment</p>` : html`<div class="comment"><header>${byline(c)}<small>${ago(c.createdAt)}</small></header>
      <p class="body">${rich(c.body)}</p><footer>${votes('comment', c)}${me && html`<button class="link" data-act="reply" data-post="${p.id}" data-id="${c.id}">Reply</button>`}${manage('comment', c)}</footer></div>`}
      ${replies.length > 0 && html`<ul class="${depth > 4 ? 'flat' : ''}">${replies}</ul>`}</li>`;
  });
  return html`<div class="narrow"><a class="back" href="/feed">Back to feed</a>${post(p, true)}
    <section class="comments"><h2>${plural(p.comments, 'comment')}</h2>
    ${me ? replyBox(p.id) : html`<p class="empty"><a href="/login">Log in</a> to join in.</p>`}<ul>${tree(0, 0)}</ul></section></div>`;
}

// ---------- Chat ----------
const msg = (m) => html`<li id="m${m.id}" class="${m.handle === me.handle ? 'mine' : ''}">${avatar(m.handle, m.name)}<div><header><a href="/u/${m.handle}"><b>@${m.handle}</b></a><small>${ago(m.createdAt)}</small>${manage('message', m)}</header><p>${m.body}</p></div></li>`;
async function chatView(q) {
  if (!me) return html`<div class="narrow"><h1>Live chat</h1><p class="empty">There is a room for your city, your country and the whole world. <a href="/login">Log in</a> or <a href="/join">join</a> to talk.</p></div>`;
  const rooms = await api('/rooms');
  const id = rooms.some((r) => r.id === q.room) ? q.room : rooms.at(-1).id;
  const load = () => api(`/rooms/${id}/messages`);
  const list = await load();
  const body = (l) => (l.length ? l.map(msg) : html`<li class="empty">Quiet in here. Say hello.</li>`);
  return {
    view: html`<div class="narrow chat"><h1>${rooms.find((r) => r.id === id).name} chat</h1>${seg('room', rooms.map((r) => [r.id, r.name]), id, 'Room')}
      <ul class="log" id="log" tabindex="0" aria-label="Messages">${body(list)}</ul>
      <form class="say" data-form="chat" data-room="${id}"><label class="sr" for="say">Message</label><input id="say" name="body" required maxlength="500" autocomplete="off" placeholder="Message"><button class="btn">Send</button></form></div>`,
    after() {
      const log = document.getElementById('log');
      log.scrollTop = log.scrollHeight;
      let opened = false;
      stream = new EventSource(`/api/rooms/${id}/stream`);
      // After a dropped connection, reload so nothing said meanwhile is missed.
      stream.onopen = async () => { if (opened) { paint(log, html`${body(await load())}`); log.scrollTop = log.scrollHeight; } opened = true; };
      stream.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (document.getElementById(`m${m.id}`)) return;
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
        log.querySelector('.empty')?.remove();
        log.insertAdjacentHTML('beforeend', msg(m));
        if (atEnd || m.handle === me.handle) log.scrollTop = log.scrollHeight;
      });
      stream.addEventListener('remove', (e) => document.getElementById(`m${JSON.parse(e.data).id}`)?.remove());
    },
  };
}

// ---------- Profile, settings, login ----------
async function profileView(handle) {
  const { user: u, accounts, ranks, posts } = await api(`/users/${encodeURIComponent(handle)}`);
  const own = me?.handle === u.handle;
  const place = (r, label) => html`<td><b>${r ? `#${full(r.rank)}` : '–'}</b><small>${label}</small></td>`;
  return html`<div class="narrow profile"><header class="id">${avatar(u.handle, u.name)}<div><h1>${u.name}</h1>
      <p>@${u.handle} · ${[u.niche, u.city && `${u.city}, ${u.countryName}`].filter(Boolean).join(' · ')}</p></div></header>
    ${u.bio && html`<p class="body">${u.bio}</p>`}
    ${own && html`<p class="actions"><a class="btn" href="/settings">Edit profile and accounts</a></p>`}
    <section><h2>Rankings</h2>${accounts.length ? accounts.map((a) => {
      const r = ranks.find((x) => x.platform === a.platform);
      return html`<div class="card account"><header><b>${PLATFORM[a.platform]}</b>${a.url ? html`<a href="${a.url}" target="_blank" rel="noopener nofollow">${a.username}</a>` : html`<span>${a.username}</span>`}</header>
        <p>${full(a.followers)} followers, ${full(a.reactions)} recent reactions</p>
        <table><tr>${place(r.near, `within 100 km`)}${place(r.country, u.countryName)}${place(r.world, 'World')}</tr></table></div>`;
    }) : html`<p class="empty">${own ? html`Connect an account to get ranked. <a href="/settings">Connect now</a>` : 'No accounts connected yet.'}</p>`}</section>
    <section><h2>Posts</h2>${posts.length ? posts.map((p) => post(p)) : html`<p class="empty">No posts yet.</p>`}</section></div>`;
}

const cityField = (c) => html`<div class="city"><label>City<input name="city" autocomplete="off" required placeholder="Start typing" value="${c ? `${c.city}, ${c.countryName}` : ''}" role="combobox" aria-expanded="false" aria-controls="cities" aria-autocomplete="list"></label>
  <input type="hidden" name="cityId" value="${c?.cityId || ''}"><ul id="cities" class="options" role="listbox" hidden></ul>
  <button type="button" class="link" data-act="locate">Use my location</button><small>We save only your city, never your exact position.</small></div>`;
const profileInputs = (u) => html`<label>Name<input name="name" required maxlength="50" autocomplete="name" value="${u?.name}"></label>
  <label>What you make<input name="niche" maxlength="30" placeholder="Food, travel, comedy" value="${u?.niche}"></label>${cityField(u)}`;

const joinView = () => html`<form class="card narrow" data-form="join"><h1>Make your profile</h1><p>Next you connect Instagram or Facebook and get your rank.</p>
  <label>Handle<input name="handle" required minlength="3" maxlength="20" pattern="@?[A-Za-z0-9_]+" title="Letters, numbers and underscores" autocapitalize="none" autocomplete="username"></label>${profileInputs()}
  <label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
  <p class="error" role="alert"></p><button class="btn">Create profile</button><p>Already joined? <a href="/login">Log in</a></p></form>`;
const loginView = () => html`<form class="card narrow" data-form="login"><h1>Log in</h1>
  <label>Email<input name="email" type="email" required autocomplete="email" value="${cfg.demo && 'demo@demo.example'}"></label>
  <label>Password<input name="password" type="password" required autocomplete="current-password" value="${cfg.demo && 'demo1234'}"></label>
  <p class="error" role="alert"></p><button class="btn">Log in</button><p>New here? <a href="/join">Make a profile</a></p></form>`;

const NEEDS = { instagram: 'Needs a Creator or Business account. Switching is free in the Instagram app.', facebook: 'Uses your Facebook Page. Facebook does not share counts for personal profiles.' };
async function settingsView(q) {
  if (!me) { go('/login'); return null; }
  if (q.linkCode) { // back in the Android app after signing in through the browser
    history.replaceState(null, '', '/settings');
    q = { notice: await api('/connect/finish', { method: 'POST', body: { code: q.linkCode } }).then(() => 'Connected. You are on the leaderboard.', (e) => e.message) };
  }
  const accounts = await api('/accounts');
  if (q.notice) { toast(q.notice); history.replaceState(null, '', '/settings'); }
  return html`<div class="narrow"><h1>Your accounts</h1>
    ${Object.entries(PLATFORM).map(([p, label]) => {
      const a = accounts.find((x) => x.platform === p);
      return html`<section class="card account"><header><b>${label}</b>${a && html`<span>${a.username}</span>`}</header>
        ${a ? html`<p>${full(a.followers)} followers, ${full(a.reactions)} recent reactions. Updated ${ago(a.fetchedAt)}.</p>${a.error && html`<p class="error">${a.error}</p>`}
          <p class="actions">${a.error ? html`<a class="btn small" data-native href="/connect/${p}">Reconnect</a>` : cfg.platforms[p] && html`<button class="btn small quiet" data-act="refresh" data-p="${p}">Update now</button>`}<button class="btn small quiet" data-act="disconnect" data-p="${p}">Disconnect</button></p>`
        : cfg.platforms[p] ? html`<p>${NEEDS[p]}</p><p class="actions"><a class="btn small" data-native href="/connect/${p}">Connect ${label}</a></p>`
        : cfg.demo ? html`<form data-form="demo-account" data-p="${p}"><p>Demo mode: type numbers to try the ranking. The live site reads them from ${label}.</p>
          <div class="cols"><label>Username<input name="username" required maxlength="50" value="${me.handle}"></label><label>Followers<input name="followers" type="number" min="0" max="1000000000" required></label><label>Reactions<input name="reactions" type="number" min="0" max="1000000000" required></label></div>
          <p class="error" role="alert"></p><button class="btn small">Add</button></form>`
        : html`<p>${label} is coming soon.</p>`}</section>`;
    })}
    <form class="card" data-form="profile"><h2>Profile</h2>${profileInputs(me)}<label>Bio<textarea name="bio" rows="3" maxlength="200">${me.bio}</textarea></label><p class="error" role="alert"></p><button class="btn">Save profile</button></form>
    <section class="card"><p class="actions">${me.admin && html`<a class="btn quiet" href="/reports">Reports</a>`}<button class="btn quiet" data-act="logout">Log out</button></p>
      <details><summary>Delete my account</summary><form data-form="delete-me"><p>This removes your profile, connected accounts, posts, comments and chat messages. It cannot be undone.</p><label>Password<input name="password" type="password" required autocomplete="current-password"></label><p class="error" role="alert"></p><button class="btn danger">Delete account</button></form></details></section></div>`;
}
async function reportsView() {
  const list = await api('/reports');
  return html`<div class="narrow"><h1>Reports</h1>${list.length ? list.map((r) => html`<div class="card"><p><b>${r.kind}</b> by @${r.author || 'unknown'}</p><p class="body">${r.text}</p><p>@${r.reporter} says: ${r.reason}</p>
    <p class="actions"><button class="btn small danger" data-act="delete" data-kind="${r.kind}" data-id="${r.targetId}">Delete it</button><button class="btn small quiet" data-act="resolve" data-id="${r.id}">Keep it</button></p></div>`) : html`<p class="empty">No open reports.</p>`}</div>`;
}

// ---------- Router ----------
async function render({ keep } = {}) {
  const mine = ++turn;
  const path = location.pathname, q = Object.fromEntries(new URLSearchParams(location.search));
  stream?.close(); stream = null;
  shell(path);
  main.setAttribute('aria-busy', 'true');
  let out, after;
  try {
    const m = /^\/(post|u)\/([^/]+)$/.exec(path);
    out = path === '/' ? await ranksView(q) : path === '/feed' ? await feedView(q) : path === '/chat' ? await chatView(q)
      : path === '/join' ? joinView() : path === '/login' ? loginView() : path === '/settings' ? await settingsView(q) : path === '/reports' ? await reportsView()
      : m?.[1] === 'post' ? await postView(m[2]) : m ? await profileView(decodeURIComponent(m[2]))
      : html`<div class="narrow"><h1>Page not found</h1><p><a href="/">Go to the leaderboard</a></p></div>`;
  } catch (e) {
    out = html`<div class="narrow"><h1>That did not load</h1><p>${e.message}</p><button class="btn" data-act="retry">Try again</button></div>`;
  }
  if (mine !== turn || out === null) return; // the person has moved on
  if (out.view) ({ view: out, after } = out);
  paint(main, out);
  main.removeAttribute('aria-busy');
  document.title = `${main.querySelector('h1')?.textContent || 'Ranks'} · Influencer Hub`;
  if (!keep) scrollTo(0, 0);
  after?.();
}
function go(url, opts = {}) { history[opts.replace ? 'replaceState' : 'pushState'](null, '', url); return render(opts); }
addEventListener('popstate', () => render());

function setParam(name, value) {
  const p = new URLSearchParams(location.search);
  if (value) p.set(name, value); else p.delete(name);
  p.delete('new');
  return go(`${location.pathname}?${p}`, { replace: true, keep: true });
}
async function more(btn, box, path, key, item) {
  const p = new URLSearchParams(box.dataset.query);
  p.set('offset', box.children.length);
  btn.disabled = true;
  const data = await api(`${path}?${p}`);
  box.insertAdjacentHTML('beforeend', data[key].map(item).join(''));
  if (data.more) btn.disabled = false; else btn.remove();
}

const actions = {
  retry: () => render(),
  'forget-place': () => { localStorage.removeItem('place'); go('/'); },
  'more-ranks': (b) => { const t = main.querySelector('.table'); return more(b, t, '/leaderboard', 'entries', (e) => row(e, t.dataset.unit)); },
  'more-posts': (b) => more(b, document.getElementById('posts'), '/posts', 'posts', (p) => post(p)),
  async vote(b) {
    if (!me) return go('/login');
    const box = b.closest('.votes'), v = Number(b.dataset.v), value = Number(box.dataset.mine) === v ? 0 : v;
    const { score } = await api(`/${box.dataset.kind}s/${box.dataset.id}/vote`, { method: 'POST', body: { value } });
    box.dataset.mine = value;
    box.querySelector('b').textContent = short(score);
    box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', Number(x.dataset.v) === value));
  },
  reply(b) {
    const li = b.closest('li'), open = li.querySelector(':scope > form');
    if (open) return open.remove();
    li.querySelector('.comment').insertAdjacentHTML('afterend', replyBox(b.dataset.post, b.dataset.id));
    li.querySelector(':scope > form textarea').focus();
  },
  async delete(b) {
    if (!confirm(`Delete this ${b.dataset.kind}?`)) return;
    await api(`/content/${b.dataset.kind}/${b.dataset.id}`, { method: 'DELETE' });
    toast('Deleted.');
    if (b.dataset.kind === 'post' && location.pathname.startsWith('/post/')) return go('/feed');
    if (b.dataset.kind !== 'message') return render({ keep: true });
  },
  async report(b) {
    const reason = prompt('What is wrong with it?');
    if (!reason?.trim()) return;
    await api('/reports', { method: 'POST', body: { kind: b.dataset.kind, id: Number(b.dataset.id), reason } });
    toast('Reported. A moderator will look at it.');
  },
  async resolve(b) { await api(`/reports/${b.dataset.id}/resolve`, { method: 'POST' }); return render({ keep: true }); },
  async refresh(b) { b.disabled = true; await api(`/accounts/${b.dataset.p}/refresh`, { method: 'POST' }); return render({ keep: true }); },
  async disconnect(b) {
    if (!confirm(`Disconnect ${PLATFORM[b.dataset.p]}? You will leave its leaderboard.`)) return;
    await api(`/accounts/${b.dataset.p}`, { method: 'DELETE' });
    return render({ keep: true });
  },
  async logout() { await api('/logout', { method: 'POST' }); me = null; return go('/'); },
  async locate(b) {
    if (!navigator.geolocation) return toast('This browser cannot share a location. Type your city instead.');
    b.disabled = true;
    try {
      const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 6e5 }));
      const c = await api('/cities/nearest', { method: 'POST', body: { lat: pos.coords.latitude, lon: pos.coords.longitude } });
      pickCity(b.closest('.city'), c);
    } catch (e) { toast(e instanceof Error ? e.message : 'We could not get your location. Type your city instead.'); }
    b.disabled = false;
  },
};

function pickCity(box, c) {
  box.querySelector('[name=city]').value = `${c.name}, ${c.countryName}`;
  box.querySelector('[name=cityId]').value = c.id;
  closeCities(box);
}
function closeCities(box) { box.querySelector('.options').hidden = true; box.querySelector('[role=combobox]').setAttribute('aria-expanded', 'false'); }
let cityTimer, found = [];
main.addEventListener('input', (e) => {
  if (e.target.name !== 'city') return;
  const box = e.target.closest('.city'), q = e.target.value;
  box.querySelector('[name=cityId]').value = '';
  clearTimeout(cityTimer);
  cityTimer = setTimeout(async () => {
    const list = await api(`/cities?q=${encodeURIComponent(q)}`).catch(() => []);
    if (e.target.value !== q || box.querySelector('[name=cityId]').value) return;
    found = list;
    const ul = box.querySelector('.options');
    paint(ul, html`${list.map((c, i) => html`<li role="option" id="opt${i}" aria-selected="${i === 0}" data-i="${i}">${c.name}, ${c.countryName}</li>`)}`);
    ul.hidden = !list.length;
    e.target.setAttribute('aria-expanded', String(Boolean(list.length)));
    if (list.length) e.target.setAttribute('aria-activedescendant', 'opt0');
  }, 150);
});
main.addEventListener('keydown', (e) => {
  if (e.target.name !== 'city') return;
  const box = e.target.closest('.city'), ul = box.querySelector('.options');
  if (ul.hidden) return;
  const items = [...ul.children], at = items.findIndex((x) => x.getAttribute('aria-selected') === 'true');
  if (e.key === 'Enter') { e.preventDefault(); pickCity(box, found[at]); }
  else if (e.key === 'Escape') closeCities(box);
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((x, i) => x.setAttribute('aria-selected', i === n));
    e.target.setAttribute('aria-activedescendant', `opt${n}`);
  }
});
main.addEventListener('focusout', (e) => { if (e.target.name === 'city') setTimeout(() => e.target.isConnected && closeCities(e.target.closest('.city')), 200); });
main.addEventListener('mousedown', (e) => { const o = e.target.closest('.options li'); if (o) { e.preventDefault(); pickCity(o.closest('.city'), found[o.dataset.i]); } });

const forms = {
  async place(d) { localStorage.setItem('place', JSON.stringify({ id: d.cityId })); return render(); },
  async join(d) { me = await api('/signup', { method: 'POST', body: d }); await go('/settings'); toast('Profile made. Now connect an account to get your rank.'); },
  async login(d) { me = await api('/login', { method: 'POST', body: d }); return go('/'); },
  async profile(d) { me = await api('/me', { method: 'PATCH', body: d }); toast('Profile saved.'); },
  async 'delete-me'(d) { await api('/me', { method: 'DELETE', body: d }); me = null; await go('/'); toast('Your account is deleted.'); },
  async post(d) { const p = await api('/posts', { method: 'POST', body: d }); return go(`/post/${p.id}`, { replace: true }); },
  async comment(d, f) {
    const c = await api(`/posts/${f.dataset.post}/comments`, { method: 'POST', body: { body: d.body, parentId: f.dataset.parent || null } });
    await render({ keep: true });
    document.getElementById(`comment-${c.id}`)?.scrollIntoView({ block: 'center' });
  },
  async chat(d, f) { await api(`/rooms/${f.dataset.room}/messages`, { method: 'POST', body: d }); f.reset(); },
  async 'demo-account'(d, f) { await api('/accounts/demo', { method: 'POST', body: { ...d, platform: f.dataset.p } }); await render({ keep: true }); toast('Added. Check the leaderboard.'); },
};
main.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f)), err = f.querySelector('.error'), btn = f.querySelector('button:not([type=button])');
  if (err) err.textContent = '';
  const fail = (m) => { if (err) err.textContent = m; else toast(m); };
  if ('cityId' in d && !d.cityId) return fail('Pick your city from the list.');
  btn.disabled = true;
  try { await forms[f.dataset.form](d, f); } catch (x) { fail(x.message); }
  btn.disabled = false;
});
document.addEventListener('click', async (e) => {
  const link = navigator.userAgent.includes('InfluencerHubApp') && e.target.closest('a[href^="/connect/"]');
  if (link) { // Facebook refuses logins inside apps, so the Android app uses the phone's browser
    e.preventDefault();
    try { location.href = (await api(`${link.getAttribute('href')}/app`, { method: 'POST' })).url; } catch (x) { toast(x.message); }
    return;
  }
  const a = e.target.closest('a[href^="/"]');
  if (a && !a.hasAttribute('data-native') && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); return go(a.getAttribute('href')); }
  const s = e.target.closest('button[data-set]');
  if (s) return setParam(s.dataset.set, s.dataset.value);
  const b = e.target.closest('[data-act]');
  if (b) { try { await actions[b.dataset.act](b); } catch (x) { toast(x.message); b.disabled = false; } }
});
main.addEventListener('change', (e) => { if (e.target.matches('select[data-set]')) setParam(e.target.dataset.set, e.target.value); });

try { cfg = await api('/config'); me = cfg.me; await render(); }
catch (e) { paint(main, html`<div class="narrow"><h1>That did not load</h1><p>${e.message}</p></div>`); }
