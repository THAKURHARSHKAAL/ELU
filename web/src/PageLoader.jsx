import { useEffect, useRef, useState } from 'react';

const MS = 2000;
/** ELU hops for two seconds while a page gets ready behind it. Tap to close it sooner. */
export function PageLoader({ path, off }) {
  const [on, setOn] = useState(false), seen = useRef(path);
  useEffect(() => {
    if (seen.current === path) return;
    seen.current = path;
    if (off) return;
    setOn(true);
    const t = setTimeout(() => setOn(false), MS);
    return () => clearTimeout(t);
  }, [path, off]);
  return on && !off ? <button className="pload" onClick={() => setOn(false)} aria-label="Loading">
    <span className="pload-card"><img src="/mascot.png" alt="" /><i className="pload-bar"><i /></i><b>Loading…</b></span></button> : null;
}
