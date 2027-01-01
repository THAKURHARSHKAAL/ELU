import { fileURLToPath } from 'node:url';
import { STORE } from './catalog.js';
const env = process.env;
const production = env.NODE_ENV === 'production';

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
/** A room's level, from all the diamonds ever gifted in it: 500 for level 2, 2,000 for level 3, 4,500 for level 4 and so on. */
export const roomLevel = (diamonds) => Math.min(50, 1 + Math.floor(Math.sqrt(diamonds / 500)));
/** Room heat. Gifts fade over a day and chat over half an hour; one person's chat counts once every 20 seconds. */
export const HEAT = { person: 10, chat: 2, giftMs: 864e5, chatMs: 18e5, chatEveryMs: 2e4 };

// ---- Economy. Change prices here; the app reads everything from the server. ----
export const economy = {
  currency: 'INR',
  // Prices are in paise: 8900 = ₹89
  packs: [
    { id: 'p1', diamonds: 100, price: 8900 },
    { id: 'p2', diamonds: 520, price: 44900 },
    { id: 'p3', diamonds: 1080, price: 89900, tag: 'Popular' },
    { id: 'p4', diamonds: 2800, price: 219900 },
    { id: 'p5', diamonds: 5800, price: 449900 },
    { id: 'p6', diamonds: 12500, price: 899900, tag: 'Best value' },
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
  // Free gifts, from tasks and boxes. They are never sold and bring no beans.
  free: [{ id: 'candy', name: 'Candy', icon: '🍬' }, { id: 'balloon', name: 'Balloon', icon: '🎈' }, { id: 'clover', name: 'Lucky clover', icon: '🍀' }],
  // What comes on top of someone's first purchase. Nothing here is left to chance.
  first: { vipDays: 7, items: ['frame-star', 'entry-comet', 'ring-mint'], days: 7, gifts: { candy: 10, balloon: 5 } },
  newcomer: { vipDays: 7, item: 'frame-petal', days: 7 }, // for using a friend's invitation code
  store: STORE,
  maxGiftQty: 999, // the most of one gift in one go
  // Games run on free coins alone: entry, extras, things to throw and prizes. Diamonds are paid for, so they stay out of games: staking them would make it a money game, which Indian law bans.
  boosts: { match: { price: 50, max: 3 }, slash: { price: 50, max: 1 } },
  throws: [{ id: 'clap', icon: '👏', name: 'Clap', price: 0 }, { id: 'rose', icon: '🌹', name: 'Rose', price: 10 }, { id: 'tomato', icon: '🍅', name: 'Tomato', price: 10 }, { id: 'water', icon: '💦', name: 'Splash', price: 20 }, { id: 'confetti', icon: '🎉', name: 'Confetti', price: 20 }],
  giftShare: 0.5, // beans the receiver earns per diamond spent
  beansPerDiamond: 2, // exchanging beans back to diamonds
  paisePerBean: 40, // cash value on withdrawal
  minWithdrawBeans: 2000,
  welcomeCoins: 1000,
  dailyCoins: [600, 300, 300, 350, 350, 400, 500], // Sunday to Saturday
  inviteCoins: 200, // for the new person and for whoever invited them
  familyCoins: 500, // to start a family
  arcadeDaily: 300, // the most coins solo games pay in a day
  stakes: [0, 50, 200, 1000],
  // Lucky boxes: one person gives diamonds away and the room shares them. Whoever takes a part never pays anything, so it isn't a game of money.
  box: { amounts: [100, 500, 1000, 5000], parts: [3, 5, 10, 20], waits: [0, 180, 300], openMs: 120_000, worldFrom: 1000 },
  // The room rocket: diamonds gifted in a room in one day. When it flies, everyone there gets the item for a day.
  rocket: [{ at: 2000, item: 'bubble-candy' }, { at: 8000, item: 'frame-petal' }, { at: 20000, item: 'entry-comet' }],
  // Agencies: ELU pays this on top of what the host earns. 10 = 10% of the host's gift beans. bd = for whoever brought the agency to ELU.
  agency: { share: 10, bd: 2, maxHosts: 500 },
};
