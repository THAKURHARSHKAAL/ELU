import { randomInt } from 'node:crypto';

// No 0/O, 1/I/L: an ID has to survive being read out loud or typed from a screenshot.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const HASH_LENGTH = 8;
/** A new random hash ID such as K7M2P9XQ. It says nothing about when someone joined or how many people there are. */
export const newHashId = () => Array.from({ length: HASH_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('');
/** What people type: "#k7m2 p9xq" and "K7M2-P9XQ" are the same ID. */
export const cleanId = (text) => String(text ?? '').replace(/[#\s-]/g, '').toUpperCase();
