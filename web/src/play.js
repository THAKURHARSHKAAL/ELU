// Buying through Google Play, in the Play Store app only. The server asks Google about every purchase before it adds coins.
import { post } from './api.js';

export const PLAY_BUILD = import.meta.env.VITE_PLAY_BUILD === '1';
let plugin;
const billing = async () => {
  const { Capacitor, registerPlugin } = await import('@capacitor/core');
  if (!Capacitor.isPluginAvailable('EluBilling')) throw new Error('Google Play isn’t answering right now. Try again a little later.');
  return (plugin ??= { it: registerPlugin('EluBilling') }); // wrapped: a plugin looks like a promise to await
};
/** What Google asks for each pack, in the person's own money. */
export async function playPrices(packs) {
  const { products } = await (await billing()).it.products({ ids: packs.map((p) => p.play) });
  if (!products.length) throw new Error('No products');
  return Object.fromEntries(products.map((p) => [p.id, p.price]));
}
const finish = async (p) => (await post('/pay/play', { productId: p.id, token: p.token })).paid;
/** true = paid, false = still being checked, null = the user closed it. */
export async function buyOnPlay(pack, account) {
  const { it } = await billing(), r = await it.buy({ id: pack.play, account });
  if (r.cancelled) return null;
  if (r.owned) { await finishPlay(); throw new Error('Your last purchase was still being finished. Please try again now.'); }
  if (r.pending) return false;
  // Google has the money by now. If the server can't be reached, finishPlay tries again later.
  try { return await finish(r); } catch (e) { if (e.status && e.status < 500) throw e; return false; }
}
/** Purchases that were paid but never reached the server: the app was closed, or cash was paid in a shop later. */
export async function finishPlay() {
  const { purchases } = await (await billing()).it.owned();
  for (const p of purchases) await finish(p).catch(() => {});
  return purchases.length;
}
/** Runs while someone is logged in. */
export function watchPlay(changed) {
  if (!PLAY_BUILD) return () => {};
  let off = false, sub;
  const go = () => finishPlay().then((n) => { if (n && !off) changed(); }).catch(() => {});
  go();
  billing().then(async ({ it }) => { const s = await it.addListener('purchased', go); if (off) s.remove(); else sub = s; }).catch(() => {});
  return () => { off = true; sub?.remove(); };
}
