import { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { HEARTS, ROUND, TALL, flights, place, tally } from '../../../server/src/games/slash.js';
import { LOOK, SPRITE, sprites } from './fruit.js';
import { fmt } from '../ui.jsx';
import { play } from '../sfx.js';
import { tr } from '../i18n/index.js';
import { Hud } from './Arcade.jsx';

export function Slash({ seed, best, extra = 0, onDone, onQuit }) {
  const ref = useRef(null), done = useRef(onDone), [hud, setHud] = useState({ score: 0, hearts: HEARTS + extra, left: ROUND / 1000 });
  done.current = onDone;
  useEffect(() => {
    const c = ref.current, x = c.getContext('2d'), art = sprites(), list = flights(seed), began = performance.now();
    let W, H, K, ox, raf, over = false, cuts = [], cut = new Set(), swipe = 0, down = false, last = null, chain = [], shake = 0, flash = 0, shown = ROUND / 1000, prev = began;
    const trail = [], bits = [], halves = [], words = [], stains = [];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = () => { const d = Math.min(2, devicePixelRatio || 1), b = c.getBoundingClientRect(); W = b.width; H = b.height; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); K = Math.min(W, 520); ox = (W - K) / 2; };
    const now = () => performance.now() - began;
    // The rules use a field 1 wide and TALL high. Phones are taller, so only the height stretches.
    const spot = (f, t) => { const p = place(f, t); return { x: ox + p.x * K, y: 64 + (p.y / TALL) * (H - 64), r: f.r * K * 1.12 }; };
    const word = (text, px, py, color, big) => words.push({ text, x: Math.min(W - 60, Math.max(60, px)), y: Math.max(110, py), color, big, age: 0 });
    function end() { if (over) return; over = true; setTimeout(() => done.current(cuts), 700); }
    function slice(f, p, ang, t) {
      const at = Math.min(f.end, Math.max(f.t0, t, cuts.at(-1)?.[1] || 0));
      cuts.push([f.i, at, swipe]); cut.add(f.i);
      const r = tally(seed, cuts, extra), before = tally(seed, cuts.slice(0, -1), extra);
      setHud((h) => ({ ...h, score: r.score, hearts: r.hearts }));
      if (f.kind === 'cloud') {
        play('thunder'); flash = 1; shake = calm ? 0 : 1; word(tr('Storm!'), p.x, p.y, '#ffd94a', true);
        for (let i = 0; i < 14; i++) bits.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, r: 5 + Math.random() * 12, c: '#6a6f92', age: 0 });
        if (!r.hearts) end();
        return;
      }
      const l = LOOK[f.kind], gain = r.score - before.score, base = f.kind === 'gold' ? 50 : 10;
      chain = chain.length && chain[0].s === swipe && gain > base ? [...chain, { s: swipe }] : [{ s: swipe }, ...(gain > base ? [{}, {}] : [])];
      play('slice', f.i % 6);
      if (gain > base) { word(tr(`${chain.length} combo +${gain}`), p.x, p.y - p.r, '#ffd94a', true); play('combo', Math.min(5, chain.length - 3)); } else word(`+${gain}`, p.x, p.y - p.r, '#fff');
      for (const s of [-1, 1]) halves.push({ kind: f.kind, side: s, x: p.x, y: p.y, r: p.r, a: ang, va: s * 0.0035, vx: -Math.sin(ang) * s * -0.13 + f.vx * K, vy: Math.cos(ang) * s * 0.13 - 0.12, age: 0 });
      for (let i = 0; i < (calm ? 4 : 13); i++) { const a = Math.random() * 6.3, v = 0.08 + Math.random() * 0.38; bits.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.1, r: 2 + Math.random() * 6, c: l.juice, age: 0 }); }
      stains.push({ x: p.x, y: p.y, r: p.r * (0.8 + Math.random() * 0.5), c: l.juice, a: Math.random() * 6, age: 0 }); if (stains.length > 9) stains.shift();
    }
    function move(px, py) {
      const t = now(), from = last || { x: px, y: py };
      trail.push({ x: px, y: py, t }); last = { x: px, y: py };
      const dx = px - from.x, dy = py - from.y, len2 = dx * dx + dy * dy;
      if (len2 < 9 || over || t > ROUND) return;
      for (const f of list) {
        if (cut.has(f.i) || t < f.t0 || t > f.end) continue;
        const p = spot(f, t), k = Math.max(0, Math.min(1, ((p.x - from.x) * dx + (p.y - from.y) * dy) / len2));
        if (Math.hypot(from.x + k * dx - p.x, from.y + k * dy - p.y) < p.r * (f.kind === 'cloud' ? 0.72 : 1.08)) { slice(f, p, Math.atan2(dy, dx), t); if (over) break; }
      }
    }
    const at = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const onDown = (e) => { down = true; swipe++; last = null; trail.length = 0; c.setPointerCapture?.(e.pointerId); move(...at(e)); };
    const onMove = (e) => { if (!down) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) move(...at(q)); };
    const onUp = () => { down = false; last = null; };
    function draw() {
      const t = now(), dt = Math.min(40, performance.now() - prev); prev = performance.now();
      x.save(); x.clearRect(0, 0, W, H);
      if (shake > 0) { x.translate((Math.random() - 0.5) * 14 * shake, (Math.random() - 0.5) * 14 * shake); shake -= dt / 350; }
      for (const s of stains) { s.age += dt; x.globalAlpha = Math.max(0, 0.3 * (1 - s.age / 5000)); x.fillStyle = s.c; x.beginPath(); for (let i = 0; i < 7; i++) { const a = s.a + i * 0.9, d = s.r * (0.35 + ((i * 7) % 5) * 0.13), q = s.r * (0.2 + ((i * 3) % 4) * 0.11); x.moveTo(s.x + Math.cos(a) * d + q, s.y + Math.sin(a) * d); x.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, q, 0, 7); } x.fill(); }
      x.globalAlpha = 1;
      const pic = (img, px, py, r, a) => { const k = (r / SPRITE.radius) * SPRITE.size; x.save(); x.translate(px, py); x.rotate(a); x.drawImage(img, -k / 2, -k / 2, k, k); x.restore(); };
      for (const f of list) {
        if (cut.has(f.i) || t < f.t0 || t > f.end) continue;
        const p = spot(f, t);
        if (f.kind === 'gold') { x.save(); x.translate(p.x, p.y); const g = x.createRadialGradient(0, 0, p.r * 0.5, 0, 0, p.r * 2); g.addColorStop(0, 'rgba(255,224,120,.65)'); g.addColorStop(1, 'rgba(255,224,120,0)'); x.fillStyle = g; x.fillRect(-p.r * 2, -p.r * 2, p.r * 4, p.r * 4); x.restore(); }
        pic(art[f.kind].whole, p.x, p.y, p.r, f.kind === 'cloud' ? Math.sin(t / 160 + f.i) * 0.14 : f.spin * (t - f.t0) * 0.5);
      }
      for (const h of halves) { h.age += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vy += 0.0011 * dt; h.a += h.va * dt; pic(h.side < 0 ? art[h.kind].top : art[h.kind].low, h.x, h.y, h.r, h.a); }
      for (const b of bits) { b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.0009 * dt; x.globalAlpha = Math.max(0, 1 - b.age / 700); x.fillStyle = b.c; x.beginPath(); x.arc(b.x, b.y, b.r, 0, 7); x.fill(); }
      x.globalAlpha = 1;
      while (trail.length && t - trail[0].t > 130) trail.shift();
      if (trail.length > 1) {
        x.lineCap = x.lineJoin = 'round';
        for (const [w, color] of [[15, 'rgba(142,233,216,.4)'], [7, '#e9fffa']]) for (let i = 1; i < trail.length; i++) { x.strokeStyle = color; x.lineWidth = w * (i / trail.length); x.beginPath(); x.moveTo(trail[i - 1].x, trail[i - 1].y); x.lineTo(trail[i].x, trail[i].y); x.stroke(); }
      }
      x.textAlign = 'center';
      for (const w of words) { w.age += dt; const k = Math.min(1, w.age / 120); x.globalAlpha = Math.max(0, 1 - Math.max(0, w.age - 500) / 400); x.font = `700 ${(w.big ? 27 : 21) * k}px "Inter Variable", sans-serif`; x.lineWidth = 5; x.strokeStyle = 'rgba(10,28,40,.7)'; x.strokeText(w.text, w.x, w.y - w.age * 0.04); x.fillStyle = w.color; x.fillText(w.text, w.x, w.y - w.age * 0.04); }
      x.globalAlpha = 1;
      if (t < 900) { x.font = '700 46px "Inter Variable", sans-serif'; x.fillStyle = '#fff'; x.globalAlpha = Math.min(1, (900 - t) / 300); x.fillText(tr('Ready'), W / 2, H * 0.45); x.globalAlpha = 1; }
      if (flash > 0) { x.fillStyle = `rgba(235,225,255,${flash * 0.55})`; x.fillRect(-20, -20, W + 40, H + 40); flash -= dt / 260; }
      x.restore();
      for (const a of [halves, bits, words]) for (let i = a.length - 1; i >= 0; i--) if (a[i].age > (a === halves ? 2200 : 900)) a.splice(i, 1);
      const left = Math.max(0, Math.ceil((ROUND - t) / 1000));
      if (left !== shown) { shown = left; setHud((h) => ({ ...h, left })); }
      if (t >= ROUND) end();
      raf = requestAnimationFrame(draw);
    }
    size(); addEventListener('resize', size);
    c.addEventListener('pointerdown', onDown); c.addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); over = true; removeEventListener('resize', size); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); c.removeEventListener('pointerdown', onDown); c.removeEventListener('pointermove', onMove); };
  }, [seed, extra]);
  return <>
    <Hud onQuit={onQuit}><span className="hud-score"><b>{fmt(hud.score)}</b><small>Best {fmt(Math.max(best, hud.score))}</small></span><span className="hearts" role="img" aria-label={`${hud.hearts} of ${HEARTS + extra} chances left`}>{Array.from({ length: HEARTS + extra }, (_, i) => <Heart key={i} size={22} className={i < hud.hearts ? 'on' : ''} />)}</span><b className={`clock ${hud.left <= 10 ? 'low' : ''}`}>{hud.left}</b></Hud>
    <canvas ref={ref} className="field" aria-label="Fruit Slash. Swipe across the fruit" />
  </>;
}
