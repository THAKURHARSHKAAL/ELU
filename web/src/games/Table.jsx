// Fruit Carrom and Fruit Pool: aiming, and playing back every shot exactly as the server worked it out.
import { useEffect, useRef, useState } from 'react';
import { play } from '../sfx.js';
import { fruitUrl } from './fruit.js';
import { STEP, simulate } from '../../../server/src/games/discs.js';
import * as carrom from '../../../server/src/games/carrom.js';
import * as pool from '../../../server/src/games/pool.js';

const PICS = { a: ['lemon', 'whole'], b: ['plum', 'whole'], q: ['gold', 'whole'] }, POOL = { a: ['orange', 'whole'], b: ['plum', 'whole'], g: ['gold', 'whole'] };
const cache = {};
const pic = (k, part) => (cache[k + part] ??= Object.assign(new Image(), { src: fruitUrl(k, part) }));
const round = (x, y, w, h, r, c) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

export function Table({ s, me, mine, act, info, type }) {
  const g = type === 'carrom' ? carrom : pool, car = type === 'carrom', T = g.TABLE, seat = s.seats.findIndex((x) => x.id === me.id), flip = car && seat === 1; // you always sit at the bottom
  const canvas = useRef(null), run = useRef({ bodies: null, shot: s.shot?.n || 0 }), [at, setAt] = useState(50), [aim, setAim] = useState(null), [showing, setShowing] = useState(false), drag = useRef(null);
  const row = car ? g.ROW[1 - s.turn] : 0, can = mine && !showing;
  const cue = car ? { x: at, y: row, r: g.STRIKER } : { ...s.bodies[0], r: g.R };
  const B = 7, W = T.w + B * 2, H = T.h + B * 2;
  const draw = useRef(null);
  draw.current = () => {
    const el = canvas.current; if (!el) return; const c = el.getContext('2d'), k = el.width / W, list = run.current.bodies || s.bodies.map((b) => ({ ...b, r: g.R }));
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    round(0, 0, W, H, 6, c); const wood = c.createLinearGradient(0, 0, W, H); wood.addColorStop(0, '#a86c35'); wood.addColorStop(1, '#6d3f19'); c.fillStyle = wood; c.fill();
    if (flip) { c.translate(W, H); c.rotate(Math.PI); } c.translate(B, B);
    round(0, 0, T.w, T.h, 2.5, c); c.fillStyle = car ? '#f3dca8' : '#1f8f74'; c.fill();
    if (car) {
      c.strokeStyle = '#b0813f'; c.lineWidth = 0.5; c.beginPath(); c.arc(50, 50, 12, 0, 7); c.stroke(); c.beginPath(); c.arc(50, 50, 3.2, 0, 7); c.fillStyle = '#e8394f33'; c.fill();
      for (const y of g.ROW) { c.strokeStyle = '#9c6a2c'; round(g.LINE[0] - 3.9, y - 3.2, g.LINE[1] - g.LINE[0] + 7.8, 6.4, 3.2, c); c.stroke(); for (const x of g.LINE) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fillStyle = '#e8394f'; c.fill(); } }
      for (const [x, y] of [[13, 13], [87, 13], [13, 87], [87, 87]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + (50 - x) * 0.32, y + (50 - y) * 0.32); c.strokeStyle = '#b0813f'; c.stroke(); }
    } else { const glow = c.createRadialGradient(50, 80, 5, 50, 95, 120); glow.addColorStop(0, '#5fd3b055'); glow.addColorStop(1, '#0a3f3a88'); c.fillStyle = glow; c.fill(); c.strokeStyle = '#ffffff44'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(0, 142); c.lineTo(100, 142); c.stroke(); c.beginPath(); c.arc(50, 142, 1, 0, 7); c.fillStyle = '#fff8'; c.fill(); }
    for (const [x, y] of T.holes) { c.beginPath(); c.arc(x, y, T.holeR, 0, 7); c.fillStyle = '#0b1c24'; c.fill(); c.strokeStyle = '#ffd34f'; c.lineWidth = 0.7; c.stroke(); }
    const disc = (b) => {
      if (b.in) return; const p = b.k === 's' || b.k === 'c' ? null : (car ? PICS : POOL)[b.k[0]];
      c.save(); c.translate(b.x, b.y); if (flip) c.rotate(Math.PI);
      c.beginPath(); c.ellipse(0.4, b.r * 0.35, b.r, b.r * 0.85, 0, 0, 7); c.fillStyle = '#0004'; c.fill();
      if (!p) { const w = c.createRadialGradient(-b.r * 0.3, -b.r * 0.4, 0.2, 0, 0, b.r); w.addColorStop(0, '#fff'); w.addColorStop(1, car ? '#ff9db0' : '#d5e3ea'); c.beginPath(); c.arc(0, 0, b.r, 0, 7); c.fillStyle = w; c.fill(); if (car) { c.beginPath(); c.arc(0, 0, b.r * 0.58, 0, 7); c.strokeStyle = '#e8394f'; c.lineWidth = 0.6; c.stroke(); } }
      else { if (car) { c.beginPath(); c.arc(0, 0, b.r, 0, 7); c.fillStyle = b.k[0] === 'a' ? '#fff7d8' : b.k[0] === 'b' ? '#4a2992' : '#ffb52e'; c.fill(); c.strokeStyle = b.k[0] === 'a' ? '#c98a00' : '#0003'; c.lineWidth = 0.35; c.stroke(); } const im = pic(...p), z = b.r * (car ? 2.05 : 2.5); if (im.complete && im.naturalWidth) c.drawImage(im, -z / 2, -z / 2, z, z); }
      c.restore();
    };
    list.forEach(disc);
    if (car && !run.current.bodies && s.turn >= 0 && !s.winners) disc({ k: 's', x: can ? at : 50, y: row, r: g.STRIKER });
    if (aim && can) {
      c.save(); c.setLineDash([2, 1.8]); c.strokeStyle = car ? '#7a2b12' : '#fff'; c.lineWidth = 0.7; const l = 20 + aim.power * 55; c.beginPath(); c.moveTo(cue.x + aim.x * (cue.r + 1), cue.y + aim.y * (cue.r + 1)); c.lineTo(cue.x + aim.x * l, cue.y + aim.y * l); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.arc(cue.x, cue.y, cue.r + 1.6, 0, 7 * Math.max(0.02, aim.power) * 0.9); c.strokeStyle = aim.power > 0.75 ? '#ee4761' : '#ffc52e'; c.lineWidth = 1.2; c.stroke(); c.restore();
    }
  };
  useEffect(() => { let id; const loop = () => { draw.current(); id = requestAnimationFrame(loop); }; loop(); return () => cancelAnimationFrame(id); }, []);
  // A new shot: play it from its start, at real speed.
  const n = s.shot?.n || 0;
  useEffect(() => {
    if (!n || n === run.current.shot) return; run.current.shot = n;
    const frames = [], hits = [], b = s.shot.before.map((x) => ({ ...x })); let gone = 0, v0 = null;
    simulate(b, T, (live, i) => { const down = live.filter((x) => x.in).length; if (down > gone) { gone = down; hits.push([i, 'pocket']); } const v = live.filter((x) => x.vx || x.vy).length; if (v0 !== null && v > v0) hits.push([i, 'hit']); v0 = v; if (i % 4 === 0) frames.push(live.map(({ k, x, y, r, in: gone2 }) => ({ k, x, y, r, in: gone2 }))); });
    let on = true, h = 0; const t0 = performance.now(); setShowing(true); setAim(null); play('hit', 1);
    const tick = () => { if (!on) return; const step = Math.floor((performance.now() - t0) / 1000 / STEP), f = Math.floor(step / 4); while (hits[h] && hits[h][0] <= step) { play(hits[h][1], 0.5); h++; } if (f >= frames.length) { run.current.bodies = null; setShowing(false); return; } run.current.bodies = frames[f]; requestAnimationFrame(tick); };
    tick(); return () => { on = false; run.current.bodies = null; setShowing(false); };
  }, [n]); // eslint-disable-line
  const point = (e) => { const r = canvas.current.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width) * W - B, y = ((e.clientY - r.top) / r.height) * H - B; if (flip) { x = T.w - x; y = T.h - y; } return [x, y]; };
  // Pull back from anywhere, like a slingshot, and let go.
  const down = (e) => { if (!can) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = point(e); };
  const moveTo = (e) => { if (!drag.current || !can) return; const [x, y] = point(e), dx = drag.current[0] - x, dy = drag.current[1] - y, d = Math.hypot(dx, dy); setAim(d < 3 ? null : { x: dx / d, y: dy / d, power: Math.min(1, d / 45) }); };
  const up = () => { if (!drag.current) return; drag.current = null; if (aim && can) act({ type: 'shoot', at: car ? at : undefined, x: aim.x, y: aim.y, power: aim.power }); setAim(null); };
  const my = s.seats[seat], other = info[s.seats[s.turn].id];
  const note = s.winners ? '' : showing ? '…' : mine ? (s.foul ? 'The other player fouled. Your turn' : s.again ? 'You go again' : car ? 'Move the striker, then pull back and let go' : 'Pull back anywhere and let go') : `${other.name} is playing`;
  return <div className={`table-game ${type}`}>
    <p role="status" className="table-note">{note}</p>
    <canvas ref={canvas} width={W * (car ? 7 : 6)} height={H * (car ? 7 : 6)} style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={car ? 'Carrom board' : 'Pool table'} onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={() => { drag.current = null; setAim(null); }} />
    {car && <input className="striker" type="range" min={g.LINE[0]} max={g.LINE[1]} step="0.5" value={flip ? 100 - at : at} disabled={!can} onChange={(e) => setAt(flip ? 100 - Number(e.target.value) : Number(e.target.value))} aria-label="Move the striker" />}
    {my && <p className="table-rule">{car ? (my.color === 2 ? 'Yours are the lemons. ' : 'Yours are the plums. ') : my.side ? (my.count ? (my.side === 'a' ? 'Yours are the oranges. ' : 'Yours are the plums. ') : 'Now the golden one! ') : 'The first fruit you pocket is yours. '}{car ? 'Pocket the gold one before your last piece.' : 'The golden one goes in last.'}</p>}
  </div>;
}
export const Carrom = (p) => <Table {...p} type="carrom" />;
export const Pool = (p) => <Table {...p} type="pool" />;
