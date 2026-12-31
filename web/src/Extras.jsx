// Language and music controls used on several screens.
import { useEffect, useState } from 'react';
import { Languages, Music2, VolumeOff } from 'lucide-react';
import { ROOM_MUSIC } from '../../server/src/music.js';
import { LANGS, getLang, langsOf, onLang, setLang } from './i18n/index.js';
import { playMusic, setVolume } from './music.js';
import { wake } from './audio.js';
import { useApp } from './store.jsx';
import { Go, Sheet } from './ui.jsx';

/** Draws again when the language changes. */
export function useLang() { const [l, set] = useState(getLang()); useEffect(() => onLang(set), []); return l; }
export function LangPill() {
  const l = useLang();
  return <label className="pill lang-pill"><Languages size={16} /><select aria-label="Language" value={l} onChange={(e) => setLang(e.target.value)}>{LANGS.map(([id, name]) => <option key={id} value={id} translate="no">{name}</option>)}</select></label>;
}
/** country: only the languages used there. Otherwise all of them. */
export function LangPick({ country }) {
  const l = useLang(), list = country ? langsOf(country) : LANGS.map(([id]) => id);
  return <fieldset className="lang-pick"><legend>Language</legend><div>{LANGS.filter(([id]) => list.includes(id)).sort((a, b) => list.indexOf(a[0]) - list.indexOf(b[0])).map(([id, name]) => <button type="button" key={id} className={`l-${id}`} aria-pressed={id === l} onClick={() => setLang(id)} translate="no" lang={id}>{name}</button>)}</div></fieldset>;
}

// ---- App music: on or off for this phone ----
const OFF = 'elu-music-off', VOL = 'elu-room-vol', heard = new Set();
export const musicOn = () => localStorage.getItem(OFF) !== '1';
export function setMusicOn(on) { if (on) { localStorage.removeItem(OFF); wake(); } else localStorage.setItem(OFF, '1'); heard.forEach((fn) => fn()); }
const roomVol = () => { const v = Number(localStorage.getItem(VOL) ?? 60); return v >= 0 && v <= 100 ? v : 60; };
function useMusicSettings() { const [, draw] = useState(0); useEffect(() => { const fn = () => draw((n) => n + 1); heard.add(fn); return () => heard.delete(fn); }, []); return { on: musicOn(), vol: roomVol() }; }
export function MusicPill() {
  const { on } = useMusicSettings();
  return <button type="button" className="pill" aria-pressed={on} aria-label={on ? 'Turn music off' : 'Turn music on'} onClick={() => setMusicOn(!on)}>{on ? <Music2 size={16} /> : <VolumeOff size={16} />}</button>;
}
/** The tune on the start and login screens. */
export function useTune(id) { const { on } = useMusicSettings(); useEffect(() => { setVolume(0.42); playMusic(on ? { id } : null); }, [on, id]); useEffect(() => () => playMusic(null), []); }

/** Decides what plays: a room's own music, or else ELU's tune. It goes quiet under voices. */
export function Soundtrack({ path }) {
  const { room, audio } = useApp(), { on, vol } = useMusicSettings();
  const m = room?.state.music, offset = room ? room.clock || 0 : 0, talk = audio.speaking.size > 0 || audio.mic;
  const inGame = /^\/(play|games\/)/.test(path), quiet = audio.deaf || vol === 0;
  const id = room ? (m && !quiet && !room.state.video?.now ? m.track : null) : on ? (inGame ? 'game' : 'home') : null, at = room ? m?.at : undefined;
  useEffect(() => { setVolume(room ? (vol / 100) * (talk ? 0.3 : 1) : inGame ? 0.28 : 0.3); }, [!!room, vol, talk, inGame]); // eslint-disable-line
  useEffect(() => { playMusic(id ? { id, at, offset } : null); }, [id, at]); // eslint-disable-line
  return null;
}
const Bars = () => <span className="bars" aria-hidden="true"><i /><i /><i /><i /></span>;
/** Under the room's title: what's playing, or an invitation to start it. */
export function NowPlaying({ music, may, onOpen }) {
  const t = music && ROOM_MUSIC.find((x) => x.id === music.track);
  if (!t && !may) return null;
  return <button className={`now-playing ${t ? 'on' : ''}`} onClick={onOpen}>{t ? <><span>{t.icon}</span><b>{t.name}</b><Bars /></> : <><Music2 size={15} /><b>Play music</b></>}</button>;
}
export function MusicSheet({ music, may, onClose }) {
  const { emit } = useApp(), { vol } = useMusicSettings();
  return <Sheet title="Room music" onClose={onClose}>
    {may ? <p>Everyone in the room hears what you pick.</p> : <p>The host and people on seats choose the music. Take a seat to pick.</p>}
    <div className="music-grid">{ROOM_MUSIC.map((t) => <Go key={t.id} className={`mu-${t.id}`} aria-pressed={music?.track === t.id} disabled={!may} onClick={() => emit('room:music', { track: t.id })}><i>{t.icon}</i><b>{t.name}</b>{music?.track === t.id && <Bars />}</Go>)}</div>
    <label className="vol">Volume for you<input type="range" min="0" max="100" step="5" value={vol} onChange={(e) => { localStorage.setItem(VOL, e.target.value); heard.forEach((fn) => fn()); }} /></label>
    <small>Music gets softer by itself when someone talks.</small>
    {may && music && <Go className="btn ghost" onClick={async () => { await emit('room:music', { track: null }); onClose(); }}>Stop the music</Go>}
  </Sheet>;
}
