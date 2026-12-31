// Gifts and store items the team adds in the admin panel. They join the lists from the code as soon as the server starts.
import { randomBytes } from 'node:crypto';
import { all, one, run, AppError } from './db.js';
import { economy } from './config.js';
import { itemOf, PREMIUM_THEMES, STORE } from './catalog.js';
import { dropMedia, useMedia } from './media.js';

export const ADD_KINDS = ['gift', 'frame', 'entry', 'bubble', 'theme', 'wall', 'seat'];
function put(x) {
  if (x.kind === 'gift') { economy.gifts.push(x); economy.gifts.sort((a, b) => a.price - b.price); return; }
  STORE.push(x);
  if (x.kind === 'theme') PREMIUM_THEMES.push(x.id.slice(6));
}
for (const x of all('SELECT item FROM added_items ORDER BY created_at, rowid')) put(JSON.parse(x.item));

/** b has been checked by the route: name, kind, prices, colours. */
export function addItem(userId, b) {
  const name = b.name.trim(), same = [...STORE, ...economy.gifts].some((x) => x.kind !== 'vip' && x.name.toLowerCase() === name.toLowerCase());
  if (same) throw new AppError('Something already has this name');
  if (all('SELECT 1 FROM added_items').length >= 300) throw new AppError('You can add up to 300 things');
  const id = `${b.kind}-x${randomBytes(5).toString('hex').replace(/-/g, '').slice(0, 10)}`, look = { a: b.a, b: b.b, icon: b.icon };
  let item;
  if (b.kind === 'gift') {
    if (!b.price) throw new AppError('Enter a price');
    if (!b.icon && !b.picture) throw new AppError('Pick an emoji or a picture');
    if (b.picture) useMedia(userId, [b.picture], ['photo']);
    item = { id, kind: 'gift', name, icon: b.icon || '🎁', price: b.price, ...(b.picture && { picture: b.picture }), added: true };
  } else {
    const plans = Object.entries(b.prices || {}).map(([d, price]) => ({ days: Number(d), price })).sort((x, y) => (x.days || 1e9) - (y.days || 1e9));
    if (!plans.length) throw new AppError('Enter at least one price');
    if (b.kind === 'wall') { if (!b.picture) throw new AppError('Pick a picture'); useMedia(userId, [b.picture], ['photo']); }
    if (b.kind === 'entry' && !b.line) throw new AppError('Write what people see when someone walks in');
    item = { id, kind: b.kind, name, ...(b.kind === 'entry' && { line: b.line }), plans, look, ...(b.kind === 'wall' && { picture: b.picture }), added: true };
  }
  run('INSERT INTO added_items (id, item, created_at) VALUES (?,?,?)', id, JSON.stringify(item), Date.now());
  put(item);
  return item;
}
/** Takes away something that was added by mistake. Once people have it, it can only be taken off sale. */
export function removeAdded(id) {
  const gift = economy.gifts.find((x) => x.id === id && x.added), item = gift || itemOf(id);
  if (!item?.added) throw new AppError('Only things added here can be removed');
  if (gift ? one('SELECT 1 FROM gifts WHERE gift = ?', id) : one('SELECT 1 FROM owned_items WHERE item_id = ?', id)) throw new AppError('People already have this. Take it off sale instead');
  const list = gift ? economy.gifts : STORE;
  list.splice(list.indexOf(item), 1);
  if (item.kind === 'theme') PREMIUM_THEMES.splice(PREMIUM_THEMES.indexOf(id.slice(6)), 1);
  if (item.picture) dropMedia([item.picture]);
  run('DELETE FROM added_items WHERE id = ?', id); run('DELETE FROM store_edits WHERE item_id = ?', id);
  return item;
}
