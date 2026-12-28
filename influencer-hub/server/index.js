import { config, PLATFORMS, isConfigured } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';

if (PLATFORMS.some(isConfigured) && config.secret.length < 32) {
  console.error('Set APP_SECRET (32+ characters) in .env: it encrypts the social account tokens.');
  process.exit(1);
}
const db = openDb(config.dbPath);
if (config.demo) await (await import('./seed.js')).seed(db);
const app = createApp(db);
app.listen(config.port, () => console.log(`Influencer Hub${config.demo ? ' (demo data)' : ''}: ${config.baseUrl}`));

const refresh = () => app.refreshAll().catch((e) => console.error(e));
refresh();
setInterval(refresh, 36e5);
