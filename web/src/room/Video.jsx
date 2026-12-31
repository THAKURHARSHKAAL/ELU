// The video hall: a YouTube video that plays at the same second on every phone in the room.
import { useEffect, useRef, useState } from 'react';
import { ExternalLink, ListVideo, Pause, Play, Plus, SkipForward, X } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Empty, Go, Sheet } from '../ui.jsx';
import { tr } from '../i18n/index.js';

/** The 11 letters that name a YouTube video, from any kind of YouTube link. */
export const videoId = (text) => /(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed|v)\/)([\w-]{11})(?![\w-])/.exec(text)?.[1] || (/^[\w-]{11}$/.test(text.trim()) ? text.trim() : '');
let api;
const youtube = () => (api ??= new Promise((ok, no) => {
  if (window.YT?.Player) return ok(window.YT);
  window.onYouTubeIframeAPIReady = () => ok(window.YT);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; s.remove(); no(new Error('YouTube didn’t load. Check your internet')); }; document.head.append(s);
}));
/** In the Android app YouTube opens inside ELU, with a button that brings the video here. */
async function browse() {
  const { Capacitor, registerPlugin } = await import('@capacitor/core');
  if (!Capacitor.isPluginAvailable('EluWatch')) return null;
  watch ??= { plugin: registerPlugin('EluWatch') };
  return watch.plugin.pick({ button: tr('Play in the room') });
}
let watch;
const Thumb = ({ v }) => <img src={`https://i.ytimg.com/vi/${v}/mqdefault.jpg`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />;

export function VideoHall({ v, clock, may }) {
  const { emit, say, audio } = useApp(), box = useRef(null), player = useRef(null), [ready, setReady] = useState(false), [err, setErr] = useState(''), [title, setTitle] = useState(''), [list, setList] = useState(false), [add, setAdd] = useState(false);
  const now = v.now, live = useRef({}); live.current = { now, clock, may };
  /** The second everyone should see. */
  const want = () => { const { now: n, clock: c } = live.current; return !n ? 0 : Math.max(0, (n.paused ?? Date.now() + c - n.at) / 1000); };
  const follow = () => {
    const p = player.current, n = live.current.now; if (!p?.getPlayerState || !n) return;
    const s = p.getPlayerState(), t = want(), length = p.getDuration?.() || 0;
    if (n.paused !== null) { if (s === 1 || s === 3) p.pauseVideo(); if (Math.abs(p.getCurrentTime() - t) > 1) p.seekTo(t, true); return; }
    if (length && t > length + 3) { if (live.current.may) emit('room:video', { do: 'next', id: n.key }).catch(() => {}); return; }
    if (s !== 1 && s !== 3 && s !== 0) p.playVideo();
    if (Math.abs(p.getCurrentTime() - t) > 2.5 && s !== 3 && s !== 0) p.seekTo(t, true);
  };
  const key = now?.key;
  useEffect(() => {
    if (!key) return; let on = true; setErr(''); setReady(false); setTitle('');
    const el = document.createElement('div'); box.current.append(el);
    youtube().then((YT) => { if (!on) return;
      player.current = new YT.Player(el, { videoId: live.current.now.video, width: '100%', height: '100%', playerVars: { autoplay: 1, playsinline: 1, controls: 0, disablekb: 1, rel: 0, fs: 0, start: Math.floor(want()), origin: location.origin },
        events: { onReady: () => { setReady(true); setTitle(player.current.getVideoData?.().title || ''); follow(); },
          onError: () => setErr('YouTube doesn’t allow this video in other apps'),
          onStateChange: (e) => { if (e.data === 1) setTitle(player.current.getVideoData?.().title || ''); if (e.data === 0 && live.current.may) emit('room:video', { do: 'next', id: key }).catch(() => {}); } } });
    }).catch((e) => on && setErr(e.message));
    const t = setInterval(follow, 2000);
    return () => { on = false; clearInterval(t); try { player.current?.destroy(); } catch { /* already gone */ } player.current = null; box.current?.replaceChildren(); };
  }, [key]); // eslint-disable-line
  useEffect(() => { follow(); }, [now?.at, now?.paused]); // eslint-disable-line
  useEffect(() => { if (ready) player.current?.[audio.deaf ? 'mute' : 'unMute']?.(); }, [ready, audio.deaf]);
  const pick = async () => { const r = await browse(); if (r === null) setAdd(true); else if (r.url) await send(r.url, r.title); };
  const send = async (url, name = '') => { const id = videoId(url); if (!id) throw new Error('This isn’t a YouTube video link'); await emit('room:video', { do: 'add', video: id, title: name.replace(/ - YouTube$/, '') }); setAdd(false); say(now ? 'Added to the line' : 'Starting for everyone'); };
  const skip = (d) => () => emit('room:video', { do: 'seek', pos: (want() + d) * 1000 });
  return <section className="hall" aria-label="Video hall">
    <div className="screen"><div ref={box} className="yt" />
      {!now && <div className="screen-off"><ListVideo size={34} /><b>Watch together</b><small>{may ? 'Pick a YouTube video. It plays for everyone here at the same time.' : 'People on seats choose the videos.'}</small>{may && <Go className="btn small" onClick={pick}><Plus size={17} />Pick a video</Go>}</div>}
      {now && !ready && !err && <div className="screen-off"><div className="loading" /></div>}
      {err && <div className="screen-off"><b>{err}</b><div className="grid2"><a className="btn small" href={`https://www.youtube.com/watch?v=${now.video}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Open on YouTube</a>{may && <Go className="btn small ghost" onClick={() => emit('room:video', { do: 'next', id: now.key })}>Next video</Go>}</div></div>}
    </div>
    <div className="hall-bar"><span className="hall-title">{now ? <><b translate="no">{title || now.title || 'YouTube'}</b><small>{`From ${now.by}`}</small></> : <b>Video hall</b>}</span>
      {may && now && <><Go className="icon" aria-label="Back 10 seconds" onClick={skip(-10)}>−10</Go><Go className="icon" aria-label={now.paused === null ? 'Pause for everyone' : 'Play for everyone'} onClick={() => emit('room:video', { do: now.paused === null ? 'pause' : 'resume' })}>{now.paused === null ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</Go><Go className="icon" aria-label="Forward 10 seconds" onClick={skip(10)}>+10</Go></>}
      <button className="icon" aria-label={`Videos in line: ${v.queue.length}`} onClick={() => setList(true)}><ListVideo />{v.queue.length > 0 && <em>{v.queue.length}</em>}</button>
      {may && <Go className="icon" aria-label="Close the video hall" onClick={async () => { if (confirm('Close the video hall for everyone?')) await emit('room:video', { do: 'close' }); }}><X /></Go>}</div>
    {list && <Sheet title="Videos in line" onClose={() => setList(false)}>{may && <Go onClick={pick}><Plus size={18} />Add a video</Go>}
      {v.queue.length ? <div className="list">{v.queue.map((x) => <div className="row vid-row" key={x.key}><Thumb v={x.video} /><span className="room-text"><b translate="no">{x.title || 'YouTube'}</b><small>{`From ${x.by}`}</small></span>{may && <><Go className="icon" aria-label="Play now" onClick={() => emit('room:video', { do: 'play', id: x.key })}><Play size={18} fill="currentColor" /></Go><Go className="icon" aria-label="Remove" onClick={() => emit('room:video', { do: 'remove', id: x.key })}><X size={18} /></Go></>}</div>)}</div> : <Empty title="No more videos in line"><p>The next video starts by itself when one ends.</p></Empty>}
      {may && now && v.queue.length > 0 && <Go className="btn ghost" onClick={() => emit('room:video', { do: 'next', id: now.key })}><SkipForward size={18} />Skip to the next</Go>}</Sheet>}
    {add && <AddLink send={send} onClose={() => setAdd(false)} />}
  </section>;
}
function AddLink({ send, onClose }) {
  const [url, setUrl] = useState('');
  return <Sheet title="Pick a video" onClose={onClose}><p>Open YouTube, tap Share on a video, copy the link and paste it here.</p>
    <a className="btn ghost" href="https://m.youtube.com" target="_blank" rel="noopener noreferrer"><ExternalLink size={18} />Open YouTube</a>
    <label>Video link<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/…" autoComplete="off" /></label>
    <Go disabled={!videoId(url)} onClick={() => send(url)}>Play in the room</Go></Sheet>;
}
