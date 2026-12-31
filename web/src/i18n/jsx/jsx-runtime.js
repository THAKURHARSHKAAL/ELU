// React's own JSX functions, with the page's text translated on the way through. See ../index.js.
import * as R from 'react/jsx-runtime';
import { getLang, tr } from '../index.js';

export const Fragment = R.Fragment;
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'label'];
const plain = (x) => typeof x === 'string' || typeof x === 'number';
function kids(c) {
  if (typeof c === 'string') return tr(c);
  if (!Array.isArray(c) || !c.some((x) => typeof x === 'string')) return c;
  // "{n}", " of ", "{m}" arrive as pieces: put neighbours together so a whole sentence is translated.
  const out = [...c];
  for (let i = 0; i < out.length; i++) {
    if (!plain(out[i])) continue;
    let j = i + 1, s = String(out[i]);
    while (j < out.length && (plain(out[j]) || out[j] == null || typeof out[j] === 'boolean')) { if (plain(out[j])) s += out[j]; out[j] = null; j++; }
    out[i] = tr(s); i = j - 1;
  }
  return out;
}
// The router's links are drawn by its own code, so their text is translated here.
const ours = (type) => typeof type === 'string' || type === Fragment || type?.displayName === 'Link' || type?.displayName === 'NavLink';
function fix(type, p) {
  if (getLang() === 'en' || !ours(type) || !p || type === 'bdi' || type === 'textarea' || type === 'style' || p.translate === 'no') return p;
  const q = { ...p };
  if (type === 'option' && q.value === undefined && plain(q.children)) q.value = q.children; // the value stays English
  if ('children' in q) q.children = kids(q.children);
  if (type !== Fragment) for (const a of ATTRS) if (typeof q[a] === 'string') q[a] = tr(q[a]);
  return q;
}
export const jsx = (type, p, key) => R.jsx(type, fix(type, p), key);
export const jsxs = (type, p, key) => R.jsxs(type, fix(type, p), key);
