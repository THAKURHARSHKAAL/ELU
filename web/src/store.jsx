import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { get, openSocket, session } from './api.js';
import * as voice from './voice.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [config, setConfig] = useState(null);
  const [me, setMe] = useState(undefined); // undefined = loading, null = logged out
  const [fatal, setFatal] = useState('');
  const [toast, setToast] = useState(null);
  const [room, setRoom] = useState(null); // { state, chat, gift }
  const [audio, setAudio] = useState({ on: false, speaking: new Set(), blocked: false, mic: false });
  const [game, setGame] = useState(null);
  const [gamesTick, setGamesTick] = useState(0);
  const [online, setOnline] = useState(true);
  const sock = useRef(null), joined = useRef(null), giftTimer = useRef(0);

  const say = useCallback((text, tone = 'info') => setToast({ text, tone, id: Math.random() }), []);
  /** Run something and show its error to the user. Resolves to undefined on failure. */
  const attempt = useCallback(async (fn) => { try { return await fn(); } catch (e) { say(e.message, 'error'); } }, [say]);
  const refreshMe = useCallback(async () => { const m = await get('/me'); setMe(m); return m; }, []);
  const boot = useCallback(async () => {
    setFatal('');
    try {
      setConfig(await get('/config'));
      if (session.get()) await refreshMe(); else setMe(null);
    } catch (e) { if (e.status === 401 || e.status === 403) { session.set(null); setMe(null); } else setFatal(e.message); }
  }, [refreshMe]);
  useEffect(() => { boot(); }, [boot]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);

  const emit = useCallback((event, data = {}) => new Promise((ok, no) => {
    if (!sock.current) return no(new Error('Connecting. Try again in a moment'));
    sock.current.timeout(8000).emit(event, data, (err, r) => {
      if (err) no(new Error('No connection. Check your internet and try again'));
      else if (r.ok) ok(r.data); else no(new Error(r.error));
    });
  }), []);

  const cleared = useCallback(() => {
    joined.current = null; setRoom(null);
    setAudio({ on: false, speaking: new Set(), blocked: false, mic: false });
    voice.disconnect();
  }, []);
  const joinRoom = useCallback(async (roomId, password) => {
    const r = await emit('room:join', { roomId, password });
    const again = joined.current?.roomId === roomId;
    joined.current = { roomId, password };
    setRoom((old) => ({ state: r.state, member: r.member, chat: r.chat, gift: again ? old?.gift : null }));
    if (r.voice) {
      voice.connect(r.voice, {
        onReady: () => { setAudio((a) => ({ ...a, on: true })); emit('voice:ready').catch(() => {}); },
        onSpeaking: (speaking) => setAudio((a) => ({ ...a, speaking })),
        onBlocked: (blocked) => setAudio((a) => ({ ...a, blocked })),
        onLost: () => setAudio((a) => ({ ...a, on: false, mic: false, speaking: new Set() })),
      }).catch(() => say('Voice didn’t connect. Leave the room and join again', 'error'));
    }
  }, [emit, say]);
  const toggleMember = useCallback(async () => { const { member } = await emit('room:member'); setRoom((r) => r && { ...r, member }); return member; }, [emit]);
  const leaveRoom = useCallback(() => { emit('room:leave').catch(() => {}); cleared(); }, [emit, cleared]);

  const uid = me?.onboarded ? me.id : null;
  useEffect(() => {
    if (!uid) return;
    let s, gone = false;
    openSocket().then((opened) => {
      if (gone) { opened.close(); return; }
      s = sock.current = opened;
      s.on('connect', () => {
        setOnline(true);
        if (joined.current) joinRoom(joined.current.roomId, joined.current.password).catch((e) => { cleared(); say(e.message, 'error'); });
        emit('game:resume').then((id) => { if (!id) setGame((g) => (g?.status === 'done' ? g : null)); }).catch(() => {});
      });
      s.on('disconnect', () => setOnline(false));
      s.on('me:changed', () => refreshMe().catch(() => {}));
      s.on('room:state', (state) => setRoom((r) => (r && r.state.id === state.id ? { ...r, state } : r)));
      s.on('room:message', (m) => {
        setRoom((r) => r && { ...r, chat: [...r.chat, m].slice(-100), gift: m.gift ? m : r.gift });
        if (m.gift) { clearTimeout(giftTimer.current); giftTimer.current = setTimeout(() => setRoom((r) => r && { ...r, gift: null }), 2600); }
      });
      s.on('room:kicked', ({ text }) => { cleared(); say(text, 'error'); });
      s.on('games:changed', () => setGamesTick((n) => n + 1));
      s.on('game:state', (g) => { setGame({ ...g, endsAt: Date.now() + (g.deadline - g.now) }); if (g.status === 'done') refreshMe().catch(() => {}); });
      s.on('game:closed', ({ id }) => { setGame((g) => (g?.id === id ? null : g)); refreshMe().catch(() => {}); });
    }).catch((e) => say(e.message, 'error'));
    return () => { gone = true; s?.close(); sock.current = null; cleared(); setGame(null); };
  }, [uid, emit, joinRoom, cleared, refreshMe, say]);

  // The seat decides whether the microphone may be open.
  const seat = room?.state.seats.find((x) => x?.userId === uid);
  const micAllowed = !!seat && !seat.muted;
  const setMic = useCallback(async (on) => {
    if (on) await voice.setMic(true);
    try { await emit('room:mic', { muted: !on }); } catch (e) { voice.setMic(false); throw e; }
    if (!on) await voice.setMic(false);
    setAudio((a) => ({ ...a, mic: on }));
  }, [emit]);
  useEffect(() => { if (audio.mic && !micAllowed) { voice.setMic(false); setAudio((a) => ({ ...a, mic: false })); } }, [audio.mic, micAllowed]);

  const value = useMemo(() => ({
    config, me, setMe, refreshMe, fatal, boot, toast, say, attempt, emit, socket: sock, online,
    room, joinRoom, leaveRoom, toggleMember, audio, setMic, seat, unblockAudio: voice.unblock, game, setGame, gamesTick,
  }), [config, me, refreshMe, fatal, boot, toast, say, attempt, emit, online, room, joinRoom, leaveRoom, toggleMember, audio, setMic, seat, game, gamesTick]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
