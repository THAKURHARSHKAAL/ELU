import { fileURLToPath } from 'node:url';
import { STORE } from './catalog.js';
const env = process.env;
const production = env.NODE_ENV === 'production';

function playKey() {
  if (!env.PLAY_SERVICE_ACCOUNT) return null;
  try { const k = JSON.parse(env.PLAY_SERVICE_ACCOUNT); if (k.client_email && k.private_key) return k; } catch { /* said below */ }
  throw new Error('PLAY_SERVICE_ACCOUNT must be the whole JSON key from Google, on one line');
}
export const config = {
  production,
  port: Number(env.PORT || 3000),
  publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  dbPath: env.DB_PATH || fileURLToPath(new URL('../../data/elu.db', import.meta.url)),
  sessionSecret: env.SESSION_SECRET || (production ? '' : 'dev-only-secret-do-not-use-in-production'),
  // Test login and free test purchases. Can never be switched on in production.
  devMode: !production && env.DEV_MODE !== '0',
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  firebase: {
    projectId: env.FIREBASE_PROJECT_ID || '',
    apiKey: env.FIREBASE_API_KEY || '',
    authDomain: env.FIREBASE_AUTH_DOMAIN || (env.FIREBASE_PROJECT_ID ? `${env.FIREBASE_PROJECT_ID}.firebaseapp.com` : ''),
    appId: env.FIREBASE_APP_ID || '',
  },
  livekit: { url: env.LIVEKIT_URL || '', key: env.LIVEKIT_API_KEY || '', secret: env.LIVEKIT_API_SECRET || '' },
  razorpay: { keyId: env.RAZORPAY_KEY_ID || '', keySecret: env.RAZORPAY_KEY_SECRET || '', webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '' },
  // Google Play's own billing. The service account's JSON key, on one line.
  play: { package: env.PLAY_PACKAGE || 'com.elu.app', account: playKey() },
  corsOrigins: ['https://localhost', 'capacitor://localhost', ...(env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)],
};

if (production && config.sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must be set to at least 32 random characters in production');
}
if (config.razorpay.keyId && !(config.razorpay.keySecret && config.razorpay.webhookSecret)) {
  throw new Error('RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are required when RAZORPAY_KEY_ID is set');
}

/** What the app shop and payment company ask to see on the contact page. */
export const contact = { email: env.CONTACT_EMAIL || '', name: env.COMPANY_NAME || '', address: env.COMPANY_ADDRESS || '' };

/** The calendar day in India, used for the daily reward. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
/** Free coins for a day. They change with the day of the week. */
export const coinsFor = (day = today()) => economy.dailyCoins[new Date(`${day}T00:00:00Z`).getUTCDay()];

export const PROFESSIONS = ['Singer', 'Musician', 'Actor', 'Dancer', 'Artist', 'Photographer', 'Comedian', 'Content creator', 'Voice host', 'DJ', 'Gamer', 'Writer', 'Model', 'Teacher', 'Student',
  'Engineer', 'Doctor', 'Designer', 'Chef', 'Fitness coach', 'Athlete', 'Entrepreneur', 'Business', 'Other'];
export const COVERS = ['aqua', 'sunset', 'violet', 'forest', 'night', 'gold'];
/** 3D characters only verified members can pick. */
export { PREMIUM_AVATARS } from './avatars.js';
const RESERVED = /^(elu|admin|support|help|official|moderator|staff|team|system)|elu[._]?(official|support|team|admin)/;
export const handleProblem = (h) => (!/^[a-z0-9](?:[a-z0-9._]{1,18})[a-z0-9]$/.test(h) || /[._]{2}/.test(h) ? 'Usernames are 3 to 20 letters, numbers, dots or underscores' : RESERVED.test(h) ? 'This username is reserved' : '');

export const ROOM_THEMES = ['ocean', 'dusk', 'forest', 'ember', 'night', 'berry'];
/** How many seats a room can have, with the host's. */
export const LAYOUTS = [5, 6, 9, 10, 11, 12, 15];
export const ROOM_NAME = 24, ROOM_RULES = 100;
/** A room's level, from all the coins ever gifted in it: 500 for level 2, 2,000 for level 3, 4,500 for level 4 and so on. */
export const roomLevel = (coins) => Math.min(50, 1 + Math.floor(Math.sqrt(coins / 500)));
/** Room heat. Gifts fade over a day and chat over half an hour; one person's chat counts once every 20 seconds. */
export const HEAT = { person: 10, chat: 2, giftMs: 864e5, chatMs: 18e5, chatEveryMs: 2e4 };

// ---- Economy. Change prices here; the app reads everything from the server. ----
export const economy = {
  currency: 'INR',
  // Coins are the only money in ELU. Prices are in paise: 8900 = ₹89. play = the product's ID in the Play Console, with the same price there.
  packs: [
    { id: 'p1', play: 'coins_100', coins: 100, price: 8900 },
    { id: 'p2', play: 'coins_520', coins: 520, price: 44900 },
    { id: 'p3', play: 'coins_1080', coins: 1080, price: 89900, tag: 'Popular' },
    { id: 'p4', play: 'coins_2800', coins: 2800, price: 219900 },
    { id: 'p5', play: 'coins_5800', coins: 5800, price: 449900 },
    { id: 'p6', play: 'coins_12500', coins: 12500, price: 899900, tag: 'Best value' },
  ],
  gifts: [
    { id: 'rose', name: 'Rose', icon: '🌹', price: 10 },
    { id: 'chai', name: 'Chai', icon: '☕', price: 20 },
    { id: 'heart', name: 'Heart', icon: '❤️', price: 50 },
    { id: 'ring', name: 'Ring', icon: '💍', price: 100 },
    { id: 'cake', name: 'Cake', icon: '🎂', price: 200 },
    { id: 'car', name: 'Car', icon: '🚗', price: 500 },
    { id: 'castle', name: 'Castle', icon: '🏰', price: 1000 },
    { id: 'crown', name: 'Crown', icon: '👑', price: 2000 },
    { id: 'rocket', name: 'Rocket', icon: '🚀', price: 5000 },
  ],
  // Free gifts, from tasks and boxes. They are never sold and bring no coins.
  free: [{ id: 'candy', name: 'Candy', icon: '🍬' }, { id: 'balloon', name: 'Balloon', icon: '🎈' }, { id: 'clover', name: 'Lucky clover', icon: '🍀' }],
  // What comes on top of someone's first purchase. Nothing here is left to chance.
  first: { vipDays: 7, items: ['frame-star', 'entry-comet', 'ring-mint'], days: 7, gifts: { candy: 10, balloon: 5 } },
  newcomer: { vipDays: 7, item: 'frame-petal', days: 7 }, // for using a friend's invitation code
  store: STORE,
  maxGiftQty: 999, // the most of one gift in one go
  // Coins can be bought, so games never take them as an entry or a bet: that would be an online money game, which Indian law bans.
  // Every game is free to enter. Extras only buy more play, and never change a prize.
  boosts: { match: { price: 5, max: 3 }, slash: { price: 5, max: 1 } },
  throws: [{ id: 'clap', icon: '👏', name: 'Clap', price: 0 }, { id: 'rose', icon: '🌹', name: 'Rose', price: 1 }, { id: 'tomato', icon: '🍅', name: 'Tomato', price: 1 }, { id: 'water', icon: '💦', name: 'Splash', price: 2 }, { id: 'confetti', icon: '🎉', name: 'Confetti', price: 2 }],
  giftShare: 0.5, // the part of a gift's price the receiver gets, in coins. Coins can't be turned into money
  welcomeCoins: 100,
  dailyCoins: [60, 30, 30, 35, 35, 40, 50], // Sunday to Saturday
  inviteCoins: 20, // for the new person and for whoever invited them
  familyCoins: 50, // to start a family
  arcadeDaily: 30, // the most coins solo games pay in a day
  win: { coins: 10, daily: 50 }, // ELU's own prize for winning against other people, and the most of it in a day
  spin: { free: 5, unit: 2 }, // free spins a day. More can't be bought. unit = coins for ×1
  // Lucky boxes: one person gives coins away and the room shares them. Whoever takes a part never pays anything, so it isn't a game of money.
  box: { amounts: [100, 500, 1000, 5000], parts: [3, 5, 10, 20], waits: [0, 180, 300], openMs: 120_000, worldFrom: 1000 },
  // The room rocket: coins gifted in a room in one day. When it flies, everyone there gets the item for a day.
  rocket: [{ at: 2000, item: 'bubble-candy' }, { at: 8000, item: 'frame-petal' }, { at: 20000, item: 'entry-comet' }],
  // Agencies: ELU pays this on top of what the host earns. 10 = 10% of what the host earns from gifts. bd = for whoever brought the agency to ELU.
  agency: { share: 10, bd: 2, maxHosts: 500 },
};
