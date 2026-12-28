// html`` escapes every value unless it was itself made by html``.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(show).join('') : v instanceof Safe ? v.s : esc(v));
export const html = (s, ...v) => new Safe(s.reduce((out, part, i) => out + show(v[i - 1]) + part));

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, method === 'GET' ? {} : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: res.status });
  return data;
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const short = (n) => compact.format(n);
export const full = (n) => n.toLocaleString('en');
export function ago(t) {
  const m = Math.floor((Date.now() - t) / 6e4);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  if (m < 43200) return `${Math.floor(m / 1440)}d`;
  return new Date(t).toLocaleDateString('en', { month: 'short', year: 'numeric' });
}

let timer;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('on'), 4500);
}

export const avatar = (handle, name) => {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) % 5;
  return html`<span class="avatar a${h}" aria-hidden="true">${[...name][0].toUpperCase()}</span>`;
};
const PATHS = {
  ranks: '<path d="M4 20V11h4v9M10 20V4h4v16M16 20v-6h4v6"/>',
  feed: '<path d="M4 5h16v11H9l-5 4z"/>',
  chat: '<path d="M3 5h12v8H8l-5 4zM18 9h3v11l-4-3h-6v-1"/>',
  you: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
  up: '<path d="M12 5l7 8h-4v6H9v-6H5z"/>',
  down: '<path d="M12 19l7-8h-4V5H9v6H5z"/>',
};
export const icon = (n) => new Safe(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`);
export const PLATFORM = { instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook' };
/** Turns #tags in plain text into links. */
export const rich = (s) => s.split(/(#[\p{L}\p{M}\p{N}_]{2,40})/u).map((p, i) =>
  (i % 2 ? html`<a href="/feed?tag=${encodeURIComponent(p.slice(1).toLowerCase())}">${p}</a>` : p));
export const plural = (n, w) => `${full(n)} ${w}${n === 1 ? '' : 's'}`;
