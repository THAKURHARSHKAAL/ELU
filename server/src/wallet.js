import { one, run, tx, AppError } from './db.js';
import { economy, today } from './config.js';

const LABEL = { diamonds: 'diamonds', beans: 'beans', coins: 'coins', stock: 'seller stock' };

/** The only place balances change. Every change writes a ledger row in the same transaction. */
export function move(userId, currency, delta, kind, note = '') {
  if (!LABEL[currency] || !Number.isSafeInteger(delta)) throw new Error('bad wallet move');
  return tx(() => {
    const u = one(`SELECT ${currency} AS bal FROM users WHERE id = ?`, userId);
    if (!u) throw new AppError('User not found', 404);
    const balance = u.bal + delta;
    if (balance < 0) throw new AppError(`Not enough ${LABEL[currency]}`, 402);
    run(`UPDATE users SET ${currency} = ? WHERE id = ?`, balance, userId);
    run('INSERT INTO ledger (user_id, currency, delta, balance, kind, note, created_at) VALUES (?,?,?,?,?,?,?)',
      userId, currency, delta, balance, kind, note, Date.now());
    return balance;
  });
}

export function sendGift(fromId, toId, giftId, qty, roomId = null) {
  const gift = economy.gifts.find((g) => g.id === giftId);
  if (!gift) throw new AppError('Unknown gift');
  if (fromId === toId) throw new AppError('You can’t send a gift to yourself');
  const cost = gift.price * qty;
  return tx(() => {
    const note = `${gift.name} ×${qty}`;
    move(fromId, 'diamonds', -cost, 'gift_sent', note);
    move(toId, 'beans', Math.floor(cost * economy.giftShare), 'gift_received', note);
    run('INSERT INTO gifts (from_id, to_id, room_id, cost, gift, qty, created_at) VALUES (?,?,?,?,?,?,?)', fromId, toId, roomId, cost, gift.id, qty, Date.now());
    run('UPDATE users SET gift_sent = gift_sent + ? WHERE id = ?', cost, fromId);
    return { gift, qty, cost };
  });
}

export const exchange = (userId, beans) => tx(() => {
  const diamonds = Math.floor(beans / economy.beansPerDiamond);
  if (diamonds < 1) throw new AppError(`Exchange at least ${economy.beansPerDiamond} beans`);
  move(userId, 'beans', -diamonds * economy.beansPerDiamond, 'exchange', 'Beans to diamonds');
  move(userId, 'diamonds', diamonds, 'exchange', 'Beans to diamonds');
  return diamonds;
});

export const requestWithdrawal = (userId, beans, method, account) => tx(() => {
  if (beans < economy.minWithdrawBeans) throw new AppError(`Minimum withdrawal is ${economy.minWithdrawBeans} beans`);
  move(userId, 'beans', -beans, 'withdraw', `Withdrawal by ${method}`);
  run('INSERT INTO withdrawals (user_id, beans, paise, method, account, created_at) VALUES (?,?,?,?,?,?)',
    userId, beans, Math.floor(beans * economy.paisePerBean), method, account, Date.now());
});

export const settleWithdrawal = (id, status) => tx(() => {
  const w = one('SELECT * FROM withdrawals WHERE id = ?', id);
  if (!w || w.status !== 'pending') throw new AppError('This withdrawal is already settled', 409);
  run('UPDATE withdrawals SET status = ? WHERE id = ?', status, id);
  if (status === 'rejected') move(w.user_id, 'beans', w.beans, 'withdraw_refund', 'Withdrawal rejected');
  return w;
});

/** A seller hands diamonds from their stock to a customer who paid them directly. */
export const sellerTransfer = (seller, target, diamonds) => tx(() => {
  if (seller.role !== 'seller') throw new AppError('Only approved sellers can do this', 403);
  if (seller.id === target.id) throw new AppError('Choose another user');
  move(seller.id, 'stock', -diamonds, 'seller_out', `To ${target.name} (${target.elu_id})`);
  move(target.id, 'diamonds', diamonds, 'seller_in', `From seller ${seller.name}`);
});

export const claimDaily = (userId) => tx(() => {
  const day = today();
  const r = run('UPDATE users SET last_daily = ? WHERE id = ? AND last_daily IS NOT ?', day, userId, day);
  if (!r.changes) throw new AppError('Already claimed today. Come back tomorrow');
  return move(userId, 'coins', economy.dailyCoins, 'daily', 'Daily reward');
});

export const buyItem = (userId, itemId) => tx(() => {
  const item = economy.store.find((i) => i.id === itemId);
  if (!item) throw new AppError('Unknown item');
  if (item.kind === 'frame' && one('SELECT 1 FROM owned_items WHERE user_id = ? AND item_id = ?', userId, itemId)) {
    throw new AppError('You already own this');
  }
  if (item.kind === 'verified' && one('SELECT verify_blocked AS b FROM users WHERE id = ?', userId).b) throw new AppError('The ELU team removed your badge, so you can’t buy it again', 403);
  move(userId, 'diamonds', -item.price, 'store', item.name);
  if (item.kind === 'vip') {
    run('UPDATE users SET vip_until = MAX(vip_until, ?) + ? WHERE id = ?', Date.now(), item.days * 864e5, userId);
  } else if (item.kind === 'verified') {
    run('UPDATE users SET verified_until = MAX(verified_until, ?) + ? WHERE id = ?', Date.now(), item.days * 864e5, userId);
  } else {
    run('INSERT INTO owned_items VALUES (?,?)', userId, itemId);
    run('UPDATE users SET frame = ? WHERE id = ?', itemId, userId);
  }
});
