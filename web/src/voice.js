// One live audio connection at a time, driven by the room state in store.jsx.
let room = null, box = null;

export async function connect({ url, token }, { onReady, onSpeaking, onBlocked, onLost }) {
  await disconnect();
  const { Room, RoomEvent, Track } = await import('livekit-client');
  const r = room = new Room({ adaptiveStream: false, dynacast: false, audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  box = document.createElement('div');
  box.hidden = true;
  document.body.append(box);
  r.on(RoomEvent.TrackSubscribed, (t) => { if (t.kind === Track.Kind.Audio) { const el = t.attach(); el.dataset.sid = t.sid; box?.append(el); } })
    .on(RoomEvent.TrackUnsubscribed, (t) => { t.detach(); box?.querySelector(`[data-sid="${t.sid}"]`)?.remove(); })
    .on(RoomEvent.ActiveSpeakersChanged, (list) => onSpeaking(new Set(list.map((p) => Number(p.identity)))))
    .on(RoomEvent.AudioPlaybackStatusChanged, () => onBlocked(!r.canPlaybackAudio))
    .on(RoomEvent.Reconnected, onReady)
    .on(RoomEvent.Disconnected, () => { if (room === r) onLost(); });
  await r.connect(url, token);
  if (room !== r) { r.disconnect(); return; }
  onReady();
}
export async function disconnect() {
  const r = room;
  room = null; box?.remove(); box = null;
  await r?.disconnect();
}
export const unblock = () => room?.startAudio();

export async function setMic(on) {
  const me = room?.localParticipant;
  if (!me) { if (on) throw new Error('Voice is still connecting. Try again in a moment'); return; }
  // The server grants speaking just after you sit down; give that a moment to arrive.
  for (let i = 0; on && !me.permissions?.canPublish && i < 30; i++) await new Promise((ok) => setTimeout(ok, 100));
  try { await me.setMicrophoneEnabled(on); } catch (e) {
    throw new Error(e.name === 'NotAllowedError' ? 'Allow the microphone in your browser or phone settings' : 'Your microphone didn’t start. Check it and try again');
  }
}
