import { post } from './api.js';

let script;
const load = () => script ||= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = ok;
  s.onerror = () => { script = null; s.remove(); no(new Error('The payment page didn’t open. Check your internet and try again')); };
  document.head.append(s);
});

/** true = paid, false = still being checked, null = the user closed it. */
export async function payWithRazorpay(order) {
  await load();
  const r = await new Promise((resolve) => {
    new window.Razorpay({ ...order, theme: { color: '#0f6fa8' }, handler: resolve, modal: { ondismiss: () => resolve(null) } }).open();
  });
  if (!r) return null;
  // The money has left the user's account by now, so a hiccup here is "being checked", not a failure.
  try {
    return (await post('/pay/confirm', { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature })).paid;
  } catch { return false; }
}
