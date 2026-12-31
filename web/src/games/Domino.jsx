import { useEffect, useRef, useState } from 'react';
import { Go } from '../ui.jsx';
import { play as sound } from '../sfx.js';

const DOTS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const Half = ({ n }) => <span className={`half n${n}`}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={DOTS[n].includes(i) ? 'on' : ''} />)}</span>;
const Tile = ({ t, up }) => <span className={`tile ${up ? 'up' : ''}`}><Half n={t[0]} /><Half n={t[1]} /></span>;

export function Domino({ s, mine, act, info }) {
  const [pick, setPick] = useState(null), first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else sound('clack'); }, [s.board.length]);
  const ends = (i) => s.moves.filter((m) => m.tile === i).map((m) => m.end);
  const play = (tile, end) => { setPick(null); return act({ type: 'play', tile, end }); };
  const choose = (i) => { const e = ends(i); return e.length > 1 && s.board.length ? setPick(i) : play(i, e[0]); };
  return <>
    <div className="table board" dir="ltr">
      {s.board.length ? s.board.map((t, i) => <Tile key={`${t}`} t={t} up={t[0] === t[1]} />) : <p>{mine ? 'You start. Play any tile' : `${info[s.seats[s.turn].id].name} starts`}</p>}
    </div>
    <p className="turnline" role="status">{pick !== null && mine ? 'Which end?' : mine ? (s.moves.length ? 'Your turn' : 'No tile fits') : s.winners ? '' : `${info[s.seats[s.turn].id].name} is playing`}<span>{s.pile} left to draw</span></p>
    {pick !== null && mine && <div className="grid2"><button className="btn" onClick={() => play(pick, 'left')}>Start of line</button><button className="btn" onClick={() => play(pick, 'right')}>End of line</button></div>}
    <div className="hand">{s.hand.map((t, i) => { const can = ends(i).length > 0; return <button key={`${t}`} disabled={!can} className={can ? 'can' : ''} onClick={() => choose(i)} aria-label={`Tile ${t[0]} ${t[1]}`}><Tile t={t} up /></button>; })}</div>
    {mine && !s.moves.length && <Go onClick={() => act({ type: s.pile ? 'draw' : 'pass' })}>{s.pile ? 'Draw a tile' : 'Pass'}</Go>}
  </>;
}
