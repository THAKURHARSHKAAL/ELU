import { one, run, tx, AppError } from './db.js';
import { itemOf } from './catalog.js';
import { addVip, give, idOwner, owns, vipLevel, WEAR } from './items.js';
import { getUser } from './auth.js';
import { move } from './wallet.js';

const lasts = (days) => (days ? `${days} days` : 'for good');
/** Buys something for yourself, or for a friend. `price` is what the app showed; a different price is refused. */
export const buyItem = (userId, { id, days, price, toId = userId }) => tx(() => {
  const item = itemOf(id), plan = item?.plans && (days === undefined ? item.plans[0] : item.plans.find((p) => p.days === days));
  if (!item) throw new AppError('Unknown item');
  if (item.off) throw new AppError('This isn’t on sale right now');
  if (!plan) throw new AppError(item.plans ? 'Pick how long you want it' : 'This can’t be bought on its own');
  if (price !== undefined && price !== plan.price) throw new AppError('The price has changed. Open the store again to see it', 409);
  const to = getUser(toId), mine = toId === userId, them = mine ? 'You' : to?.name;
  if (!to || to.deleted || to.banned || !to.onboarded) throw new AppError('User not found', 404);
  if (item.kind === 'verified') {
    if (!mine) throw new AppError('The verified badge can’t be a gift');
    if (to.verify_blocked) throw new AppError('The ELU team removed your badge, so you can’t buy it again', 403);
  }
  if (one('SELECT 1 FROM owned_items WHERE user_id = ? AND item_id = ? AND until = 0', toId, id)) throw new AppError(mine ? 'You already own this' : `${them} already has this`);
  if (item.kind === 'id') { const o = idOwner(id); if (o && o.id !== toId) throw new AppError('Someone else has this ID now', 409); }
  move(userId, 'diamonds', -plan.price, 'store', `${item.name}, ${lasts(plan.days)}${mine ? '' : `, for ${to.name}`}`);
  if (item.kind === 'verified') run('UPDATE users SET verified_until = MAX(verified_until, ?) + ? WHERE id = ?', Date.now(), plan.days * 864e5, toId);
  else if (item.kind === 'vip') {
    addVip(to, item.level, plan.days * 864e5);
    // Put on what comes with it, unless they chose something else to wear.
    const now = getUser(toId);
    if (vipLevel(now) === item.level) for (const [kind, x] of Object.entries({ frame: `frame-vip${item.level}`, entry: { 2: 'entry-regal', 3: 'entry-nova', 4: 'entry-vip4', 5: 'entry-vip5' }[item.level], bubble: item.level > 3 ? `bubble-vip${item.level}` : item.level > 1 && 'bubble-gold' })) {
      if (x && owns(now, x) && (!now[kind] || !owns(now, now[kind]) || itemOf(now[kind]).vip)) wear(toId, kind, x);
    }
  } else {
    give(toId, id, plan.days);
    if (mine) for (const x of item.items || [id]) if (WEAR[itemOf(x).kind]) wear(toId, itemOf(x).kind, x);
  }
  return { item, plan, to };
});

/** Wears an item, or takes it off with id null. */
export function wear(userId, kind, id) {
  const col = WEAR[kind];
  if (!col) throw new AppError('You can’t wear this');
  if (id && (itemOf(id)?.kind !== kind || !owns(getUser(userId), id))) throw new AppError('You don’t own this');
  run(`UPDATE users SET ${col} = ? WHERE id = ?`, id, userId);
}
