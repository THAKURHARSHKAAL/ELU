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
  s.buffer = hiss; s.loop = len > 0.4; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq / 3, t + len);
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

  msg: () => { tone(0, 880, 880, 0.09, 0.07); tone(0.09, 1175, 1175, 0.16, 0.07); },
  coin: () => { tone(0, 988, 988, 0.08, 0.08, 'square'); tone(0.08, 1319, 1319, 0.3, 0.06, 'square'); },
  dice: () => { for (let i = 0; i < 5; i++) noise(i * 0.055, 0.04, 1500 + (i % 3) * 700, 0.22); },
  hop: (n) => { tone(0, 420 + n * 40, 640 + n * 40, 0.09, 0.1); },
  card: () => noise(0, 0.09, 4200, 0.16),
  clack: () => { noise(0, 0.04, 1800, 0.35); tone(0, 520, 300, 0.05, 0.12, 'triangle'); },
  turn: () => { tone(0, 660, 660, 0.1, 0.07); tone(0.11, 880, 880, 0.16, 0.07); },
  reel: () => { for (let i = 0; i < 9; i++) tone(i * 0.095, 500 + (i % 3) * 140, 460 + (i % 3) * 140, 0.05, 0.06, 'square'); },
  lose: () => [440, 392, 330].forEach((f, i) => tone(i * 0.14, f, f * 0.97, 0.24, 0.08, 'triangle')),
  // Sounds people play for the whole room.
  s_clapping: () => { for (let i = 0; i < 26; i++) { noise(i * 0.075 + Math.random() * 0.05, 0.05, 1300 + Math.random() * 1500, 0.16 + Math.random() * 0.12); } },
  s_cheer: () => { noise(0, 1.6, 1500, 0.13); noise(0.1, 1.4, 2600, 0.09); for (let i = 0; i < 7; i++) tone(0.05 + i * 0.13, 480 + Math.random() * 260, 760 + Math.random() * 380, 0.42, 0.045, 'sawtooth'); },
  s_laughing: () => { for (let i = 0; i < 7; i++) { tone(i * 0.15, 520 - i * 24, 300 - i * 12, 0.11, 0.12, 'sawtooth'); noise(i * 0.15, 0.06, 900, 0.07); } },
  s_drum: () => { for (let i = 0; i < 30; i++) noise(i * 0.045, 0.05, 420, 0.1 + i * 0.008); tone(1.4, 160, 50, 0.4, 0.3); noise(1.4, 0.45, 6000, 0.3); },
  s_boo: () => { for (const f of [150, 172, 196, 131]) tone(Math.random() * 0.1, f, f * 0.72, 1.3, 0.07, 'sawtooth'); },
  s_whistle: () => { tone(0, 1100, 2300, 0.28, 0.1); tone(0.34, 1300, 2500, 0.16, 0.1); tone(0.5, 2500, 1000, 0.42, 0.1); },
  s_wowed: () => { tone(0, 260, 620, 0.35, 0.12, 'triangle'); tone(0.33, 620, 230, 0.5, 0.12, 'triangle'); },
  s_shy: () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) tone(r * 0.52 + i * 0.05, 4300, 4500, 0.03, 0.05, 'square'); },
  s_horn: () => { for (const f of [392, 494, 587]) { tone(0, f, f, 0.16, 0.07, 'sawtooth'); tone(0.2, f, f, 0.55, 0.07, 'sawtooth'); } },
  s_dhol: () => { [0, 0.22, 0.33, 0.55, 0.77, 0.88, 1.1].forEach((t, i) => { tone(t, i % 3 ? 210 : 105, i % 3 ? 130 : 48, 0.2, i % 3 ? 0.2 : 0.34); noise(t, 0.05, i % 3 ? 2400 : 700, 0.2); }); },
  launch: () => { noise(0, 0.5, 300, 0.4); tone(0, 60, 260, 2.2, 0.14, 'sawtooth'); noise(0.4, 0.5, 1600, 0.3); [784, 988, 1175, 1568].forEach((f, i) => tone(2.1 + i * 0.09, f, f, 0.4, 0.09)); },
  hit: (n) => { noise(0, 0.03, 2400, 0.12 + 0.3 * n); tone(0, 900, 520, 0.035, 0.05 + 0.1 * n, 'triangle'); },
  pocket: () => { tone(0, 240, 90, 0.16, 0.2); noise(0, 0.1, 500, 0.2); },
  climb: () => { [523, 587, 659, 784, 880].forEach((f, i) => tone(i * 0.08, f, f, 0.14, 0.1)); },
  slide: () => tone(0, 900, 160, 0.6, 0.12, 'triangle'),

  enter: () => { tone(0, 330, 880, 0.35, 0.07); tone(0.2, 880, 1320, 0.3, 0.05); },
};
const BUZZ = { slice: 12, combo: [12, 30, 20], dice: 18, thunder: [60, 40, 90], win: [20, 40, 20, 40, 40], gift: 25 };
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
