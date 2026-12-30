// Also runs in the app, so nothing here may need the server.
/** A repeatable stream of numbers from 0 to 1. The same seed gives the same game on the phone and the server. */
export function seeded(a) {
  a >>>= 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
