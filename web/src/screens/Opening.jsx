import { useEffect, useRef } from 'react';
import { Band } from '../Toons.jsx';

/** The band's hello between login and the home page. Tap anywhere to skip. */
export function Opening({ name, onDone }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => { const t = setTimeout(() => done.current(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 1200 : 3000); return () => clearTimeout(t); }, []);
  return (
    <button className="opening go" onClick={onDone} aria-label="Skip the opening">
      <Band size="big" />
      <span className="opening-word" aria-hidden="true" dir="ltr">{[...'ELU'].map((l, i) => <b key={l} style={{ '--i': i }}>{l}</b>)}</span>
      <span className="opening-hi">Welcome, {name}</span>
    </button>
  );
}
