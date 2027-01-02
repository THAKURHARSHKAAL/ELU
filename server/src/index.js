import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { Server } from 'socket.io';
import { config } from './config.js';
import { AppError, one } from './db.js';
import { dailyBackup } from './backup.js';
import { missing } from './ready.js';
import { userFromToken } from './auth.js';
import { createRooms } from './rooms.js';
import { createGames } from './games/index.js';
import { createRoutes } from './routes.js';
import { razorpayWebhook, watchPlayRefunds } from './payments.js';
import { connect } from './sockets.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));
const http = createServer(app);
const origins = config.production ? [config.publicUrl, ...config.corsOrigins] : [/^https?:\/\/localhost(:\d+)?$/, ...config.corsOrigins];
const io = new Server(http, { cors: { origin: origins }, maxHttpBufferSize: 2e4 });
const rooms = createRooms(io), games = createGames(io);

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...(config.production && { 'Strict-Transport-Security': 'max-age=31536000' }) });
  const o = req.headers.origin;
  if (o && origins.some((x) => (x instanceof RegExp ? x.test(o) : x === o))) {
    res.set({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', Vary: 'Origin' });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});
app.post('/api/pay/razorpay-webhook', express.raw({ type: '*/*' }), razorpayWebhook);
app.get('/api/health', (req, res) => res.json({ ok: one('SELECT 1 AS n').n === 1 }));
app.use('/api/photos', express.json({ limit: '500kb' }));
// Videos are big, so only people who are logged in may send them.
app.use('/api/media', async (req, res, next) => { if (req.method === 'POST') await userFromToken((req.headers.authorization || '').replace(/^Bearer /, '')); next(); }, express.json({ limit: '17mb' }));
app.use('/api', express.json({ limit: '20kb' }), createRoutes({ io, rooms, games }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

const web = fileURLToPath(new URL('../../web/dist', import.meta.url));
if (existsSync(web)) {
  app.use(express.static(web, { setHeaders: (res, p) => res.set('Cache-Control', p.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache') }));
  app.use((req, res) => res.sendFile(`${web}/index.html`, { headers: { 'Cache-Control': 'no-cache' } }));
}
app.use((err, req, res, next) => {
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
  if (err.type?.startsWith('entity.')) return res.status(400).json({ error: 'Bad request' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again' });
});

io.use(async (socket, next) => {
  try {
    const u = await userFromToken(socket.handshake.auth?.token);
    if (!u.onboarded) throw new AppError('Finish your profile first');
    socket.data.userId = u.id; next();
  } catch (e) { next(e); }
});
io.on('connection', (socket) => connect(socket, { io, rooms, games }));

http.listen(config.port, () => {
  console.log(`ELU is running at ${config.publicUrl}`);
  if (config.devMode) console.log('Test mode: test login and free test purchases are ON. Set NODE_ENV=production to switch them off.');
  for (const x of missing()) console.log(`Not ready: ${x}`);
  if (config.production) dailyBackup();
  watchPlayRefunds();
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { io.close(); http.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
