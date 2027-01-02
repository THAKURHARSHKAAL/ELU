import { createHmac, createSign, randomUUID, timingSafeEqual } from 'node:crypto';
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
  run('INSERT INTO orders (id, user_id, pack_id, coins, price, currency, provider, provider_ref, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, user.id, pack.id, pack.coins, pack.price, economy.currency, payProvider, ref, Date.now());
  if (payProvider === 'test') { completeOrder(ref, pack.price, economy.currency); return { done: true }; }
  return { razorpay: { key: keyId, order_id: ref, amount: pack.price, currency: economy.currency, name: 'ELU', description: `${pack.coins} coins` } };
}

/** Called by the app right after paying, so coins show up at once. The webhook covers closed apps and slow banks. */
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
  move(o.user_id, 'coins', o.coins, 'purchase', `${o.coins} coins`);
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
  const take = o.status === 'paid' ? Math.min(getUser(o.user_id).coins, o.coins) : 0;
  if (take) move(o.user_id, 'coins', -take, 'refund', 'Purchase refunded');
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

// ---- Google Play. The app pays through Google, and the server asks Google itself whether that is true. ----
const { package: pkg, account } = config.play;
export const playReady = !!account;
/** Goes to Google with a purchase and comes back with it, so nobody can use someone else's. */
export const playAccount = (userId) => (playReady ? createHmac('sha256', config.sessionSecret).update(`play:${userId}`).digest('hex') : '');
let pass = { token: '', until: 0 };
async function playToken() {
  if (pass.until > Date.now()) return pass.token;
  const part = (x) => Buffer.from(JSON.stringify(x)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(15_000), body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${body}.${createSign('RSA-SHA256').update(body).sign(account.private_key, 'base64url')}` }) });
  if (!r.ok) throw new Error(`Google login ${r.status}`);
  const t = await r.json();
  pass = { token: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 };
  return pass.token;
}
async function google(method, path) {
  const r = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/${path}`, { method, headers: { Authorization: `Bearer ${await playToken()}` }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw Object.assign(new Error(`Google Play ${method} ${r.status} ${(await r.text()).slice(0, 300)}`), { status: r.status });
  const body = await r.text();
  return body ? JSON.parse(body) : {};
}
/** Called after paying, and again on the next start for anything that wasn't finished. Only the first call adds coins. */
export async function playPurchase(user, { productId, token }) {
  if (!playReady) throw new AppError('Payments are not set up yet', 503);
  const pack = economy.packs.find((p) => p.play === productId), path = `products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`;
  if (!pack) throw new AppError('Unknown pack');
  let p;
  try { p = await google('GET', path); } catch (e) {
    console.error(e.message);
    if ([400, 404, 410].includes(e.status)) throw new AppError('We couldn’t confirm this payment');
    throw new AppError('Payments are not responding. Please try again', 502);
  }
  if (p.obfuscatedExternalAccountId !== playAccount(user.id)) throw new AppError('This was bought by another ELU account. Log in with that one');
  if (p.purchaseState === 2) return { paid: false };
  if (p.purchaseState !== 0) throw new AppError('This payment was cancelled');
  tx(() => {
    if (one('SELECT 1 FROM orders WHERE provider_ref = ?', token)) return;
    run('INSERT INTO orders (id, user_id, pack_id, coins, price, currency, provider, provider_ref, created_at) VALUES (?,?,?,?,?,?,?,?,?)', randomUUID(), user.id, pack.id, pack.coins, pack.price, economy.currency, 'play', token, Date.now());
    completeOrder(token, pack.price, economy.currency);
  });
  // Until this is done Google doesn't let them buy the same pack again, and gives the money back after 3 days. The app tries again if it fails.
  if (p.consumptionState !== 1) await google('POST', `${path}:consume`).catch((e) => console.error(e.message));
  return { paid: true };
}
/** Money that Google gave back takes its coins back too. */
export async function playRefunds() {
  let next = '';
  do {
    const r = await google('GET', `voidedpurchases?startTime=${Date.now() - 29 * 864e5}${next && `&token=${encodeURIComponent(next)}`}`);
    for (const v of r.voidedPurchases || []) if (one("SELECT 1 FROM orders WHERE provider_ref = ? AND provider = 'play'", v.purchaseToken)) reverseOrder(v.purchaseToken);
    next = r.tokenPagination?.nextPageToken || '';
  } while (next);
}
export function watchPlayRefunds() {
  if (!playReady) return;
  const go = () => playRefunds().catch((e) => console.error('Google Play refunds:', e.message));
  go(); setInterval(go, 6 * 36e5).unref();
}
