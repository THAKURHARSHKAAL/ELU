import { useEffect, useRef, useState } from 'react';
import { Go } from '../ui.jsx';
import { play as sound } from '../sfx.js';
import { Fruit, SUIT } from './Look.jsx';

const SHOW = { skip: '⊘', rev: '⇄', wild: '★' }, NAMES = { r: 'Berry', y: 'Lemon', g: 'Kiwi', b: 'Plum', w: 'Wild' }, WORDS = { skip: 'skip', rev: 'reverse', wild: 'card' };
const Card = ({ c, color }) => { const suit = SUIT[color || c.c]; return <span className={`card ${color || c.c}`}>{suit ? <Fruit kind={suit} part={suit === 'kiwi' ? 'cut' : 'whole'} /> : <span className="four">{Object.values(SUIT).map((k) => <Fruit key={k} kind={k} part={k === 'kiwi' ? 'cut' : 'whole'} />)}</span>}<b>{SHOW[c.v] || c.v}</b></span>; };

export function Cards({ s, mine, act, info }) {
  const [wild, setWild] = useState(null), first = useRef(true), seen = `${s.top.c}${s.top.v}${s.seats.map((x) => x.count)}`;
  useEffect(() => { if (first.current) first.current = false; else sound('card'); }, [seen]);
  const play = (i) => (s.hand[i].c === 'w' ? setWild(i) : act({ type: 'play', card: i }));
  return <>
    <div className="table cards board">
      <Go className="deck" disabled={!mine || s.drawn} onClick={() => act({ type: 'draw' })} aria-label="Draw a card"><span className="card back"><Fruit kind="melon" part="cut" /></span></Go>
      <span aria-label={`Top card, ${NAMES[s.color]}`}><Card c={s.top} color={s.color} /></span>
    </div>
    <p className="turnline" role="status">{mine ? (wild !== null ? 'Pick a fruit' : s.moves.length ? 'Your turn' : 'Nothing fits. Tap the deck to draw') : s.winners ? '' : `${info[s.seats[s.turn].id].name} is playing`}<span className="now-suit"><Fruit kind={SUIT[s.color]} part={s.color === 'g' ? 'cut' : 'whole'} />{NAMES[s.color]}</span></p>
    {wild !== null && mine && <div className="grid2">{['r', 'y', 'g', 'b'].map((c) => <button key={c} className={`btn swatch ${c}`} onClick={() => { act({ type: 'play', card: wild, color: c }); setWild(null); }}><Fruit kind={SUIT[c]} part={c === 'g' ? 'cut' : 'whole'} />{NAMES[c]}</button>)}</div>}
    <div className="hand">{s.hand.map((c, i) => { const can = s.moves.includes(i); return <button key={i} disabled={!can} className={can ? 'can' : ''} onClick={() => play(i)} aria-label={`${NAMES[c.c]} ${WORDS[c.v] || c.v}`}><Card c={c} /></button>; })}</div>
    {s.drawn && <Go className="btn ghost" onClick={() => act({ type: 'pass' })}>Keep it and pass</Go>}
  </>;
}
