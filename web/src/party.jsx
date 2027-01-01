// The festive side of ELU: New Year, and pictures in gold, silver and bronze frames.
import { useEffect, useState } from 'react';
import { Avatar } from './ui.jsx';

/** The year being welcomed, from 28 December to 7 January. */
export function newYear(d = new Date()) { const m = d.getMonth(); return m === 11 && d.getDate() >= 28 ? d.getFullYear() + 1 : m === 0 && d.getDate() <= 7 ? d.getFullYear() : 0; }
/** Snow and warm hats, from mid-December to the end of January. */
export const winter = (d = new Date()) => d.getMonth() === 0 || (d.getMonth() === 11 && d.getDate() >= 15);

/** Fireworks over a city. */
export const Night = () => <span className="night" aria-hidden="true">
  {[0, 1, 2, 3].map((i) => <svg key={i} className={`fw f${i}`} viewBox="-50 -50 100 100">{Array.from({ length: 18 }, (_, k) => <g key={k} transform={`rotate(${k * 20})`}><path d={k % 2 ? 'M0-16V-44' : 'M0-12V-32'} /><circle cy={k % 2 ? -46 : -35} r="1.700" /></g>)}</svg>)}
  <svg className="city" viewBox="0 0 400 90" preserveAspectRatio="xMidYMax slice"><path d="M0 90V58h14V44h16v14h10V30h6l4-12 4 12h6v34h12V50h18v10h8V38h12V26h4V12h3v14h4v12h10v26h14V46h22v16h8V34l12-10 12 10v30h10V52h14v8h10V40h8l6-20 6 20h8v22h12V48h20v14h8V36h14V24h12v12h8v26h12V50h16v12h10V42h16v18h10V90z" /></svg>
</span>;

const ROUND = { borderRadius: '50%' };
/** Someone's picture in the frame for first, second or third place. */
export const Framed = ({ user, place, size = 64 }) => <span className={`framed p${place}`} style={{ '--s': `${size}px` }}><span style={ROUND}><Avatar user={{ ...user, frame: null }} size={size} /></span><img src={`/art/ring${place}.webp`} alt="" draggable="false" /></span>;

const two = (n) => String(n).padStart(2, '0');
/** Counts down to a moment, then calls onEnd once. */
export function Countdown({ to, onEnd }) {
  const [now, setNow] = useState(Date.now()), over = now >= to;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (over) onEnd?.(); }, [over]); // eslint-disable-line
  const s = Math.max(0, Math.floor((to - now) / 1000)), parts = [[Math.floor(s / 86400), 'D'], [Math.floor(s / 3600) % 24, 'H'], [Math.floor(s / 60) % 60, 'M'], [s % 60, 'S']];
  return <span className="countdown" role="timer" aria-label={`${parts[0][0]} days ${parts[1][0]} hours ${parts[2][0]} minutes`} translate="no">{parts.map(([n, l]) => <i key={l}><b>{two(n)}</b>{l}</i>)}</span>;
}
