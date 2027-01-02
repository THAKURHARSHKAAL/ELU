// What still has to be filled in before ELU can open to people. Run it with: npm run ready
import { config, contact } from './config.js';

export const missing = () => [
  [config.firebase.projectId && config.firebase.apiKey && config.firebase.appId, 'login (FIREBASE_PROJECT_ID, FIREBASE_API_KEY, FIREBASE_APP_ID)'],
  [config.livekit.url && config.livekit.key && config.livekit.secret, 'voice (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET)'],
  [config.razorpay.keyId && config.razorpay.keySecret && config.razorpay.webhookSecret, 'buying coins on the website (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET)'],
  [config.play.account, 'buying coins in the Play Store app (PLAY_SERVICE_ACCOUNT)'],
  [config.adminEmails.length, 'the admin (ADMIN_EMAILS)'],
  [contact.email && contact.name && contact.address, 'the contact page (CONTACT_EMAIL, COMPANY_NAME, COMPANY_ADDRESS)'],
  [/^https:/.test(config.publicUrl), 'the web address (PUBLIC_URL, starting with https)'],
].filter(([ok]) => !ok).map(([, what]) => what);

if (process.argv[1]?.endsWith('ready.js')) {
  const list = missing();
  console.log(list.length ? `Still to fill in:\n- ${list.join('\n- ')}` : 'Everything is filled in.');
  process.exitCode = list.length ? 1 : 0;
}
