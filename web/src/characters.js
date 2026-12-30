// ELU's people. An avatar is saved as 'c:<id>'.
export { PEOPLE } from '../../server/src/avatars.js';
import { PEOPLE } from '../../server/src/avatars.js';
export const character = (avatar) => PEOPLE.find((p) => avatar === `c:${p.id}`);
