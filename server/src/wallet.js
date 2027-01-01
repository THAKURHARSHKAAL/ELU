import { one, run, tx, AppError } from './db.js';
import { economy, today, coinsFor } from './config.js';
import { svipOf } from './ranks.js';
import { takeFromBag } from './items.js';

let onSvip = () => {};
/** Called when someone reaches a new SVIP level. */
export const whenSvip = (fn) => { onSvip = fn; };
const BOUGHT = ['purchase', 'seller_in', 'refund'];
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
    if (currency === 'diamonds' && BOUGHT.includes(kind)) {
      const old = one('SELECT recharged AS n FROM users WHERE id = ?', userId).n, now = Math.max(0, old + delta);
      run('UPDATE users SET recharged = ? WHERE id = ?', now, userId);
      if (svipOf(now) > svipOf(old)) onSvip(userId, svipOf(now));
    }
    return balance;
  });
}

export function sendGift(fromId, toId, giftId, qty, roomId = null) {
  const gift = economy.gifts.find((g) => g.id === giftId);
  if (!gift) throw new AppError('Unknown gift');
  if (gift.off) throw new AppError('This gift isn’t available right now');
  const cost = gift.price * qty;
  return tx(() => {
    const note = `${gift.name} ×${qty}`;
    // A gift to yourself pays beans like any other, but never counts for rankings, levels, room heat or PK.
    if (fromId === toId) {
      move(fromId, 'diamonds', -cost, 'gift_self', note);
      move(toId, 'beans', Math.floor(cost * economy.giftShare), 'gift_self', note);
      return { gift, qty, cost };
    }
    move(fromId, 'diamonds', -cost, 'gift_sent', note);
    move(toId, 'beans', Math.floor(cost * economy.giftShare), 'gift_received', note);
    run('INSERT INTO gifts (from_id, to_id, room_id, cost, gift, qty, created_at) VALUES (?,?,?,?,?,?,?)', fromId, toId, roomId, cost, gift.id, qty, Date.now());
    run('UPDATE users SET gift_sent = gift_sent + ? WHERE id = ?', cost, fromId); run('UPDATE users SET gift_got = gift_got + ? WHERE id = ?', cost, toId);
    payAgency(fromId, toId, Math.floor(cost * economy.giftShare));
    return { gift, qty, cost };
  });
}

/** A free gift from the bag. Nobody paid for it, so it brings no beans, levels or ranking points. */
export function sendFree(fromId, toIds, giftId, qty) {
  const gift = economy.free.find((g) => g.id === giftId);
  if (!gift) throw new AppError('Unknown gift');
  return tx(() => {
    if (!takeFromBag(fromId, giftId, qty * toIds.length)) throw new AppError('You don’t have that many in your bag', 402);
    return { gift, qty, cost: 0 };
  });
}

/** ELU's own bonus for the host's agency, and for the person who brought that agency. Parts of a bean are kept until they make a whole one. */
function payAgency(fromId, hostId, beans) {
  const a = one("SELECT a.* FROM agency_hosts h JOIN agencies a ON a.id = h.agency_id WHERE h.user_id = ? AND h.status = 'host' AND a.status = 'open'", hostId);
  if (!a || a.owner_id === fromId) return;
  const due = a.due + beans * economy.agency.share, bdDue = a.bd_id && a.bd_id !== fromId ? a.bd_due + beans * economy.agency.bd : a.bd_due;
  run('UPDATE agencies SET due = ?, bd_due = ? WHERE id = ?', due % 100, bdDue % 100, a.id);
  if (due >= 100) move(a.owner_id, 'beans', Math.floor(due / 100), 'agency', a.name);
  if (bdDue >= 100) move(a.bd_id, 'beans', Math.floor(bdDue / 100), 'agency_bd', a.name);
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
  move(seller.id, 'stock', -diamonds, 'seller_out', `To ${target.name} (#${target.hash_id})`);
  move(target.id, 'diamonds', diamonds, 'seller_in', `From seller ${seller.name}`);
});

export const claimDaily = (userId) => tx(() => {
  const day = today();
  const r = run('UPDATE users SET last_daily = ? WHERE id = ? AND last_daily IS NOT ?', day, userId, day);
  if (!r.changes) throw new AppError('Already claimed today. Come back tomorrow');
  return move(userId, 'coins', coinsFor(day), 'daily', 'Daily reward');
});

/** Free coins spent on extras inside a game. They never change what anyone can win. */
export const spendInGame = (userId, coins, note) => move(userId, 'coins', -coins, 'game_extra', note);
