// Fruit Climb: snakes and ladders on a fruit board.
import { useEffect, useRef, useState } from 'react';
import { Go } from '../ui.jsx';
import { play } from '../sfx.js';
import { SEAT_FRUIT } from './Look.jsx';
import { fruitUrl } from './fruit.js';
import { DOWN, UP } from '../../../server/src/games/climb.js';

const DOTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** The middle of a square. 1 is bottom left and the rows go back and forth. */
const at = (n) => { if (n < 1) return [-0.1, 10.55]; const r = Math.floor((n - 1) / 10), c = (n - 1) % 10; return [(r % 2 ? 9 - c : c) + 0.5, 9.5 - r]; };
const TILE = ['#ffe9b8', '#ffd3a8', '#d9f0b4', '#ffd0d6', '#e2d3fb'], SNAKE = ['#e8394f', '#7a4fd0', '#1f86c4', '#d96a08', '#2f8f45', '#c0398f', '#8a6238'];
function Ladder({ a, b }) {
  const [x1, y1] = at(a), [x2, y2] = at(b), d = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / d * 0.2, ny = (x2 - x1) / d * 0.2, n = Math.max(3, Math.round(d / 0.55));
  return <g stroke="#8a5528" strokeLinecap="round"><path d={`M${x1 + nx} ${y1 + ny}L${x2 + nx} ${y2 + ny}M${x1 - nx} ${y1 - ny}L${x2 - nx} ${y2 - ny}`} strokeWidth=".13" stroke="#a86c35" />{Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; return <path key={i} d={`M${x + nx} ${y + ny}L${x - nx} ${y - ny}`} strokeWidth=".1" />; })}</g>;
}
function Snake({ a, b, c }) {
  const [x1, y1] = at(a), [x2, y2] = at(b), d = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / d, ny = (x2 - x1) / d, n = 24;
  const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = Math.sin(t * Math.PI * Math.max(2, Math.round(d / 1.6))) * 0.32 * Math.min(1, t * 5, (1 - t) * 5); return `${x1 + (x2 - x1) * t + nx * w} ${y1 + (y2 - y1) * t + ny * w}`; });
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={`M${pts.join('L')}`} stroke="#0003" strokeWidth=".34" transform="translate(.04 .07)" /><path d={`M${pts.join('L')}`} stroke={c} strokeWidth=".28" /><path d={`M${pts.join('L')}`} stroke="#fff8" strokeWidth=".09" strokeDasharray=".04 .3" /><circle cx={x1} cy={y1} r=".25" fill={c} /><circle cx={x1 - 0.09} cy={y1 - 0.06} r=".075" fill="#fff" /><circle cx={x1 + 0.09} cy={y1 - 0.06} r=".075" fill="#fff" /><circle cx={x1 - 0.09} cy={y1 - 0.05} r=".035" fill="#111" /><circle cx={x1 + 0.09} cy={y1 - 0.05} r=".035" fill="#111" /></g>;
}
export function Climb({ s, mine, act, info }) {
  const [walk, setWalk] = useState(null), [rolling, setRolling] = useState(false), last = useRef(s.last?.n || 0), l = s.last;
  // The piece walks square by square, then climbs or slides.
  useEffect(() => {
    if (!l || l.n === last.current) return; last.current = l.n;
    const timers = [], later = (ms, fn) => timers.push(setTimeout(fn, ms)); setRolling(true); play('dice'); setWalk({ id: l.id, at: l.from });
    later(400, () => setRolling(false));
    for (let i = 1; i <= l.step - l.from; i++) later(330 + i * 170, () => { setWalk({ id: l.id, at: l.from + i }); play('hop', i % 4); });
    const end = 420 + (l.step - l.from) * 170;
    if (l.to !== l.step) later(end + 120, () => { setWalk({ id: l.id, at: l.to, slow: true }); play(l.to > l.step ? 'climb' : 'slide'); });
    later(end + (l.to !== l.step ? 800 : 60), () => setWalk(null));
    return () => timers.forEach(clearTimeout);
  }, [l]);
  const seats = s.seats.filter((x) => !x.out).map((x) => ({ ...x, at: walk?.id === x.id ? walk.at : x.at })), dice = l?.dice || 1;
  return <>
    <svg className="board climb" viewBox="-.2 -.2 10.4 11.2" role="group" aria-label="Snakes and ladders board"><rect x="-.2" y="-.2" width="10.4" height="10.4" rx=".6" fill="#8a5528" />
      {Array.from({ length: 100 }, (_, i) => { const [x, y] = at(i + 1); return <g key={i}><rect x={x - 0.48} y={y - 0.48} width=".96" height=".96" rx=".16" fill={i === 99 ? '#ffd34f' : TILE[(Math.floor(i / 10) * 3 + i) % 5]} /><text x={x - 0.42} y={y - 0.2} fontSize=".25" fontWeight="700" fill="#6d4a24">{i + 1}</text></g>; })}
      {Object.entries(UP).map(([a, b]) => <Ladder key={a} a={Number(a)} b={b} />)}{Object.entries(DOWN).map(([a, b], i) => <Snake key={a} a={Number(a)} b={b} c={SNAKE[i]} />)}
      <text x=".5" y=".78" fontSize=".5" textAnchor="middle">👑</text>
      {seats.map((x, i) => { const [px, py] = at(x.at), same = seats.filter((y) => y.at === x.at), k = same.indexOf(x), dx = x.at < 1 ? 0.55 + i * 0.85 : same.length > 1 ? (k - (same.length - 1) / 2) * 0.28 : 0; return <g key={x.id} className="token" style={{ transform: `translate(${px + dx}px, ${py}px)`, transitionDuration: walk?.slow && walk.id === x.id ? '.6s' : '.16s' }}><ellipse cy=".32" rx=".3" ry=".1" fill="#0004" /><circle r=".4" fill="#fff" opacity=".85" /><image href={fruitUrl(SEAT_FRUIT[x.color], x.color ? 'whole' : 'cut')} x="-.42" y="-.42" width=".84" height=".84" /></g>; })}
    </svg>
    <div className="controls"><span className={`die ${rolling ? 'roll' : ''}`} aria-label={`Dice shows ${dice}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={DOTS[dice].includes(i) ? 'on' : ''} />)}</span>
      {mine && !walk ? <Go onClick={() => act({ type: 'roll' })}>{l?.id === s.seats[s.turn].id && l.dice === 6 ? 'Roll again' : 'Roll'}</Go> : <p role="status">{s.winners ? '' : walk ? '…' : `${info[s.seats[s.turn].id].name} is playing`}</p>}</div>
    <p className="table-rule">Ladders take you up, snakes take you down. You need the exact number to land on 100.</p>
  </>;
}
