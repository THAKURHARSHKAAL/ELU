import { LOOP } from './characters.js';

/** 1 = eyes open, 0 = shut. Blinks once per dance loop. */
export const blinkAt = (t) => Math.min(1, Math.abs((t % LOOP) - LOOP * 0.82) / 0.13);
