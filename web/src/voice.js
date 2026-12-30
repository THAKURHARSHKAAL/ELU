// One live audio connection at a time, driven by the room state in store.jsx.
let room = null, box = null, deaf = false, turn = 0;

const micError = (e) => new Error(e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for ELU in your phone or browser settings'
  : e.name === 'NotFoundError' ? 'No microphone found on this device' : e.name === 'NotReadableError' ? 'Another app is using your microphone. Close it and try again' : 'Your microphone didn’t start. Check it and try again');

/** The voice code is big, so the app fetches it while nothing else is going on. */
export const warm = () => import('livekit-client');
/** Joins a room's audio and keeps it joined. `renew` gets a fresh pass from the server after a drop.
 *  onState gets 'connecting', 'on', 'again' (reconnecting) or 'lost'. */
export async function connect(pass, { renew, onState, onReady, onSpeaking, onBlocked }) {
  const old = disconnect();
  const mine = ++turn, here = () => mine === turn;
  onState('connecting');
  await old;
  const { Room, RoomEvent, Track, DisconnectReason } = await warm();
  if (!here()) return;
  let tries = 0;
  const open = async (p) => {
    const r = room = new Room({ adaptiveStream: false, dynacast: false, disconnectOnPageLeave: true, audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    box?.remove(); box = document.createElement('div'); box.hidden = true; document.body.append(box);
    r.on(RoomEvent.TrackSubscribed, (t) => { if (t.kind !== Track.Kind.Audio) return; const el = t.attach(); el.muted = deaf; el.dataset.sid = t.sid; box?.append(el); })
      .on(RoomEvent.TrackUnsubscribed, (t) => { t.detach(); box?.querySelector(`[data-sid="${t.sid}"]`)?.remove(); })
      .on(RoomEvent.ActiveSpeakersChanged, (list) => onSpeaking(new Set(list.map((x) => Number(x.identity)))))
      .on(RoomEvent.AudioPlaybackStatusChanged, () => onBlocked(!r.canPlaybackAudio))
      .on(RoomEvent.Reconnecting, () => here() && onState('again'))
      .on(RoomEvent.Reconnected, () => { if (here()) { onState('on'); onReady(false); } })
      .on(RoomEvent.Disconnected, (why) => { if (here() && room === r) { room = null; if (why === DisconnectReason.DUPLICATE_IDENTITY) onState('lost'); else again(); } });
    await r.connect(p.url, p.token);
    if (!here()) { r.disconnect(); return; }
    tries = 0; onState('on'); onReady(true);
  };
  const again = async () => {
    onSpeaking(new Set());
    if (++tries > 5) { onState('lost'); return; }
    onState('again');
    await new Promise((ok) => setTimeout(ok, Math.min(8000, 700 * 2 ** tries)));
    if (!here()) return;
    try { const p = await renew(); if (here()) await open(p); } catch { if (here()) { room = null; again(); } }
  };
  try { await open(pass); } catch { if (here()) { room = null; again(); } }
}
export async function disconnect() {
  turn++; stopDemo();
  const r = room;
  room = null; box?.remove(); box = null;
  await r?.disconnect();
}
export const unblock = () => room?.startAudio();
/** Turns the room's sound off for you only. */
export function setDeaf(on) { deaf = on; for (const el of box?.children || []) el.muted = on; }

export async function setMic(on) {
  if (demo) return demoMic(on);
  const me = room?.localParticipant;
  if (!me) { if (on) throw new Error('Voice is still connecting. Try again in a moment'); return; }
  // The server grants speaking just after you sit down; give that a moment to arrive.
  for (let i = 0; on && !me.permissions?.canPublish && i < 30; i++) await new Promise((ok) => setTimeout(ok, 100));
  try { await me.setMicrophoneEnabled(on); } catch (e) { throw micError(e); }
}

// ---- The demo on one phone: your microphone really opens and your ring moves, but there's nobody to send it to. ----
let demo = null;
export function connectDemo(myId, { onState, onSpeaking }) { disconnect(); demo = { myId, onSpeaking }; onState('on'); }
async function demoMic(on) {
  const d = demo;
  closeDemo(d);
  if (!on) return;
  try { d.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { throw micError(e); }
  d.ctx = new AudioContext();
  const ear = d.ctx.createAnalyser(), buf = new Float32Array(1024);
  ear.fftSize = 1024; d.ctx.createMediaStreamSource(d.stream).connect(ear);
  let talking = false, quiet = 0;
  d.timer = setInterval(() => {
    ear.getFloatTimeDomainData(buf);
    const loud = Math.sqrt(buf.reduce((n, x) => n + x * x, 0) / buf.length) > 0.015;
    quiet = loud ? 0 : quiet + 1;
    const now = loud || (talking && quiet < 5);
    if (now !== talking) { talking = now; d.onSpeaking(new Set(now ? [d.myId] : [])); }
  }, 100);
}
function closeDemo(d) { if (!d) return; clearInterval(d.timer); d.stream?.getTracks().forEach((t) => t.stop()); d.ctx?.close(); d.stream = d.ctx = null; d.onSpeaking(new Set()); }
function stopDemo() { closeDemo(demo); demo = null; }
