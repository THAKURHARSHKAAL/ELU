// One audio context for the music and the small sounds. It sleeps while the app is in the background.
let ctx = null;
const heard = new Set();
/** Hear when sound can play (true) and when it can't (false). */
export const onAudio = (fn) => { heard.add(fn); };
export function audio() {
  if (ctx) return ctx;
  try { ctx = new AudioContext(); } catch { return null; }
  ctx.addEventListener('statechange', () => heard.forEach((fn) => fn(ctx.state === 'running')));
  return ctx;
}
export function wake() { if (document.hidden) return; const x = audio(); if (x && x.state !== 'running') x.resume().catch(() => {}); }
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend().catch(() => {}); else if (ctx) wake(); });
