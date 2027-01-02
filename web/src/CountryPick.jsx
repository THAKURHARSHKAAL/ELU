import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { COUNTRIES, flag } from './countries.js';
import { tr } from './i18n/index.js';

const FIRST = ['India', 'Nepal', 'Pakistan', 'Afghanistan', 'Bangladesh', 'Philippines', 'United States', 'Japan', 'Indonesia', 'Malaysia'];
const KEY = 'elu-country';
/** The country someone looked at last, or their own. */
export const startCountry = (mine) => { const c = localStorage.getItem(KEY) || mine; return COUNTRIES.some((x) => x[0] === c) ? c : 'India'; };
export const codeOf = (name) => COUNTRIES.find((c) => c[0] === name)?.[1] || '';

/** Drops down under the room tabs: big flags to tap. live = [{ name, rooms }] with people in rooms now. */
export function CountryPick({ value, mine, live, onPick, onClose }) {
  const [all, setAll] = useState(false), [find, setFind] = useState(''), box = useRef(null), q = find.trim().toLowerCase();
  const rooms = Object.fromEntries(live.map((x) => [x.name, x.rooms]));
  const short = [...new Set([mine, value, ...FIRST, ...live.map((x) => x.name)])].filter((c) => codeOf(c));
  const list = !all ? short : COUNTRIES.map((c) => c[0]).filter((c) => !q || c.toLowerCase().includes(q) || tr(c).toLowerCase().includes(q));
  useEffect(() => {
    const out = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.('.land-tab')) onClose(); }, esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  // Near the bottom of the screen: move up so the whole list shows above the menu.
  useEffect(() => { const over = box.current.getBoundingClientRect().bottom - (innerHeight - 96); if (over > 0) scrollBy({ top: over, behavior: 'smooth' }); }, []);
  return <div className="land-drop" ref={box} role="group" aria-label="Country">
    {all && <label className="land-find"><Search size={18} /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search countries" aria-label="Search countries" /></label>}
    <div className="land-grid">{list.map((c) => <button key={c} aria-pressed={c === value} onClick={() => { localStorage.setItem(KEY, c); onPick(c); }}>
      <i aria-hidden="true">{flag(c)}</i><b>{c}</b>{rooms[c] > 0 && <em aria-label={`${rooms[c]} rooms open`}>{rooms[c]}</em>}</button>)}</div>
    {all && !list.length && <p className="muted center">No country found</p>}
    {!all && <button className="land-more" onClick={() => setAll(true)}>All countries</button>}
  </div>;
}
