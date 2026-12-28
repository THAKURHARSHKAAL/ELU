import { useEffect, useRef, useState } from 'react';
import { Go } from '../ui.jsx';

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
  useEffect(() => { if (s.last && JSON.stringify(s.last) + s.turn + s.sixes !== last.current) { last.current = JSON.stringify(s.last) + s.turn + s.sixes; setRolling(true); const t = setTimeout(() => setRolling(false), 350); return () => clearTimeout(t); } }, [s]);
  const cells = {};
  s.seats.forEach((p) => !p.out && p.tokens.forEach((pos, i) => { const [x, y] = place(p.color, pos, i); (cells[`${x},${y}`] ||= []).push(`${p.color}-${i}`); }));
  const myColor = s.seats.find((p) => p.id === me.id)?.color;
  const n = s.dice || s.last?.dice || 1;
  return <>
    <svg className="ludo" viewBox="-.15 -.15 15.3 15.3" role="group" aria-label="Ludo board">
      <rect x="-.15" y="-.15" width="15.3" height="15.3" rx=".8" fill="var(--card)" />
      {TRACK.map(([x, y], i) => <g key={i}><rect x={x + .05} y={y + .05} width=".9" height=".9" rx=".2" fill={START.includes(i) ? COLOR[START.indexOf(i)] : 'var(--cell)'} />
        {SAFE.includes(i) && <circle cx={x + .5} cy={y + .5} r=".22" fill="none" stroke="var(--muted)" strokeWidth=".1" />}</g>)}
      {LANE.map((l, c) => l.map(([x, y]) => <rect key={`${x}${y}`} x={x + .05} y={y + .05} width=".9" height=".9" rx=".2" fill={COLOR[c]} opacity=".75" />))}
      {YARD.map(([x, y], c) => <g key={c}><rect x={x + .1} y={y + .1} width="5.8" height="5.8" rx="1" fill={COLOR[c]} /><rect x={x + .9} y={y + .9} width="4.2" height="4.2" rx="2.1" fill="var(--card)" />
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={x + 2 + (i % 2) * 2} cy={y + 2 + (i >> 1) * 2} r=".6" fill={COLOR[c]} opacity=".25" />)}</g>)}
      <g><path d="M6 6 7.500 7.500 6 9z" fill={COLOR[0]} /><path d="M6 6 7.500 7.500 9 6z" fill={COLOR[1]} /><path d="M9 6 7.500 7.500 9 9z" fill={COLOR[2]} /><path d="M6 9 7.500 7.500 9 9z" fill={COLOR[3]} /></g>
      {s.seats.map((p) => !p.out && p.tokens.map((pos, i) => {
        const [x, y] = place(p.color, pos, i), group = cells[`${x},${y}`], k = group.indexOf(`${p.color}-${i}`), many = group.length > 1;
        const can = p.color === myColor && s.movable.includes(i);
        const dx = many ? ((k % 2) - .5) * .36 : 0, dy = many ? ((k >> 1) - .5) * .3 : 0;
        return <g key={`${p.color}-${i}`} className={`token ${can ? 'can' : ''}`} style={{ transform: `translate(${x + .5 + dx}px, ${y + .5 + dy}px)` }}
          {...(can && { role: 'button', tabIndex: 0, 'aria-label': `Move token ${i + 1}`, onClick: () => act({ type: 'move', token: i }), onKeyDown: (e) => e.key === 'Enter' && act({ type: 'move', token: i }) })}>
          {can && <circle r=".62" className="halo" />}<circle r={many ? .32 : .4} fill="#fff" /><circle r={many ? .24 : .31} fill={COLOR[p.color]} stroke="rgb(0 0 0 / .25)" strokeWidth=".05" /></g>;
      }))}
    </svg>
    <div className="controls">
      <span className={`die ${rolling ? 'roll' : ''}`} aria-label={`Dice shows ${n}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={DOTS[n].includes(i) ? 'on' : ''} />)}</span>
      {mine && !s.dice ? <Go onClick={() => act({ type: 'roll' })}>Roll</Go> : <p role="status">{mine ? 'Tap a glowing token' : s.winners ? '' : `${info[s.seats[s.turn].id].name} is playing`}</p>}
    </div>
  </>;
}
