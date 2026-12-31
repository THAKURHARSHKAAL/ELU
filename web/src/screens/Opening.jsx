import { useEffect, useRef } from 'react';
import { lastStar } from '../recent.js';
import { Avatar } from '../ui.jsx';
import { Friends, Mascot3D } from '../Mascot3D.jsx';

/** The 3D opening between login and the home page. Tap anywhere to skip. */
export function Opening({ name, onDone }) {
  const done = useRef(onDone), star = useRef(lastStar()).current;
  done.current = onDone;
  useEffect(() => { const t = setTimeout(() => done.current(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 1200 : 3400); return () => clearTimeout(t); }, []);
  return (
    <button className="opening" onClick={onDone} aria-label="Skip the opening">
      <Friends />
      <Mascot3D intro />
      <span className="opening-word" aria-hidden="true" dir="ltr">{[...'ELU'].map((l, i) => <b key={l} style={{ '--i': i }}>{l}</b>)}</span>
      <span className="opening-hi">Welcome, {name}</span>
      {star && <span className="opening-star"><Avatar user={star} size={46} /><span><small>Star of the week</small><b translate="no">{star.name}</b></span></span>}
    </button>
  );
}
