import { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { COLS, GOALS, MORE, ROWS, STAR, beside, hint, newBoard, swap } from '../../../server/src/games/match.js';
import { Amount, Go, fmt } from '../ui.jsx';
import { play } from '../sfx.js';
import { Hud } from './Arcade.jsx';
import { Fruit } from './Look.jsx';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Each fruit also has its own shape, so you don't need to see colour to play.
const PIECE = [['berry', 'whole'], ['melon', 'cut'], ['kiwi', 'cut'], ['orange', 'whole'], ['plum', 'whole'], ['lemon', 'whole']];
const NAMES = ['strawberry', 'watermelon', 'kiwi', 'orange', 'plum', 'lemon'];

export function Match({ seed, best, more, onDone, onQuit }) {
  const [g] = useState(() => newBoard(seed)), moves = useRef([]), alive = useRef(true), busy = useRef(false), done = useRef(onDone), press = useRef(null);
  const [v, setV] = useState({ cells: g.cells, drop: [], pop: new Set(), step: 0 }), [pick, setPick] = useState(null), [move, setMove] = useState(null), [tip, setTip] = useState(null), [score, setScore] = useState(0), [left, setLeft] = useState(g.left), [cheer, setCheer] = useState(null), [ended, setEnded] = useState(false), [saving, setSaving] = useState(false);
  done.current = onDone;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { setTip(null); const t = setTimeout(() => { if (!busy.current && g.left) setTip(hint(g.cells)); }, 6000); return () => clearTimeout(t); }, [v, pick, g]);
  async function go(a, b) {
    if (busy.current || !beside(a, b)) return;
    busy.current = true; setPick(null); setTip(null); setMove([a, b]);
    const r = swap(g, a, b);
    await wait(170);
    if (!alive.current) return;
    if (!r) { play('no'); setMove(null); await wait(170); busy.current = false; return; }
    moves.current.push([a, b]); setLeft(g.left);
    let cells = [...v.cells], total = score, n = v.step;
    [cells[a], cells[b]] = [cells[b], cells[a]]; setMove(null);
    for (const s of r.steps) {
      setV({ cells, drop: [], pop: new Set(s.popped), stars: s.stars, step: n }); play('pop', Math.min(7, s.chain));
      total += s.add; setScore(total); setCheer({ text: s.chain > 1 ? `Chain ×${s.chain}  +${fmt(s.add)}` : `+${fmt(s.add)}`, id: `${n}` });
      await wait(230); if (!alive.current) return;
      cells = s.cells; n++;
      setV({ cells, drop: s.drop, pop: new Set(), step: n });
      await wait(330); if (!alive.current) return;
    }
    if (r.mixed) { setCheer({ text: 'No moves left. Mixed them up', id: 'mix' }); n++; setV({ cells: r.cells, drop: r.cells.map(() => 1), pop: new Set(), step: n }); await wait(500); }
    busy.current = false;
    if (!g.left) { await wait(500); if (!alive.current) return; if (more?.left > 0) setEnded(true); else done.current(moves.current); }
  }
  const tap = (i) => { if (busy.current) return; if (pick === null || pick === i) setPick(pick === i ? null : i); else if (beside(pick, i)) go(pick, i); else setPick(i); };
  const onMove = (e) => {
    const p = press.current; if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, w = e.currentTarget.clientWidth / COLS;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < w * 0.42) return;
    press.current = null; skip.current = true;
    const to = Math.abs(dx) > Math.abs(dy) ? p.i + Math.sign(dx) : p.i + Math.sign(dy) * COLS;
    if (to >= 0 && to < COLS * ROWS && beside(p.i, to)) go(p.i, to);
  };
  const skip = useRef(false), goal = GOALS.find((x) => score < x);
  return <>
    <Hud onQuit={onQuit}><span className="hud-score"><b>{fmt(score)}</b><small>Best {fmt(Math.max(best, score))}</small></span><span className="hearts goal" role="img" aria-label={`${GOALS.filter((x) => score >= x).length} of 3 stars`}>{GOALS.map((x) => <Star key={x} size={22} className={score >= x ? 'on' : ''} />)}</span><span className="hud-moves"><b>{left}</b><small>moves</small></span></Hud>
    <div className="match-area">
      <p className="next-goal">{goal ? `Next star at ${fmt(goal)}` : 'All three stars'}</p>
      <div className="pit" style={{ '--c': COLS, '--r': ROWS }} onPointerMove={onMove} onPointerUp={() => { press.current = null; }} onPointerCancel={() => { press.current = null; }}>
        {v.cells.map((x, i) => {
          const k = x % STAR, to = move && (i === move[0] ? move[1] : i === move[1] ? move[0] : null), dx = to === null || !move ? 0 : (to % COLS) - (i % COLS), dy = to === null || !move ? 0 : Math.floor(to / COLS) - Math.floor(i / COLS), star = v.stars?.includes(i) && v.pop.has(i);
          return <button key={`${v.drop[i] ? v.step : ''}-${i}`} className={`bub b${k} ${x >= STAR ? 'star' : ''} ${v.pop.has(i) && !star ? 'pop' : ''} ${v.drop[i] ? 'drop' : ''} ${pick === i ? 'pick' : ''} ${tip?.includes(i) ? 'tip' : ''}`} aria-label={`${x >= STAR ? 'Star ' : ''}${NAMES[k]}, row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}`} aria-pressed={pick === i}
            style={{ '--x': i % COLS, '--y': Math.floor(i / COLS), '--dx': dx, '--dy': dy, '--n': v.drop[i] || 0 }}
            onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); skip.current = false; press.current = { i, x: e.clientX, y: e.clientY }; }} onClick={() => { if (!skip.current) tap(i); }}>
            <span><Fruit kind={PIECE[k][0]} part={PIECE[k][1]} /></span></button>;
        })}
      </div>
      {ended && <div className="result"><div><h2>Out of moves</h2><b className="final">{fmt(score)}</b>
        <Go disabled={saving} onClick={async () => { await more.buy(); g.left += MORE; setLeft(g.left); setEnded(false); }}>{MORE} more moves <Amount kind="diamonds" n={more.price} /></Go>
        <button className="btn ghost" disabled={saving} onClick={() => { setSaving(true); setEnded(false); done.current(moves.current); }}>See my score</button>
        <small>Extra moves are for fun and your best score. They don’t earn more coins.</small></div></div>}
      <p className="cheer" role="status">{cheer && <b key={cheer.id}>{cheer.text}</b>}</p>
    </div>
  </>;
}
