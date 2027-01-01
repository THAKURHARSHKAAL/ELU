import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { config, economy } from './config.js';
import { one, run, tx, AppError } from './db.js';
import { move } from './wallet.js';
import { getUser } from './auth.js';
import { addVip, give, putInBag } from './items.js';

const { keyId, keySecret, webhookSecret } = config.razorpay;
export const payProvider = keyId ? 'razorpay' : config.devMode ? 'test' : null;

const signedBy = (secret, data, signature) => {
  const want = createHmac('sha256', secret).update(data).digest('hex');
  return typeof signature === 'string' && signature.length === want.length && timingSafeEqual(Buffer.from(signature), Buffer.from(want));
};

async function razorpay(method, path, body) {
  let res;
  try {
    res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    });
  } catch { throw new AppError('Payments are not responding. Please try again', 502); }
  if (!res.ok) {
    console.error('Razorpay', method, path, res.status, await res.text());
    throw new AppError('Payments are not responding. Please try again', 502);
  }
  return res.json();
}

export async function checkout(user, packId) {
  const pack = economy.packs.find((p) => p.id === packId);
  if (!pack) throw new AppError('Unknown pack');
  if (!payProvider) throw new AppError('Payments are not set up yet', 503);
  const id = randomUUID();
  const ref = payProvider === 'test' ? `test_${id}`
    : (await razorpay('POST', '/orders', { amount: pack.price, currency: economy.currency, receipt: id, payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 12, refund_speed: 'normal' } } })).id;
  run('INSERT INTO orders (id, user_id, pack_id, diamonds, price, currency, provider, provider_ref, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, user.id, pack.id, pack.diamonds, pack.price, economy.currency, payProvider, ref, Date.now());
  if (payProvider === 'test') { completeOrder(ref, pack.price, economy.currency); return { done: true }; }
  return { razorpay: { key: keyId, order_id: ref, amount: pack.price, currency: economy.currency, name: 'ELU', description: `${pack.diamonds} diamonds` } };
}

/** Called by the app right after paying, so diamonds show up at once. The webhook covers closed apps and slow banks. */
export async function confirmPayment(user, { orderId, paymentId, signature }) {
  const o = one('SELECT * FROM orders WHERE provider_ref = ? AND user_id = ?', orderId, user.id);
  if (!o || !signedBy(keySecret, `${orderId}|${paymentId}`, signature)) throw new AppError('We couldn’t confirm this payment');
  const p = await razorpay('GET', `/payments/${encodeURIComponent(paymentId)}`);
  if (p.order_id === orderId && p.status === 'captured') completeOrder(orderId, p.amount, p.currency);
  return { paid: one('SELECT status FROM orders WHERE id = ?', o.id).status === 'paid' };
}

/** Safe to call more than once for the same order: only the first call credits. */
const completeOrder = (ref, amount, currency) => tx(() => {
  const o = one("SELECT * FROM orders WHERE provider_ref = ? AND status = 'pending'", ref);
  if (!o) return;
  if (o.price !== amount || o.currency !== currency) { console.error('Payment amount mismatch', ref, amount, currency); return; }
  run("UPDATE orders SET status = 'paid' WHERE id = ?", o.id);
  move(o.user_id, 'diamonds', o.diamonds, 'purchase', `${o.diamonds} diamonds`);
  if (one("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status IN ('paid', 'refunded')", o.user_id).n > 1) return;
  const f = economy.first;
  addVip(getUser(o.user_id), 1, f.vipDays * 864e5);
  for (const x of f.items) give(o.user_id, x, f.days);
  for (const [x, n] of Object.entries(f.gifts)) putInBag(o.user_id, x, n);
});

/** Full refund or chargeback: take back what is still unspent. */
const reverseOrder = (ref) => tx(() => {
  const o = one("SELECT * FROM orders WHERE provider_ref = ? AND status IN ('paid', 'pending')", ref);
  if (!o) return;
  run("UPDATE orders SET status = 'refunded' WHERE id = ?", o.id);
  const take = o.status === 'paid' ? Math.min(getUser(o.user_id).diamonds, o.diamonds) : 0;
  if (take) move(o.user_id, 'diamonds', -take, 'refund', 'Purchase refunded');
});

export function razorpayWebhook(req, res) {
  if (!webhookSecret) return res.sendStatus(404);
  if (!Buffer.isBuffer(req.body) || !signedBy(webhookSecret, req.body, req.headers['x-razorpay-signature'])) return res.sendStatus(400);
  const event = JSON.parse(req.body), p = event.payload?.payment?.entity;
  if (p?.order_id) {
    if (event.event === 'payment.captured') completeOrder(p.order_id, p.amount, p.currency);
    else if (event.event === 'payment.dispute.created' || (event.event === 'refund.processed' && p.amount_refunded >= p.amount)) reverseOrder(p.order_id);
  }
  res.json({ received: true });
}
