import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { Server } from 'socket.io';
import { config } from './config.js';
import { AppError } from './db.js';
import { getUser, publicUser, userFromToken } from './auth.js';
import { createRooms } from './rooms.js';
import { createGames, GAME_NAMES } from './games/index.js';
import { createRoutes } from './routes.js';
import { razorpayWebhook } from './payments.js';
import { hit } from './limit.js';
import { voiceEnabled } from './voice.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));
const http = createServer(app);
const origins = config.production ? [config.publicUrl, ...config.corsOrigins] : [/^https?:\/\/localhost(:\d+)?$/, ...config.corsOrigins];
const io = new Server(http, { cors: { origin: origins }, maxHttpBufferSize: 2e4 });
const rooms = createRooms(io), games = createGames(io);

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  const o = req.headers.origin;
  if (o && origins.some((x) => (x instanceof RegExp ? x.test(o) : x === o))) {
    res.set({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', Vary: 'Origin' });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});
app.post('/api/pay/razorpay-webhook', express.raw({ type: '*/*' }), razorpayWebhook);
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', express.json({ limit: '20kb' }), createRoutes({ io, rooms, games }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

const web = new URL('../../web/dist', import.meta.url).pathname;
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
io.on('connection', (socket) => {
  const uid = socket.data.userId;
  socket.join(`user:${uid}`);
  const handle = (event, fn) => socket.on(event, async (data, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      hit(`ws:${uid}`, 120, 30_000);
      if (event === 'room:chat') hit(`chat:${uid}`, 12, 10_000);
      const user = getUser(uid);
      if (!user || user.banned || user.deleted) { socket.disconnect(true); return; }
      reply({ ok: true, data: await fn(user, data && typeof data === 'object' ? data : {}) });
    } catch (e) {
      if (!(e instanceof AppError)) console.error(e);
      reply({ ok: false, error: e instanceof AppError ? e.message : 'Something went wrong. Please try again' });
    }
  });
  handle('room:join', (u, d) => rooms.join(socket, u, { roomId: Number(d.roomId), password: d.password && String(d.password) }));
  for (const [event, fn] of Object.entries(rooms.on)) handle(event, fn);
  handle('game:create', (u, d) => {
    const roomId = d.inRoom ? rooms.roomOf(u.id) : null;
    const id = games.create(u, { ...d, roomId });
    if (roomId && !d.practice) rooms.chat(roomId, { user: publicUser(u), game: { id, name: GAME_NAMES[d.type], stake: d.stake } });
    return id;
  });
  handle('game:join', (u, d) => games.join(u, d.id));
  handle('game:leave', (u, d) => games.leave(u.id, d.id));
  handle('game:act', (u, d) => games.action(u.id, d.id, d.action || {}));
  handle('game:resume', (u) => games.resume(u.id));
  socket.on('disconnect', () => {
    rooms.disconnect(socket, uid);
    setTimeout(() => { if (!io.sockets.adapter.rooms.get(`user:${uid}`)) games.offline(uid); }, 15_000);
  });
});

http.listen(config.port, () => {
  console.log(`ELU is running at ${config.publicUrl}`);
  if (config.devMode) console.log('Test mode: test login and free test purchases are ON. Set NODE_ENV=production to switch them off.');
  if (!voiceEnabled) console.log('Voice is off: set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET.');
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { io.close(); http.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
