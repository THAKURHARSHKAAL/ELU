import { useEffect, useRef, useState } from 'react';
import { runShader } from './shader.js';
import { blinkAt } from './blink.js';
import { character, fragFor } from './characters.js';

/** A character drawn live. Tap it and it jumps. Use one per screen; lists use the small pictures instead. */
export function Character3D({ avatar }) {
  const ref = useRef(null), hop = useRef(-9), clock = useRef(0), [flat, setFlat] = useState(false);
  const c = character(avatar);
  useEffect(() => {
    if (!c) return;
    const stop = runShader(ref.current, fragFor(c.id), ({ t, fixed }) => {
      clock.current = t;
      const j = (t - hop.current) / .7;
      return { blink: fixed ? 1 : blinkAt(t), jump: j > 0 && j < 1 ? Math.sin(j * Math.PI) : 0 };
    }, { scale: 2 });
    if (!stop) setFlat(true);
    return stop || undefined;
  }, [c?.id]);
  if (!c) return null;
  if (flat) return <img className="char3d" src={`/c/${c.id}-a.webp`} alt="" />;
  return <canvas key={c.id} ref={ref} className="char3d" onClick={() => { hop.current = clock.current; }} aria-hidden="true" />;
}
