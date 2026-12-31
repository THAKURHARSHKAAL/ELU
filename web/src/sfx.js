// Small sounds made on the phone, so there are no files to load. One switch in Settings turns them off, with the vibration.
import { audio, wake } from './audio.js';

const KEY = 'elu-quiet';
let ctx;
export const soundOn = () => { try { return localStorage.getItem(KEY) !== '1'; } catch { return true; } };
export const setSound = (on) => { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '1'); };

function tone(at, from, to, len, vol = 0.12, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
let hiss;
function noise(at, len, freq, vol = 0.18) {
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  s.buffer = hiss; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq / 3, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(ctx.destination); s.start(t); s.stop(t + len);
}
const SOUNDS = {
  slice: (n) => { noise(0, 0.13, 3200); tone(0.02, 420 + n * 70, 180 + n * 40, 0.12, 0.1, 'triangle'); },
  combo: (n) => { for (let i = 0; i < 3; i++) tone(i * 0.06, 520 + n * 60 + i * 130, 560 + n * 60 + i * 130, 0.14, 0.09); },
  thunder: () => { noise(0, 0.5, 500, 0.4); tone(0, 130, 45, 0.45, 0.2, 'sawtooth'); },
  pop: (n) => { tone(0, 380 + n * 90, 760 + n * 120, 0.1, 0.13); },
  no: () => tone(0, 220, 150, 0.14, 0.1, 'triangle'),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(i * 0.1, f, f, 0.26, 0.11)),
  gift: () => { [784, 988, 1319].forEach((f, i) => tone(i * 0.08, f, f, 0.3, 0.09)); noise(0, 0.25, 6000, 0.05); },
  tap: () => { tone(0, 1500, 900, 0.045, 0.05, 'triangle'); },
  toggle: () => { tone(0, 700, 1050, 0.06, 0.06, 'triangle'); },
  login: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(i * 0.075, f, f, 0.32, 0.09, 'triangle')); noise(0.3, 0.4, 7000, 0.04); },
  boing: (n) => { tone(0, 240 + n * 60, 620 + n * 80, 0.16, 0.12); tone(0.14, 620 + n * 80, 330 + n * 60, 0.16, 0.08); },
  msg: () => { tone(0, 880, 880, 0.09, 0.07); tone(0.09, 1175, 1175, 0.16, 0.07); },
  coin: () => { tone(0, 988, 988, 0.08, 0.08, 'square'); tone(0.08, 1319, 1319, 0.3, 0.06, 'square'); },
  dice: () => { for (let i = 0; i < 5; i++) noise(i * 0.055, 0.04, 1500 + (i % 3) * 700, 0.22); },
  hop: (n) => { tone(0, 420 + n * 40, 640 + n * 40, 0.09, 0.1); },
  card: () => noise(0, 0.09, 4200, 0.16),
  clack: () => { noise(0, 0.04, 1800, 0.35); tone(0, 520, 300, 0.05, 0.12, 'triangle'); },
  turn: () => { tone(0, 660, 660, 0.1, 0.07); tone(0.11, 880, 880, 0.16, 0.07); },
  reel: () => { for (let i = 0; i < 9; i++) tone(i * 0.095, 500 + (i % 3) * 140, 460 + (i % 3) * 140, 0.05, 0.06, 'square'); },
  lose: () => [440, 392, 330].forEach((f, i) => tone(i * 0.14, f, f * 0.97, 0.24, 0.08, 'triangle')),
  enter: () => { tone(0, 330, 880, 0.35, 0.07); tone(0.2, 880, 1320, 0.3, 0.05); },
};
const BUZZ = { slice: 12, combo: [12, 30, 20], dice: 18, boing: 10, thunder: [60, 40, 90], win: [20, 40, 20, 40, 40], gift: 25 };
export function play(name, n = 0) {
  if (!soundOn()) return;
  try {
    ctx = audio();
    if (!ctx) return;
    wake();
    SOUNDS[name](n);
    if (BUZZ[name] && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(BUZZ[name]);
  } catch { /* no sound on this device */ }
}

// A soft click for every button and link. Buttons with their own sound have data-sfx.
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('button, a, summary, select, label.check, [role=button]');
  if (!el || el.disabled || !e.isTrusted) return;
  const own = el.closest('[data-sfx]')?.dataset.sfx;
  if (own !== 'none') play(own || (el.hasAttribute('aria-pressed') || el.matches('label.check') ? 'toggle' : 'tap'));
}, true);
