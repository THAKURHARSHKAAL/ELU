import { useEffect, useRef, useState } from 'react';
import { character } from './characters.js';

function Live({ ids, intro, onReady, picture, className, tap }) {
  const ref = useRef(null), run = useRef(null), [ready, setReady] = useState(false), key = ids.join();
  useEffect(() => {
    let gone = false;
    setReady(false);
    import('./person3d.js').then(({ show }) => { if (!gone) return show(ref.current, ids, { intro, onLost: () => !gone && setReady(false), onReady: () => { if (!gone) { setReady(true); onReady?.(); } } }).then((x) => { if (gone) x.stop(); else run.current = x; }); })
      .catch((e) => console.warn('No 3D here, showing a picture instead', e?.message));
    return () => { gone = true; run.current?.stop(); run.current = null; };
  }, [key, intro]); // eslint-disable-line
  // The picture stays until the live person is ready, and for good on phones that can't draw 3D.
  return <span ref={ref} className={`person ${className} ${ready ? 'ready' : ''}`} onClick={tap ? () => run.current?.wave() : undefined} aria-hidden="true"><img src={picture} alt="" draggable="false" /></span>;
}
/** One of ELU's people, live. Tap and they wave. Use one per screen; lists use the small pictures. */
export function Person3D({ avatar }) {
  const c = character(avatar);
  return c ? <Live ids={[c.id]} picture={`/c/${c.id}-a.webp`} className="solo" tap /> : null;
}
/** The two who welcome you on the login page and in the opening. */
export const HOSTS = ['meera', 'kabir'];
export const Host = ({ intro = false, onReady }) => <Live ids={HOSTS} picture="/c/hosts.webp" intro={intro} onReady={onReady} className={intro ? 'hosts intro' : 'hosts'} />;
