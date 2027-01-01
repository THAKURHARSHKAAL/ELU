// Languages. The screens are written in English; jsx/jsx-runtime.js passes every piece of text on its way to the page through tr().
// Text people wrote themselves goes in <bdi> or translate="no" and is never touched.
import KEYS from './en.txt?raw';
import { COUNTRIES } from '../countries.js';

export const LANGS = [
  ['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['ur', 'اردو'], ['ar', 'العربية'], ['pt', 'Português'], ['id', 'Bahasa Indonesia'], ['es', 'Español'], ['fr', 'Français'],
];
const FILES = import.meta.glob('./*.txt', { query: '?raw', import: 'default' });
/** The languages people in a country mostly use. Everyone can also pick English. */
const PLACES = { hi: ['India', 'Nepal'], bn: ['Bangladesh', 'India'], ur: ['Pakistan', 'India'], pt: ['Brazil', 'Portugal'], id: ['Indonesia'],
  ar: ['Saudi Arabia', 'Egypt', 'United Arab Emirates', 'Algeria', 'Bahrain', 'Iraq', 'Jordan', 'Kuwait', 'Lebanon', 'Libya', 'Morocco', 'Oman', 'Qatar', 'Sudan', 'Syria', 'Tunisia', 'Yemen'],
  es: ['Spain', 'Mexico', 'Argentina', 'Colombia'], fr: ['France', 'Algeria', 'Morocco', 'Tunisia', 'Lebanon'] };
export const langsOf = (country) => [...Object.keys(PLACES).filter((l) => PLACES[l].includes(country)).sort((a, b) => PLACES[a].indexOf(country) - PLACES[b].indexOf(country)), 'en'];

const KEY = 'elu-lang', lines = (t) => t.split('\n').filter((l) => l && !l.startsWith('# '));
let lang = 'en', words = null, shapes = [], cache = new Map();
// The blanks that hold ELU's own words. The rest are names and numbers, and stay as they are.
const OURS = { 'Finish a game of {0}': [0], '{0} is playing {1}': [1], 'Not enough {0}': [0], 'Next, {0}': [0], '{0}, {1} of {2} players': [0],
  'Gifts in this room fill the rocket. When it flies, everyone here gets {0} for a day.': [0], 'The rocket took off! Everyone here got {0} for a day': [0], '{0} for everyone!': [0], 'seen {0}': [0], '{0} is yours': [0], 'gifted this week by {0}': [0] };
const heard = new Set();
export const onLang = (fn) => { heard.add(fn); return () => heard.delete(fn); };
export const getLang = () => lang;
/** Someone picked it, instead of ELU guessing. */
export const langChosen = () => !!localStorage.getItem(KEY);
export const locale = () => (lang === 'en' ? undefined : { ar: 'ar-EG-u-nu-latn', ur: 'ur-PK-u-nu-latn', hi: 'hi-IN', bn: 'bn-BD-u-nu-latn' }[lang] || lang);

export async function setLang(l, save = true) {
  if (!LANGS.some(([x]) => x === l)) l = 'en';
  if (save) localStorage.setItem(KEY, l);
  if (l === lang) return;
  const keys = lines(KEYS), text = l === 'en' ? null : lines(await FILES[`./${l}.txt`]());
  words = text && new Map(keys.map((k, i) => [k, text[i]]));
  if (text) try { const names = new Intl.DisplayNames([l], { type: 'region' }); for (const [n, code] of COUNTRIES) words.set(n, names.of(code)); } catch { /* an old phone keeps the English names */ }
  // "{0} joined" also matches "Riya joined". Longer sentences are tried first.
  shapes = !text ? [] : keys.filter((k) => k.includes('{0}')).sort((a, b) => b.length - a.length).map((k) => {
    const order = [], re = k.split(/(\{\d\})/).map((x) => (/^\{\d\}$/.test(x) ? (order.push(Number(x[1])), '([^]+?)') : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
    return { re: new RegExp(`^${re}$`), order, to: words.get(k), own: OURS[k] || [] };
  });
  lang = l; cache = new Map();
  document.documentElement.lang = l; document.documentElement.dir = l === 'ar' || l === 'ur' ? 'rtl' : 'ltr';
  heard.forEach((fn) => fn(l));
}
/** The phone's own language the first time, then whatever was picked. */
export const startLang = () => setLang(localStorage.getItem(KEY) || (navigator.languages || []).map((x) => x.slice(0, 2)).find((x) => LANGS.some(([l]) => l === x)) || 'en', false).catch(() => {});

function look(t) {
  const w = words.get(t);
  if (w !== undefined) return w;
  if (t.length > 300) return t;
  for (const s of shapes) {
    const m = s.re.exec(t);
    if (m) { const got = []; s.order.forEach((n, i) => { got[n] = s.own.includes(n) ? tr(m[i + 1]) : m[i + 1]; }); return s.to.replace(/\{(\d)\}/g, (_, n) => got[n]); }
  }
  return t;
}
/** English in, the chosen language out. Unknown text comes back as it was. */
export function tr(text) {
  if (!words || typeof text !== 'string' || !/[A-Za-z]/.test(text)) return text;
  let out = cache.get(text);
  if (out === undefined) {
    const [, a, t, b] = /^(\s*)([^]*?)(\s*)$/.exec(text);
    out = a + look(t) + b;
    if (cache.size > 3000) cache.clear();
    cache.set(text, out);
  }
  return out;
}
const ask = window.confirm.bind(window);
window.confirm = (t) => ask(tr(t));
