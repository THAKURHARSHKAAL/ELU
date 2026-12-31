import { useState } from 'react';
import { Cake } from 'lucide-react';
import { locale } from './i18n/index.js';

const pad = (n) => String(n).padStart(2, '0');
const months = () => Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(locale(), { month: 'long' }));
const daysIn = (y, m) => (m ? new Date(Date.UTC(y || 2000, m, 0)).getUTCDate() : 31);

/** Says what's wrong with a typed or picked date, or '' when it's fine. */
export function dobProblem({ d, m, y }, min = 18, now = new Date()) {
  if (!d || !m || !y) return 'Enter the day, month and year';
  if (m > 12) return 'The month goes from 1 to 12';
  if (d > daysIn(y, m)) return `${months()[m - 1]} ${y} has ${daysIn(y, m)} days`;
  const had = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d), age = now.getFullYear() - y - (had ? 0 : 1);
  if (age < 0) return 'This date is in the future';
  if (age > 110) return 'Check the year';
  return age < min ? `You must be ${min} or older to use ELU` : '';
}
/** Date of birth: type it, or pick day, month and year. Both show the same date. */
export function Dob({ value, onChange }) {
  const [text, setText] = useState(value ? value.split('-').reverse().join(' / ') : ''), [left, setLeft] = useState(false);
  const digits = text.replace(/\D/g, ''), v = { d: Number(digits.slice(0, 2)) || 0, m: Number(digits.slice(2, 4)) || 0, y: digits.length === 8 ? Number(digits.slice(4)) : 0 };
  const [pick, setPick] = useState(v), full = digits.length === 8, problem = full || left ? dobProblem(v) : '';
  const send = (x) => onChange(dobProblem(x) ? '' : `${x.y}-${pad(x.m)}-${pad(x.d)}`);
  const type = (raw) => {
    // 5/8/1998 works too: a slash finishes a short day or month.
    let s = raw.replace(/^(\d)\s*[/.-]/, '0$1/').replace(/^(\d\d)\D+(\d)\s*[/.-]/, '$1/0$2/').replace(/\D/g, '').slice(0, 8);
    if (raw.length < text.length && s === digits) s = s.slice(0, -1); // deleting a slash takes the number before it
    setText([s.slice(0, 2), s.slice(2, 4), s.slice(4)].filter(Boolean).join(' / ') + ((s.length === 2 || s.length === 4) && raw.length > text.length ? ' / ' : ''));
    const x = { d: Number(s.slice(0, 2)) || 0, m: Number(s.slice(2, 4)) || 0, y: s.length === 8 ? Number(s.slice(4)) : 0 };
    setPick(x); send(x);
  };
  const choose = (k) => (e) => {
    const x = { ...pick, [k]: Number(e.target.value) };
    if (x.d > daysIn(x.y, x.m)) x.d = daysIn(x.y, x.m);
    setPick(x);
    if (x.d && x.m && x.y) setText(`${pad(x.d)} / ${pad(x.m)} / ${x.y}`); else setText('');
    send(x);
  };
  const top = new Date().getFullYear() - 18, years = Array.from({ length: 83 }, (_, i) => top - i);
  if (pick.y && !years.includes(pick.y)) years.unshift(pick.y);
  return (
    <fieldset className="dob"><legend>Date of birth</legend>
      <span className="with"><Cake size={20} /><input inputMode="numeric" autoComplete="bday" value={text} onChange={(e) => type(e.target.value)} onBlur={() => setLeft(text !== '')} placeholder="DD / MM / YYYY" aria-label="Type your date of birth, day month year" aria-invalid={!!problem} aria-describedby="dob-help" /></span>
      <div className="dob-pick" role="group" aria-label="Or pick your date of birth">
        <select aria-label="Day" value={pick.d || ''} onChange={choose('d')}><option value="">Day</option>{Array.from({ length: daysIn(pick.y, pick.m) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
        <select aria-label="Month" value={pick.m <= 12 ? pick.m || '' : ''} onChange={choose('m')}><option value="">Month</option>{months().map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select>
        <select aria-label="Year" value={pick.y || ''} onChange={choose('y')}><option value="">Year</option>{years.map((x) => <option key={x}>{x}</option>)}</select>
      </div>
      {problem ? <small id="dob-help" className="bad" role="alert">{problem}</small> : <small id="dob-help">Type it or pick it. You must be 18 or older. Nobody else sees this.</small>}
    </fieldset>
  );
}
