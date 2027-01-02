import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { get, openSocket, session } from './api.js';
import * as voice from './voice.js';
import { play } from './sfx.js';
import { keepAccount } from './accounts.js';
import { EMOJIS } from '../../server/src/reactions.js';

const QUIET = { state: 'off', speaking: new Set(), blocked: false, mic: false, deaf: false };
const FX = 'elu-fx'; // the room's shows and their sounds, for this phone only
const fxOn = () => localStorage.getItem(FX) !== '0';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [config, setConfig] = useState(null);
  const [me, setMe] = useState(undefined); // undefined = loading, null = logged out
  const [fatal, setFatal] = useState('');
  const [toast, setToast] = useState(null);
  const [room, setRoom] = useState(null); // { state, chat, gift }
  const [audio, setAudio] = useState(QUIET);
  const [askMic, setAskMic] = useState(false); // the first time, say why before the phone asks
  const [game, setGame] = useState(null);
  const [gamesTick, setGamesTick] = useState(0);
  const [online, setOnline] = useState(true), [fx, setFxState] = useState(fxOn), [offer, setOffer] = useState(null); // offer: a lucky box in another room
  const sock = useRef(null), joined = useRef(null), giftTimer = useRef(0), entryTimer = useRef(0), meRef = useRef(null), wantMic = useRef(false), conf = useRef(null);
  meRef.current = me; conf.current = config;

  const say = useCallback((text, tone = 'info') => { if (tone === 'error') play('no'); setToast({ text, tone, id: Math.random() }); }, []);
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
  const refreshConfig = useCallback(async () => setConfig(await get('/config')), []);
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
    joined.current = null; wantMic.current = false; setRoom(null); setAudio(QUIET); voice.setDeaf(false);
    voice.disconnect();
  }, []);
  /** Someone with an entry effect walked in. */
  const welcome = useCallback((m) => {
    if (!fxOn()) return;
    setRoom((r) => r && { ...r, entry: m }); play('enter');
    clearTimeout(entryTimer.current); entryTimer.current = setTimeout(() => setRoom((r) => r && { ...r, entry: null }), 4200);
  }, []);
  const hear = useCallback((pass) => {
    const put = (x) => setAudio((a) => ({ ...a, ...x }));
    const on = { onState: (state) => put({ state, ...(state !== 'on' && { speaking: new Set() }) }), onSpeaking: (speaking) => put({ speaking }), onBlocked: (blocked) => put({ blocked }) };
    if (conf.current?.voice === 'demo') { voice.connectDemo(meRef.current.id, on); return; }
    voice.connect(pass, {
      ...on, renew: () => emit('voice:token'),
      onReady: async (fresh) => { await emit('voice:ready').catch(() => {}); if (fresh && wantMic.current) voice.setMic(true).catch(() => {}); },
    });
  }, [emit]);
  const retryVoice = useCallback(async () => hear(await emit('voice:token')), [hear, emit]);
  const joinRoom = useCallback(async (roomId, password) => {
    const r = await emit('room:join', { roomId, password });
    const again = joined.current?.roomId === roomId;
    joined.current = { roomId, password };
    setRoom((old) => ({ clock: r.state.now - Date.now(), state: r.state, member: r.member, chat: r.chat, gift: again ? old?.gift : null, entry: null, pops: [], invite: null }));
    const mine = r.chat.findLast((m) => m.entry);
    if (!again && mine?.entry.user.id === meRef.current?.id && Date.now() - mine.at < 5000) welcome(mine);
    if (r.voice || conf.current?.voice === 'demo') hear(r.voice);
  }, [emit, hear, welcome]);
  const toggleMember = useCallback(async () => { const { member } = await emit('room:member'); setRoom((r) => r && { ...r, member }); return member; }, [emit]);
  const leaveRoom = useCallback(() => { emit('room:leave').catch(() => {}); cleared(); }, [emit, cleared]);

  const admin = session.admin(), uid = me?.onboarded && !admin ? me.id : null; // the admin side has no rooms, chats or games
  useEffect(() => { if (!admin) keepAccount(me); }, [me?.id, me?.onboarded, me?.name, me?.avatar, me?.eluId]); // eslint-disable-line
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
      s.on('dm', (m) => { if (m.to === uid) play('msg'); });
      s.on('room:state', (state) => setRoom((r) => (r && r.state.id === state.id ? { ...r, state } : r)));
      s.on('room:cleared', () => setRoom((r) => r && { ...r, chat: [] }));
      s.on('room:invite', ({ name }) => setRoom((r) => r && { ...r, invite: name }));
      s.on('room:emoji', (e) => {
        if (!fxOn() || meRef.current?.blocked.includes(e.userId)) return;
        const x = EMOJIS.find((y) => y.id === e.id); if (!x) return;
        setRoom((r) => r && { ...r, pops: [...r.pops.filter((p) => p.userId !== e.userId), { ...e, ...x, id: e.id }] }); play(x.results ? 'dice' : 'pop', 2);
        setTimeout(() => setRoom((r) => r && { ...r, pops: r.pops.filter((p) => p.key !== e.key) }), x.results ? 4200 : 3000);
      });
      s.on('room:sound', (e) => { if (fxOn() && !meRef.current?.blocked.includes(e.userId)) play(`s_${e.id}`); });
      s.on('room:rocket', (e) => { if (!fxOn()) return; setRoom((r) => r && { ...r, rocket: e }); play('launch'); setTimeout(() => setRoom((r) => r && { ...r, rocket: null }), 5200); });
      s.on('world:box', (b) => { if (b.userId === uid || joined.current?.roomId === b.roomId) return; setOffer(b); setTimeout(() => setOffer((o) => (o?.id === b.id ? null : o)), 12_000); });
      s.on('room:message', (m) => {
        setRoom((r) => r && { ...r, chat: [...r.chat.filter((x) => x.id !== m.id), m].slice(-100), gift: m.gift && fxOn() ? m : r.gift });
        if (m.entry && !meRef.current?.blocked.includes(m.entry.user.id)) welcome(m);
        if (m.gift && fxOn()) {
          play('gift'); clearTimeout(giftTimer.current);
          giftTimer.current = setTimeout(() => {
            setRoom((r) => (r?.gift ? { ...r, gift: { ...r.gift, leaving: true } } : r));
            giftTimer.current = setTimeout(() => setRoom((r) => r && { ...r, gift: null }), 500);
          }, 2900);
        }
      });
      s.on('room:kicked', ({ text }) => { cleared(); say(text, 'error'); });
      s.on('config:changed', () => refreshConfig().catch(() => {}));
      s.on('games:changed', () => setGamesTick((n) => n + 1));
      s.on('game:state', (g) => { setGame({ ...g, endsAt: Date.now() + (g.deadline - g.now) }); if (g.status === 'done') refreshMe().catch(() => {}); });
      s.on('game:closed', ({ id }) => { setGame((g) => (g?.id === id ? null : g)); refreshMe().catch(() => {}); });
    }).catch((e) => say(e.message, 'error'));
    return () => { gone = true; s?.close(); sock.current = null; cleared(); setGame(null); };
  }, [uid, emit, joinRoom, cleared, refreshMe, refreshConfig, say, welcome]);

  useEffect(() => { if (!uid || config?.voice !== true) return; const t = setTimeout(() => voice.warm().catch(() => {}), 2500); return () => clearTimeout(t); }, [uid, config?.voice]);
  // The seat decides whether the microphone may be open.
  const seat = room?.state.seats.find((x) => x?.userId === uid);
  const micAllowed = !!seat && !seat.muted;
  const setMic = useCallback(async (on) => {
    if (on && !localStorage.getItem('elu-mic')) { setAskMic(true); return; }
    if (on) await voice.setMic(true);
    try { await emit('room:mic', { muted: !on }); } catch (e) { voice.setMic(false); throw e; }
    if (!on) await voice.setMic(false);
    wantMic.current = on; setAudio((a) => ({ ...a, mic: on }));
  }, [emit]);
  const setFx = useCallback((on) => { localStorage.setItem(FX, on ? '1' : '0'); setFxState(on); }, []);
  /** Empties the chat on this phone only. */
  const clearChat = useCallback(() => setRoom((r) => r && { ...r, chat: [] }), []);
  const setDeaf = useCallback((deaf) => { voice.setDeaf(deaf); setAudio((a) => ({ ...a, deaf })); }, []);
  useEffect(() => { if (audio.mic && !micAllowed) { wantMic.current = false; voice.setMic(false); setAudio((a) => ({ ...a, mic: false })); } }, [audio.mic, micAllowed]);

  const value = useMemo(() => ({
    config, refreshConfig, me, setMe, refreshMe, fatal, boot, toast, say, attempt, emit, socket: sock, online,
    room, joinRoom, leaveRoom, toggleMember, audio, setMic, setDeaf, retryVoice, askMic, setAskMic, seat, unblockAudio: voice.unblock, game, setGame, gamesTick, fx, setFx, clearChat, offer, setOffer, setRoom,
  }), [fx, setFx, clearChat, offer, config, refreshConfig, me, refreshMe, fatal, boot, toast, say, attempt, emit, online, room, joinRoom, leaveRoom, toggleMember, audio, setMic, setDeaf, retryVoice, askMic, seat, game, gamesTick]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
