const env = process.env;
const production = env.NODE_ENV === 'production';

export const config = {
  production,
  port: Number(env.PORT || 3000),
  publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  dbPath: env.DB_PATH || new URL('../../data/elu.db', import.meta.url).pathname,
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

/** The calendar day in India, used for the daily reward. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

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
    { id: 'heart', name: 'Heart', icon: '❤️', price: 50 },
    { id: 'ring', name: 'Ring', icon: '💍', price: 100 },
    { id: 'car', name: 'Car', icon: '🚗', price: 500 },
    { id: 'castle', name: 'Castle', icon: '🏰', price: 1000 },
    { id: 'rocket', name: 'Rocket', icon: '🚀', price: 5000 },
  ],
  store: [
    { id: 'vip30', kind: 'vip', name: 'VIP, 30 days', price: 600, days: 30 },
    { id: 'frame-mint', kind: 'frame', name: 'Mint ring', price: 80 },
    { id: 'frame-sunset', kind: 'frame', name: 'Sunset ring', price: 150 },
    { id: 'frame-gold', kind: 'frame', name: 'Gold ring', price: 400 },
    { id: 'frame-aurora', kind: 'frame', name: 'Aurora ring', price: 900 },
  ],
  giftShare: 0.5, // beans the receiver earns per diamond spent
  beansPerDiamond: 2, // exchanging beans back to diamonds
  paisePerBean: 40, // cash value on withdrawal
  minWithdrawBeans: 2000,
  welcomeCoins: 1000,
  dailyCoins: 300,
  stakes: [0, 50, 200, 1000],
};
