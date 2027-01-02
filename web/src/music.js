// ELU's own music, played by the phone itself: no song files, nothing to license. Every phone in a room works out
// the same notes from the same start time, so the room hears the same bar.
import { audio, onAudio } from './audio.js';

const Hz = (m) => 440 * 2 ** ((m - 69) / 12);
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], PENTA = [0, 2, 4, 7, 9], BHAIRAV = [0, 1, 4, 5, 7, 8, 11], KAFI = [0, 2, 3, 5, 7, 9, 10];
// Chords are semitones above the root, one per bar. Drums are 16 steps per bar: x plays, o plays softly.
const SONGS = {
  home: { bpm: 100, root: 60, scale: PENTA, chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], k: 'x.....x.x.......', c: '....x.......x...', h: '..o...o...o...oo', bass: 'x.....x.x...x...', keys: 'x..x..x...x..x..', lead: 'bell', busy: 0.42, seed: 7, wet: 0.3 },
  game: { bpm: 118, root: 62, scale: PENTA, chords: [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14]], k: 'x...x...x...x...', c: '....x.......x..o', h: '..x...x...x...x.', bass: 'x..x..x.x..x..x.', keys: '..x...x...x...x.', lead: 'pluck', busy: 0.55, seed: 21, wet: 0.18 },
  lofi: { bpm: 76, swing: 0.16, root: 57, scale: MINOR, chords: [[0, 3, 7, 10, 14], [5, 8, 12, 15], [10, 14, 17, 21], [3, 7, 10, 14]], k: 'x......x..x.....', s: '....x.......x...', h: 'x.o.x.o.x.o.x.oo', bass: 'x......x..x.....', pad: 0.5, keys: 'x.........x.....', lead: 'soft', busy: 0.3, seed: 3, wet: 0.35 },
  party: { bpm: 124, root: 57, scale: MINOR, chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', bass: '..x.x.x...x.x.x.', pad: 0.45, keys: 'x..x..x.x..x..x.', lead: 'saw', busy: 0.5, seed: 11, wet: 0.22, pump: true },
  romance: { bpm: 72, root: 60, scale: MAJOR, chords: [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 11, 14, 17]], k: 'x.........o.....', h: '....o.......o...', bass: 'x.......x.......', pad: 0.7, keys: 'x.x.x.x.x.x.x.x.', arp: true, lead: 'flute', busy: 0.28, seed: 5, wet: 0.45 },
  desi: { bpm: 96, root: 60, scale: KAFI, drone: true, chords: [[0, 7, 12], [0, 7, 12], [5, 9, 12], [0, 7, 10]], ge: 'x.....x...x.....', na: '..x.x...x..xx.x.', h: 'x...x...x...x...', c: '........x.......', bass: 'x.....x...x.....', pad: 0.25, lead: 'sitar', busy: 0.55, seed: 17, wet: 0.3 },
  festival: { bpm: 132, swing: 0.14, root: 62, scale: PENTA, chords: [[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14]], ge: 'x..x..x.x..x..x.', na: '..x..x..x.x..xx.', c: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x..x..x.x..x..x.', keys: '..x...x...x...x.', lead: 'reed', busy: 0.6, seed: 29, wet: 0.2 },
  arabic: { bpm: 92, root: 62, scale: BHAIRAV, drone: true, chords: [[0, 4, 7], [0, 4, 7], [1, 5, 8], [0, 4, 7]], ge: 'x.....x.x.......', na: '..x.x.....x.x.xo', h: 'o.o.o.o.o.o.o.o.', bass: 'x.....x.x.......', pad: 0.35, lead: 'reed', busy: 0.5, seed: 31, wet: 0.38 },
  calm: { bpm: 58, root: 55, scale: PENTA, chords: [[0, 7, 11, 16], [5, 12, 16, 21], [9, 12, 19, 23], [7, 14, 17, 21]], bass: 'x...............', pad: 1, keys: 'x...x...x...x...', arp: true, lead: 'bell', busy: 0.18, seed: 41, wet: 0.6 },
  retro: { bpm: 136, root: 60, scale: MAJOR, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', keys: 'xxxxxxxxxxxxxxxx', arp: true, chip: true, lead: 'chip', busy: 0.6, seed: 13, wet: 0.08 },
};
const LAST = 32; // bars before the song starts again

/** The tune: a short idea, repeated, answered and changed, leaning on the chord on strong beats. */
const tunes = {};
function tune(id) {
  if (tunes[id]) return tunes[id];
  const s = SONGS[id], r = rng(s.seed), n = s.scale.length, at = (d) => s.scale[((d % n) + n) % n] + 12 * Math.floor(d / n);
  const idea = () => { let d = Math.floor(r() * n); return Array.from({ length: 32 }, (_, i) => { const strong = i % 8 === 0, on = strong ? r() < 0.85 : i % 2 === 0 ? r() < s.busy : r() < s.busy * 0.18; if (!on) return null; d += [-2, -1, -1, 0, 1, 1, 2, 3][Math.floor(r() * 8)]; if (d > n + 2) d -= 3; if (d < -2) d += 3; return d; }); };
  const a = idea(), b = idea(), out = [];
  for (let bar = 0; bar < LAST; bar++) {
    const src = [a, a, b, a][(bar >> 1) % 4], off = (bar % 2) * 16, chord = s.chords[bar % s.chords.length].map((x) => x % 12);
    out.push(Array.from({ length: 16 }, (_, i) => {
      const d = src[off + i]; if (d === null) return null;
      let p = at(d);
      if (i % 8 === 0) p = [0, 1, -1, 2, -2, 3, -3].map((q) => p + q).find((x) => chord.includes(((x % 12) + 12) % 12)) ?? p;
      let len = 1; while (i + len < 16 && src[off + i + len] === null && len < 6) len++;
      return { p, len };
    }));
  }
  return tunes[id] = out;
}
const kits = new WeakMap();
/** Noise and a small room echo, made once. */
function kit(x) {
  if (kits.has(x)) return kits.get(x);
  const noise = x.createBuffer(1, x.sampleRate, x.sampleRate), hall = x.createBuffer(1, x.sampleRate * 1.2, x.sampleRate), r = rng(99);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  { const h = hall.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = (r() * 2 - 1) * (1 - i / h.length) ** 3; }
  const k = { noise, hall }; kits.set(x, k); return k;
}
/** One song on one audio context. `dry` and `wet` are where the sound goes. */
export function song(x, id, dest) {
  const s = SONGS[id], lead = tune(id), { noise, hall } = kit(x), stepLen = 60 / s.bpm / 4;
  const mix = x.createGain(), soft = x.createDynamicsCompressor(), verb = x.createConvolver(), send = x.createGain(), beat = x.createGain();
  verb.buffer = hall; send.gain.value = s.wet; mix.gain.value = 0.85;
  beat.connect(mix); beat.connect(send); send.connect(verb).connect(mix); mix.connect(soft).connect(dest);
  const env = (t, a, len, vol, to = beat) => { const g = x.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, len)); g.connect(to); return g; };
  const osc = (t, type, f, len, out, bend) => { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(bend ? f * bend : f, t); if (bend) o.frequency.exponentialRampToValueAtTime(f, t + 0.06); o.connect(out); o.start(t); o.stop(t + len + 0.05); return o; };
  const hit = (t, type, freq, len, vol, q = 0.8) => { const n = x.createBufferSource(), f = x.createBiquadFilter(); n.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q; n.connect(f).connect(env(t, 0.002, len, vol, mix)); n.start(t, (t * 7.3) % 0.6, len + 0.05); };
  const low = (freq, out, q = 0.7) => { const f = x.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q; f.connect(out); return f; };
  const drum = (t, from, to, len, vol) => { const o = x.createOscillator(), g = env(t, 0.003, len, vol, mix); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len * 0.45); o.connect(g); o.start(t); o.stop(t + len + 0.05); };
  const PLAY = {
    bell: (t, f, len) => { osc(t, 'sine', f, len + 0.7, env(t, 0.004, len + 0.7, 0.13)); osc(t, 'sine', f * 3.01, 0.25, env(t, 0.002, 0.25, 0.03)); },
    pluck: (t, f, len) => osc(t, 'triangle', f, len + 0.15, env(t, 0.004, len + 0.15, 0.2)),
    soft: (t, f, len) => osc(t, 'triangle', f, len + 0.5, low(1400, env(t, 0.03, len + 0.5, 0.17))),
    saw: (t, f, len) => { const o = low(2600, env(t, 0.008, len + 0.12, 0.09)); osc(t, 'sawtooth', f, len + 0.12, o); osc(t, 'sawtooth', f * 1.006, len + 0.12, o); },
    flute: (t, f, len) => { const o = osc(t, 'sine', f, len + 0.4, env(t, 0.07, len + 0.4, 0.17), 0.985), v = x.createOscillator(), d = x.createGain(); v.frequency.value = 5; d.gain.value = f * 0.006; v.connect(d).connect(o.frequency); v.start(t + 0.12); v.stop(t + len + 0.4); },
    sitar: (t, f, len) => { const p = x.createBiquadFilter(); p.type = 'peaking'; p.frequency.value = f * 5; p.gain.value = 14; p.Q.value = 2; p.connect(low(5200, env(t, 0.003, len + 0.55, 0.1))); osc(t, 'sawtooth', f, len + 0.55, p, 0.94); },
    reed: (t, f, len) => { const o = low(2300, env(t, 0.02, len + 0.1, 0.1), 3); osc(t, 'square', f, len + 0.1, o, 0.97); },
    chip: (t, f, len) => osc(t, 'square', f, len * 0.9, env(t, 0.002, len * 0.9, 0.07)),
  };
  /** Puts step n on the clock at time t. */
  function step(n, t0) {
    const i = n % 16, bar = Math.floor(n / 16) % LAST, part = Math.floor(bar / 8), t = t0 + (i % 2 ? (s.swing || 0) * stepLen * 2 : 0), chord = s.chords[bar % s.chords.length], fill = bar % 8 === 7 && i >= 12;
    const on = (p) => (!p || p[i] === '.' ? 0 : p[i] === 'x' ? 1 : 0.45);
    const quietDrums = part === 3 && bar % 8 < 4; // the song breathes before it comes round again
    if (!quietDrums) {
      if (on(s.k)) { drum(t, 150, 46, 0.3, 0.75 * on(s.k)); if (s.pump) { beat.gain.setValueAtTime(0.45, t); beat.gain.linearRampToValueAtTime(1, t + 0.22); } }
      if (on(s.s) || (fill && s.s && i % 2)) { hit(t, 'bandpass', 1900, 0.16, 0.34); drum(t, 210, 150, 0.1, 0.2); }
      if (on(s.c)) { hit(t, 'bandpass', 1250, 0.13, 0.4 * on(s.c), 1.4); hit(t + 0.012, 'bandpass', 1400, 0.1, 0.25 * on(s.c), 1.4); }
      if (on(s.ge) || (fill && s.ge)) drum(t, 95, 68, 0.34, 0.7);
      if (on(s.na)) { drum(t, 430, 350, 0.13, 0.3 * on(s.na)); hit(t, 'bandpass', 2600, 0.03, 0.2 * on(s.na)); }
    }
    if (on(s.h)) hit(t, 'highpass', 7800, 0.045, 0.12 * on(s.h));
    if (on(s.bass)) { const f = Hz(s.root - 24 + (chord[0] % 12)), len = stepLen * 2.4; osc(t, s.chip ? 'square' : 'triangle', f, len, low(s.chip ? 700 : 900, env(t, 0.006, len, s.chip ? 0.16 : 0.42))); }
    if (s.drone && i === 0) for (const p of [-12, -5]) osc(t, 'sawtooth', Hz(s.root + p), stepLen * 16, low(620, env(t, 0.3, stepLen * 17, 0.045)));
    if (s.pad && i === 0) for (const p of chord) for (const de of [0.997, 1.003]) osc(t, 'sawtooth', Hz(s.root + p) * de, stepLen * 16, low(1000, env(t, stepLen * 4, stepLen * 18, 0.035 * s.pad)));
    if (on(s.keys)) {
      if (s.arp) { const f = Hz(s.root + chord[(s.chip ? n : i / 2) % chord.length | 0]); if (s.chip) PLAY.chip(t, f, stepLen * 0.6); else osc(t, 'sine', f, 0.9, env(t, 0.006, 0.9, 0.11)); }
      else for (const p of chord) osc(t, 'triangle', Hz(s.root + p), 0.4, low(1700, env(t, 0.005, 0.4, 0.07)));
    }
    const note = part !== 0 || bar >= 4 ? lead[bar][i] : null; // the tune joins after four bars
    if (note) { const f = Hz(s.root + 12 + note.p), len = note.len * stepLen * 0.95; PLAY[s.lead](t, f, len); if (part === 2 && i % 4 === 0) PLAY[s.lead](t, f / 2, len); }
  }
  return { step, stepLen, stop: () => mix.disconnect() };
}

// ---- What's playing now. One song at a time. ----
let want = null, live = null, volume = 1;
/** A song file someone sent to the room. It loops, and every phone is at the same place in it. */
function startFile() {
  const el = new Audio(want.url), { at, offset = 0 } = want, me = { key: want.key, el };
  const place = () => (at ? Math.max(0, (Date.now() + offset - at) / 1000) % (el.duration || 1e9) : 0);
  el.loop = true; el.volume = 0; live = me;
  el.onloadedmetadata = () => { el.currentTime = place(); el.play().catch(() => {}); };
  el.onplaying = () => { el.onplaying = null; if (at && Math.abs(el.currentTime - place()) > 1) el.currentTime = place(); };
  me.timer = setInterval(() => { const d = volume - el.volume; el.volume = Math.min(1, Math.max(0, Math.abs(d) < 0.03 ? volume : el.volume + d * 0.3)); }, 60);
}
function start() {
  const x = audio();
  if (!want || !x || x.state !== 'running' || live) return;
  if (want.url) { startFile(); return; }
  const out = x.createGain(), s = song(x, want.id, out), past = want.at === undefined ? 0 : Math.max(0, (Date.now() + (want.offset || 0) - want.at) / 1000);
  out.gain.setValueAtTime(0.0001, x.currentTime); out.gain.linearRampToValueAtTime(volume, x.currentTime + 0.8); out.connect(x.destination);
  let n = Math.ceil(past / s.stepLen);
  const zero = x.currentTime - past + 0.05;
  const more = () => { while (zero + n * s.stepLen < x.currentTime + 0.45) { const t = zero + n * s.stepLen; if (t >= x.currentTime) s.step(n, t); n++; } };
  more(); live = { key: want.key, out, s, timer: setInterval(more, 110) };
}
function stop() {
  if (!live) return;
  if (live.el) { const { el, timer } = live; live = null; clearInterval(timer); el.onloadedmetadata = null; el.pause(); el.removeAttribute('src'); el.load(); return; }
  const { out, s, timer } = live, x = audio(); live = null; clearInterval(timer);
  out.gain.cancelScheduledValues(x.currentTime); out.gain.setTargetAtTime(0, x.currentTime, 0.12);
  setTimeout(() => { s.stop(); out.disconnect(); }, 700);
}
/** Play this, or nothing. `at` is when it began by the server's clock. Asking again for the same thing changes nothing. */
export function playMusic(next) {
  const key = next && `${next.id}:${next.at || ''}`;
  if (next && !next.url && !SONGS[next.id]) next = null;
  if ((want?.key || null) === (next ? key : null)) return;
  want = next && { ...next, key }; stop(); start();
}
export function setVolume(v) { volume = v; if (live?.out) live.out.gain.setTargetAtTime(Math.max(0.0001, v), audio().currentTime, 0.18); }
export const playing = () => live?.key || null;
// The phone lets sound start after the first touch, and stops it when the app is in the background.
onAudio((on) => { if (on) start(); else stop(); });
