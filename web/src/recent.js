// Recent searches stay on this phone. Each account has its own list.
const key = (id) => `elu-searches-${id}`;
export const recall = (id) => { try { const l = JSON.parse(localStorage.getItem(key(id))); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const save = (id, list) => { if (list.length) localStorage.setItem(key(id), JSON.stringify(list)); else localStorage.removeItem(key(id)); return list; };
export const remember = (id, q) => save(id, [q, ...recall(id).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8));
export const forget = (id, q) => save(id, q === undefined ? [] : recall(id).filter((x) => x !== q));
