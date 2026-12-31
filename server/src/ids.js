import { randomInt } from 'node:crypto';

// Numbers only, so an ID can be read out loud and typed on a number pad.
export const HASH_LENGTH = 8;
/** A new random hash ID such as 48291057. It says nothing about when someone joined or how many people there are. */
export const newHashId = () => String(randomInt(10 ** (HASH_LENGTH - 1), 10 ** HASH_LENGTH));
/** What people type: "#4829 1057" and "48291057" are the same ID. */
export const cleanId = (text) => String(text ?? '').replace(/[#\s-]/g, '').toUpperCase();
