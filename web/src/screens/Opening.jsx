import { useEffect, useRef, useState } from 'react';
import { Host } from '../Person3D.jsx';

/** The 3D opening between login and the home page. Tap anywhere to skip. */
export function Opening({ name, onDone }) {
  const done = useRef(onDone);
  done.current = onDone;
  // It starts when the people are on screen. A slow phone gets their picture instead, so nobody waits long.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => done.current(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 1200 : ready ? 3400 : 4200);
    return () => clearTimeout(t);
  }, [ready]);
  return (
    <button className={`opening ${ready ? 'go' : ''}`} onClick={onDone} aria-label="Skip the opening">
      <Host intro onReady={() => setReady(true)} />
      <span className="opening-word" aria-hidden="true">{[...'ELU'].map((l, i) => <b key={l} style={{ '--i': i }}>{l}</b>)}</span>
      <span className="opening-hi">Welcome, {name}</span>
    </button>
  );
}
