const env = process.env;

export const config = {
  port: Number(env.PORT || 3000),
  baseUrl: (env.BASE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
  // Demo mode uses its own database, so made-up numbers can never reach the real leaderboard.
  demo: env.DEMO_MODE === '1',
  dbPath: env.DB_PATH || (env.DEMO_MODE === '1' ? 'data/demo.db' : 'data/hub.db'),
  secret: env.APP_SECRET || '',
  trustProxy: env.TRUST_PROXY === '1',
  admins: (env.ADMIN_HANDLES || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean),
  keys: {
    instagram: { id: env.INSTAGRAM_APP_ID, secret: env.INSTAGRAM_APP_SECRET },
    facebook: { id: env.FACEBOOK_APP_ID, secret: env.FACEBOOK_APP_SECRET },
    youtube: { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET },
  },
};

export const PLATFORMS = ['instagram', 'facebook', 'youtube'];
export const METRICS = ['followers', 'reactions'];
export const RADII = [25, 100, 500];
export const TOPICS = {
  trends: 'Trends',
  growth: 'Growth',
  collabs: 'Collabs',
  brands: 'Brand deals',
  gear: 'Gear',
  offtopic: 'Off topic',
};
export const isConfigured = (p) => Boolean(config.keys[p]?.id && config.keys[p]?.secret);
