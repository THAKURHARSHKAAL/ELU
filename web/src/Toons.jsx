// ELU's fruit band: cartoons drawn in code, moving with CSS. Also small faces to use as an avatar, saved as 't:<id>'.
import { useState } from 'react';
import { play } from './sfx.js';

const LEAF = '#46a657', DARK = '#2b1a2f';
const leafy = (n = 5, y = 27) => <g fill={LEAF}>{Array.from({ length: n }, (_, i) => { const a = -70 + (140 / (n - 1)) * i; return <ellipse key={i} cx="60" cy={y - 8} rx="5" ry="13" transform={`rotate(${a} 60 ${y + 2})`} />; })}</g>;
const stem = <><path d="M60 30q-2-10 5-16" stroke="#7a5230" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M64 20q14-12 24-3-10 12-24 3z" fill={LEAF} /></>;
// top: behind the body. body: the fruit. on: drawn over the face.
const FRUIT = {
  berry: { name: 'Berry', c: ['#ff8798', '#ef3350', '#b5122f'], arm: '#d3203f', shape: 'M60 28c26-6 42 10 38 34-4 26-24 44-38 48-14-4-34-22-38-48-4-24 12-40 38-34z', on: leafy(6, 30), dots: '#ffe08a' },
  melon: { name: 'Melon', c: ['#8edb74', '#36a04e', '#1d6b35'], arm: '#2b8541', shape: 'M60 26a42 42 0 1 1 0 84 42 42 0 1 1 0-84z', stripes: '#1b5c2f', on: <g><path d="M17 66C14 14 106 14 103 66" fill="none" stroke="#2c3c66" strokeWidth="6" strokeLinecap="round" /><rect x="9" y="56" width="14" height="27" rx="7" fill="#ffd34f" /><rect x="97" y="56" width="14" height="27" rx="7" fill="#ffd34f" /></g> },
  orange: { name: 'Orange', c: ['#ffcb70', '#ff9a2b', '#da6d0a'], arm: '#ec8519', shape: 'M60 30a40 40 0 1 1 0 80 40 40 0 1 1 0-80z', top: stem },
  lemon: { name: 'Lemon', c: ['#fff6a8', '#ffde3b', '#dba90f'], arm: '#ecc526', shape: 'M60 27c7 0 8 5 14 8 18 7 25 20 25 35s-9 28-25 35c-6 3-7 8-14 8s-8-5-14-8C30 98 21 85 21 70s9-28 25-35c6-3 7-8 14-8z', on: <g fill="#ff5f86"><path d="M60 30l-17-9v18z" /><path d="M60 30l17-9v18z" /><circle cx="60" cy="30" r="5" fill="#ffc1d2" /></g> },
  kiwi: { name: 'Kiwi', c: ['#d8f28e', '#95cf4b', '#5f9a26'], arm: '#8a6238', shape: 'M60 29c24 0 41 17 41 41s-17 40-41 40-41-16-41-40 17-41 41-41z', rim: '#8a6238', seeds: true },
  plum: { name: 'Plum', c: ['#c4a9ff', '#8557dc', '#4f2d9b'], arm: '#6d43c2', shape: 'M60 31c8-6 42-2 40 38-2 28-22 42-40 42S22 97 20 69c-2-40 32-44 40-38z', on: <path d="M38 32l-3-22 14 10 11-15 11 15 14-10-3 22z" fill="#ffd34f" stroke="#e0a312" strokeWidth="2" strokeLinejoin="round" /> },
  pine: { name: 'Pina', c: ['#ffe27a', '#f7b52c', '#c97a0c'], arm: '#dd9a1c', shape: 'M60 36c22 0 34 14 34 38s-14 38-34 38-34-14-34-38 12-38 34-38z', top: <g fill={LEAF}><path d="M60 42C46 30 40 20 36 6c12 5 17 10 20 18-1-9 1-17 4-24 3 7 5 15 4 24 3-8 8-13 20-18-4 14-10 24-24 36z" /></g>, grid: '#d18a10' },
  blue: { name: 'Bluey', c: ['#a9ccff', '#4f86ee', '#254fb0'], arm: '#3a6cd3', shape: 'M60 31a40 40 0 1 1 0 80 40 40 0 1 1 0-80z', on: <path d="M60 41l-9-3-9 4 2-10-7-7 10-1 4-10 9 7 9-7 4 10 10 1-7 7 2 10-9-4z" fill="#2c57bd" stroke="#8fb6ff" strokeWidth="2" strokeLinejoin="round" /> },
};
export const TOONS = Object.entries(FRUIT).map(([id, f]) => ({ id, name: f.name }));
export const toon = (avatar) => (avatar?.startsWith('t:') && FRUIT[avatar.slice(2)] ? avatar.slice(2) : null);

let made = 0;
function Body({ id, mouth = 'smile' }) {
  const f = FRUIT[id], [k] = useState(() => `tn${++made}`);
  return <g className="toon-body">
    <defs><radialGradient id={k} cx=".35" cy=".28" r=".85"><stop offset="0" stopColor={f.c[0]} /><stop offset=".5" stopColor={f.c[1]} /><stop offset="1" stopColor={f.c[2]} /></radialGradient><clipPath id={`${k}c`}><path d={f.shape} /></clipPath></defs>
    {f.top}<path d={f.shape} fill={`url(#${k})`} stroke={f.rim} strokeWidth={f.rim ? 6 : 0} />
    <g clipPath={`url(#${k}c)`}>
      {f.stripes && <g stroke={f.stripes} strokeWidth="6" fill="none" opacity=".5">{[28, 46, 74, 92].map((x) => <path key={x} d={`M60 20Q${(x - 60) * 2 + 60} 68 60 116`} />)}</g>}
      {f.dots && <g fill={f.dots}>{[[34, 54], [86, 54], [29, 72], [91, 72], [40, 94], [80, 94], [60, 102], [50, 44], [71, 44]].map(([x, y]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="1.8" ry="3" />)}</g>}
      {f.grid && <g stroke={f.grid} strokeWidth="2" opacity=".55">{[-40, -20, 0, 20, 40, 60, 80, 100, 120].map((x) => <g key={x}><path d={`M${x} 30l90 90`} /><path d={`M${x + 30} 30l-90 90`} /></g>)}</g>}
      {f.seeds && <g fill="#2f4414">{Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * 6.283; return <ellipse key={i} cx={60 + Math.cos(a) * 33} cy={70 + Math.sin(a) * 32} rx="1.7" ry="3.2" transform={`rotate(${(a * 180) / Math.PI + 90} ${60 + Math.cos(a) * 33} ${70 + Math.sin(a) * 32})`} />; })}</g>}
      <ellipse cx="40" cy="46" rx="12" ry="6" fill="#fff" opacity=".45" transform="rotate(-38 40 46)" />
    </g>
    <g className="toon-eyes">{[46, 74].map((x) => <g key={x}><ellipse cx={x} cy="67" rx="9" ry="10.500" fill="#fff" /><circle cx={x + 1} cy="68.500" r="5.600" fill={DARK} /><circle cx={x + 3} cy="66" r="2" fill="#fff" /></g>)}</g>
    <g fill="#ff6f91" opacity=".45"><ellipse cx="35" cy="81" rx="6" ry="4" /><ellipse cx="85" cy="81" rx="6" ry="4" /></g>
    {mouth === 'sing' ? <g className="toon-sing"><ellipse cx="60" cy="87" rx="8" ry="9" fill={DARK} /><ellipse cx="60" cy="92" rx="5" ry="3.500" fill="#ff7d95" /></g> : <path d="M49 82q11 14 22 0z" fill={DARK} stroke={DARK} strokeWidth="3" strokeLinejoin="round" />}
    {f.on}
  </g>;
}
const Limb = ({ d, c, className, children }) => <g className={className}><path d={d} fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" />{children}</g>;
const hand = (x, y) => <circle cx={x} cy={y} r="6.500" fill="#fff" stroke="#d9e4ea" strokeWidth="1.500" />;
/** A whole cartoon with arms and legs. Tap and it jumps. `does`: sing, dance, wave or shake. */
export function Toon({ id, does = 'dance', beat = 0, className = '' }) {
  const [hop, setHop] = useState(0), c = FRUIT[id].arm;
  return <span className={`toon does-${does} ${className}`} style={{ '--beat': `${beat * -0.15}s` }} onPointerDown={() => { setHop((n) => n + 1); play('boing', TOONS.findIndex((t) => t.id === id) % 5); }} aria-hidden="true">
    <svg key={hop} className={hop ? 'hop' : ''} viewBox="-14 -6 148 168">
      <ellipse className="toon-shade" cx="60" cy="154" rx="36" ry="6" fill="#02131f" opacity=".35" />
      <g className="toon-all">
        <Limb className="leg l" c={c} d="M47 106q-2 18-3 36"><path d="M50 146H33q-3-9 9-9 8 0 8 9z" fill="#fff" stroke="#d9e4ea" /></Limb>
        <Limb className="leg r" c={c} d="M73 106q2 18 3 36"><path d="M70 146h17q3-9-9-9-8 0-8 9z" fill="#fff" stroke="#d9e4ea" /></Limb>
        <Limb className="arm l" c={c} d="M24 78Q6 84 0 66">{hand(0, 64)}{does === 'shake' && <g><ellipse cx="-3" cy="50" rx="9" ry="12" fill="#ff7a59" /><path d="M-11 47h16" stroke="#ffe08a" strokeWidth="3" /></g>}</Limb>
        <Body id={id} mouth={does === 'sing' ? 'sing' : 'smile'} />
        <Limb className="arm r" c={c} d={does === 'sing' ? 'M96 80Q108 104 84 102' : 'M96 78Q114 84 120 66'}>{does === 'sing' ? <><g transform="rotate(-24 78 98)"><rect x="75" y="98" width="7" height="22" rx="3" fill="#2c3c66" /><circle cx="78.500" cy="95" r="8" fill="#c9d6e2" /><path d="M71 95h15M78.500 88v15" stroke="#8fa2b5" strokeWidth="1.500" /></g>{hand(84, 106)}</> : <>{hand(120, 64)}{does === 'shake' && <g><ellipse cx="123" cy="50" rx="9" ry="12" fill="#ff7a59" /><path d="M115 47h16" stroke="#ffe08a" strokeWidth="3" /></g>}</>}</Limb>
      </g>
    </svg>
  </span>;
}
/** Just the face, for avatars and buttons. */
export const ToonFace = ({ id, moving }) => <svg className={`face toon-face ${moving ? 'moving' : ''}`} viewBox="10 4 100 112" aria-hidden="true"><Body id={id} /></svg>;

const NOTES = ['♪', '♫', '♩', '♬', '♪', '♫', '♪', '♬'];
/** The band on its little stage: login, the opening and sign-up. */
export function Band({ size = 'full' }) {
  return <div className={`band ${size}`} aria-hidden="true">
    <i className="beam a" /><i className="beam b" /><i className="beam c" />
    <div className="notes">{NOTES.map((n, i) => <i key={i} style={{ '--i': i }}>{n}</i>)}</div>
    <div className="floor" />
    <div className="row-back"><Toon id="lemon" does="shake" beat={1} /><Toon id="plum" does="wave" beat={2} /><Toon id="kiwi" does="shake" beat={3} /></div>
    <div className="row-front"><Toon id="melon" does="dance" /><Toon id="berry" does="sing" className="star" /><Toon id="orange" does="dance" beat={2} /></div>
    <div className="eq">{Array.from({ length: 17 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
  </div>;
}
