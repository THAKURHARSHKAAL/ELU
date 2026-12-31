// Recent searches stay on this phone. Each account has its own list.
const key = (id) => `elu-searches-${id}`;
export const recall = (id) => { try { const l = JSON.parse(localStorage.getItem(key(id))); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const save = (id, list) => { if (list.length) localStorage.setItem(key(id), JSON.stringify(list)); else localStorage.removeItem(key(id)); return list; };
export const remember = (id, q) => save(id, [q, ...recall(id).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8));
export const forget = (id, q) => save(id, q === undefined ? [] : recall(id).filter((x) => x !== q));
// The star of the week, for the next opening. A week-old star isn't one any more.
const STAR = 'elu-star';
export const keepStar = (u) => { if (u) localStorage.setItem(STAR, JSON.stringify({ at: Date.now(), u: { id: u.id, name: u.name, avatar: u.avatar, frame: u.frame } })); else localStorage.removeItem(STAR); };
export const lastStar = () => { try { const { at, u } = JSON.parse(localStorage.getItem(STAR)); return Date.now() - at < 7 * 864e5 ? u : null; } catch { return null; } };
