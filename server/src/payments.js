import Stripe from 'stripe';
import { randomUUID } from 'node:crypto';
import { config, economy } from './config.js';
import { one, run, tx, AppError } from './db.js';
import { move } from './wallet.js';
import { getUser } from './auth.js';

const stripe = config.stripe.key ? new Stripe(config.stripe.key) : null;
export const payProvider = stripe ? 'stripe' : config.devMode ? 'test' : null;

export async function checkout(user, packId) {
  const pack = economy.packs.find((p) => p.id === packId);
  if (!pack) throw new AppError('Unknown pack');
  if (!payProvider) throw new AppError('Payments are not set up yet', 503);
  const id = randomUUID();
  run('INSERT INTO orders (id, user_id, pack_id, diamonds, price, currency, provider, created_at) VALUES (?,?,?,?,?,?,?,?)',
    id, user.id, pack.id, pack.diamonds, pack.price, economy.currency, payProvider, Date.now());
  if (payProvider === 'test') { completeOrder(id, 'test'); return { done: true }; }
  const session = await stripe.checkout.sessions.create({
    mode: 'payment', client_reference_id: id,
    payment_intent_data: { metadata: { orderId: id } },
    line_items: [{ quantity: 1, price_data: { currency: economy.currency, unit_amount: pack.price, product_data: { name: `${pack.diamonds} ELU diamonds` } } }],
    success_url: `${config.publicUrl}/wallet?paid=1`, cancel_url: `${config.publicUrl}/wallet`,
  });
  return { url: session.url };
}

/** Safe to call more than once for the same order: only the first call credits. */
export const completeOrder = (id, ref) => tx(() => {
  const r = run("UPDATE orders SET status = 'paid', provider_ref = ? WHERE id = ? AND status = 'pending'", ref, id);
  if (!r.changes) return false;
  const o = one('SELECT * FROM orders WHERE id = ?', id);
  move(o.user_id, 'diamonds', o.diamonds, 'purchase', `${o.diamonds} diamonds`);
  return true;
});

/** Refund or chargeback: take back what is still unspent. */
export const reverseOrder = (ref) => tx(() => {
  const o = one("SELECT * FROM orders WHERE provider_ref = ? AND status = 'paid'", ref);
  if (!o) return false;
  run("UPDATE orders SET status = 'refunded' WHERE id = ?", o.id);
  const take = Math.min(getUser(o.user_id).diamonds, o.diamonds);
  if (take) move(o.user_id, 'diamonds', -take, 'refund', 'Purchase refunded');
  return true;
});

export function stripeWebhook(req, res) {
  if (!stripe) return res.sendStatus(404);
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], config.stripe.webhookSecret); } catch { return res.sendStatus(400); }
  const o = event.data.object;
  if ((event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') && o.payment_status === 'paid') {
    completeOrder(o.client_reference_id, o.payment_intent);
  } else if (event.type === 'charge.dispute.created' || (event.type === 'charge.refunded' && o.refunded)) {
    reverseOrder(o.payment_intent);
  }
  res.json({ received: true });
}
