import { useState } from 'react';
import { character } from './characters.js';

/** One of ELU's cartoon characters, head to toe. Tap and they hop. */
export function Person({ avatar }) {
  const c = character(avatar), [hop, setHop] = useState(0);
  return c ? <span className="person" onClick={() => setHop(hop + 1)} aria-hidden="true"><img key={hop} className={hop ? 'hop' : ''} src={`/c/${c.id}-full.webp`} alt="" draggable="false" /></span> : null;
}
