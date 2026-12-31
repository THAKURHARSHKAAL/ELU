import { useEffect, useRef, useState } from 'react';
import { Go } from '../ui.jsx';
import { play } from '../sfx.js';
import { SEAT_FRUIT } from './Look.jsx';
import { fruitUrl } from './fruit.js';

const Pic = ({ k, part, x, y, s, o }) => <image href={fruitUrl(k, part)} x={x - s / 2} y={y - s / 2} width={s} height={s} opacity={o} />;

const seg = (x, y, dx, dy, n) => Array.from({ length: n }, (_, i) => [x + dx * i, y + dy * i]);
const TRACK = [...seg(1, 6, 1, 0, 5), ...seg(6, 5, 0, -1, 6), [7, 0], ...seg(8, 0, 0, 1, 6), ...seg(9, 6, 1, 0, 6), [14, 7], ...seg(14, 8, -1, 0, 6), ...seg(8, 9, 0, 1, 6), [7, 14], ...seg(6, 14, 0, -1, 6), ...seg(5, 8, -1, 0, 6), [0, 7], [0, 6]];
const LANE = [seg(1, 7, 1, 0, 5), seg(7, 1, 0, 1, 5), seg(13, 7, -1, 0, 5), seg(7, 13, 0, -1, 5)];
const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]], GOAL = [[6, 7], [7, 6], [8, 7], [7, 8]];
const START = [0, 13, 26, 39], SAFE = [8, 21, 34, 47];
const COLOR = ['var(--l0)', 'var(--l1)', 'var(--l2)', 'var(--l3)'];
const DOTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function place(color, pos, i) {
  if (pos === -1) { const [x, y] = YARD[color]; return [x + 1.5 + (i % 2) * 2, y + 1.5 + (i >> 1) * 2]; }
  if (pos <= 50) return TRACK[(START[color] + pos) % 52];
  if (pos < 56) return LANE[color][pos - 51];
  return GOAL[color];
}
export function Ludo({ s, me, mine, act, info }) {
  const [rolling, setRolling] = useState(false), last = useRef(s.last);
  useEffect(() => { if (s.last && JSON.stringify(s.last) + s.turn + s.sixes !== last.current) { last.current = JSON.stringify(s.last) + s.turn + s.sixes; setRolling(true); play(s.dice ? 'dice' : 'hop', s.turn); const t = setTimeout(() => setRolling(false), 350); return () => clearTimeout(t); } }, [s]);
  const cells = {};
  s.seats.forEach((p) => !p.out && p.tokens.forEach((pos, i) => { const [x, y] = place(p.color, pos, i); (cells[`${x},${y}`] ||= []).push(`${p.color}-${i}`); }));
  const myColor = s.seats.find((p) => p.id === me.id)?.color;
  const n = s.dice || s.last?.dice || 1;
  return <>
    <svg className="ludo board" viewBox="-.15 -.15 15.3 15.3" role="group" aria-label="Ludo board">
      <rect x="-.15" y="-.15" width="15.3" height="15.3" rx="1.1" fill="#e9d9b4" />
      {TRACK.map(([x, y], i) => <g key={i}><rect x={x + .05} y={y + .05} width=".9" height=".9" rx=".2" fill={START.includes(i) ? COLOR[START.indexOf(i)] : 'var(--cell)'} />
        {SAFE.includes(i) && <circle cx={x + .5} cy={y + .5} r=".22" fill="none" stroke="#c79a3a" strokeWidth=".1" />}</g>)}
      {LANE.map((l, c) => l.map(([x, y]) => <rect key={`${x}${y}`} x={x + .05} y={y + .05} width=".9" height=".9" rx=".2" fill={COLOR[c]} opacity=".75" />))}
      {YARD.map(([x, y], c) => <g key={c}><rect x={x + .1} y={y + .1} width="5.8" height="5.8" rx="1.1" fill={COLOR[c]} /><rect x={x + .7} y={y + .7} width="4.6" height="4.6" rx="1.5" fill="#fffaf0" /><Pic k={SEAT_FRUIT[c]} part="cut" x={x + 3} y={y + 3} s={5.4} o=".2" />
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={x + 2 + (i % 2) * 2} cy={y + 2 + (i >> 1) * 2} r=".72" fill={COLOR[c]} opacity=".28" />)}</g>)}
      <g><path d="M6 6 7.500 7.500 6 9z" fill={COLOR[0]} /><path d="M6 6 7.500 7.500 9 6z" fill={COLOR[1]} /><path d="M9 6 7.500 7.500 9 9z" fill={COLOR[2]} /><path d="M6 9 7.500 7.500 9 9z" fill={COLOR[3]} /><Pic k="melon" part="cut" x={7.5} y={7.5} s={1.9} /></g>
      {s.seats.map((p) => !p.out && p.tokens.map((pos, i) => {
        const [x, y] = place(p.color, pos, i), group = cells[`${x},${y}`], k = group.indexOf(`${p.color}-${i}`), many = group.length > 1;
        const can = p.color === myColor && s.movable.includes(i);
        const dx = many ? ((k % 2) - .5) * .36 : 0, dy = many ? ((k >> 1) - .5) * .3 : 0;
        return <g key={`${p.color}-${i}`} className={`token ${can ? 'can' : ''}`} style={{ transform: `translate(${x + .5 + dx}px, ${y + .5 + dy}px)` }}
          {...(can && { role: 'button', tabIndex: 0, 'aria-label': `Move token ${i + 1}`, onClick: () => act({ type: 'move', token: i }), onKeyDown: (e) => e.key === 'Enter' && act({ type: 'move', token: i }) })}>
          {can && <><circle r=".56" className="glow" /><circle r=".62" className="halo" /></>}<ellipse cy=".34" rx=".34" ry=".12" fill="#000" opacity=".25" /><Pic k={SEAT_FRUIT[p.color]} part={p.color === 0 ? 'cut' : 'whole'} x={0} y={0} s={many ? .88 : 1.16} /></g>;
      }))}
    </svg>
    <div className="controls">
      <span className={`die ${rolling ? 'roll' : ''}`} aria-label={`Dice shows ${n}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={DOTS[n].includes(i) ? 'on' : ''} />)}</span>
      {mine && !s.dice ? <Go onClick={() => act({ type: 'roll' })}>Roll</Go> : <p role="status">{mine ? 'Tap a glowing fruit' : s.winners ? '' : `${info[s.seats[s.turn].id].name} is playing`}</p>}
    </div>
  </>;
}
