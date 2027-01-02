import { RoomIcon } from '../roomicon.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DoorOpen, Flag, Heart, ImagePlus, MessageCircle, Send, Share2, Lock, Play, Trash2, Users, Video, X } from 'lucide-react';
import { api, get, post } from '../api.js';
import { useApp } from '../store.jsx';
import { mediaUrl, uploadMedia } from '../media.js';
import { photoUrl } from '../photo.js';
import { Avatar, Empty, Go, Loaded, Name, Page, ReportSheet, Sheet, Tabs, ago, useLoad } from '../ui.jsx';
import { ShareSheet } from '../room/Share.jsx';

/** A photo or video, full screen. */
export function Big({ m, onClose }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} className="big-view" aria-label={m.kind === 'video' ? 'Video' : 'Photo'} onClose={onClose} onClick={() => ref.current.close()}><button className="icon" aria-label="Close"><X /></button><img src={mediaUrl(m.id)} alt="" /></dialog>;
}
export function Media({ list }) {
  const [big, setBig] = useState(null);
  if (!list?.length) return null;
  return <><div className={`media n${list.length}`}>{list.map((m) => (m.kind === 'video'
    ? <video key={m.id} src={`${mediaUrl(m.id)}#t=0.1`} controls playsInline preload="metadata" />
    : <button key={m.id} onClick={() => setBig(m)} aria-label="Open photo"><img src={mediaUrl(m.id)} alt="" loading="lazy" /></button>))}</div>
    {big && <Big m={big} onClose={() => setBig(null)} />}</>;
}
export const RoomCard = ({ r }) => <span className="share-room"><span className={`thumb cat-${r.category}`}><i><RoomIcon e={r.emoji} /></i>{r.photo && <img src={photoUrl(r.photo)} alt="" />}</span><span><b>{r.locked && <Lock size={14} aria-label="Locked" />}<bdi>{r.title}</bdi></b><small><Users size={13} /> {r.count} here now</small></span></span>;

export function Moment({ m, reload }) {
  const { me } = useApp(), [report, setReport] = useState(false), [talk, setTalk] = useState(false), [share, setShare] = useState(false);
  return (
    <article className="moment">
      <header><Link to={`/u/${m.user.id}`} className="row-main"><Avatar user={m.user} /><span><Name user={m.user} /><small>{ago(m.at)}</small></span></Link>
        {m.user.id === me.id ? <Go className="icon" aria-label="Delete" onClick={async () => { if (confirm('Delete this moment?')) { await api('DELETE', `/moments/${m.id}`); await reload(); } }}><Trash2 size={18} /></Go>
          : <button className="icon" aria-label="Report" onClick={() => setReport(true)}><Flag size={18} /></button>}</header>
      {m.text && <p translate="no" dir="auto">{m.text}</p>}
      <Media list={m.media} />
      {m.room && <Link className="room-link" to={`/room/${m.room.id}`}><RoomCard r={m.room} /><b className="btn small">Join</b></Link>}
      <div className="m-foot"><Go className={`like ${m.liked ? 'on' : ''}`} aria-pressed={m.liked} aria-label={`Like, ${m.likes}`} onClick={async () => { await post(`/moments/${m.id}/like`); await reload(); }}><Heart size={18} fill={m.liked ? 'currentColor' : 'none'} />{m.likes}</Go>
        <button className="like" onClick={() => setTalk(true)} aria-label={`Comments, ${m.comments}`}><MessageCircle size={18} />{m.comments}</button><button className="like" onClick={() => setShare(true)} aria-label={`Share, ${m.shares}`}><Share2 size={18} />{m.shares}</button></div>
      {talk && <Comments m={m} onClose={() => { setTalk(false); reload(); }} />}{share && <ShareSheet moment={m} onShared={reload} onClose={() => setShare(false)} />}
      {report && <ReportSheet type="moment" id={m.id} onClose={() => setReport(false)} />}
    </article>
  );
}

function Comments({ m, onClose }) {
  const load = useLoad(`/moments/${m.id}/comments`), [text, setText] = useState(''), { attempt } = useApp(), end = useRef(null), n = load.data?.length;
  useEffect(() => { if (n) end.current?.scrollIntoView({ block: 'nearest' }); }, [n]);
  return <Sheet title="Comments" onClose={onClose}>
    <Loaded load={load}>{(l) => l.length ? <div className="list comments">{l.map((c) => <div className="row" key={c.id}><Link className="row-main" to={`/u/${c.user.id}`}><Avatar user={c.user} size={38} /></Link><span className="room-text"><Name user={{ ...c.user, family: null }} /><p translate="no" dir="auto">{c.text}</p><small>{ago(c.at)}</small></span>{c.mine && <Go className="icon" aria-label="Delete" onClick={async () => load.setData(await api('DELETE', `/moments/${m.id}/comments/${c.id}`))}><Trash2 size={16} /></Go>}</div>)}<span ref={end} /></div> : <p className="muted center">No comments yet. Write the first one.</p>}</Loaded>
    <form className="comment-bar" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (!t) return; setText(''); attempt(async () => { try { load.setData(await post(`/moments/${m.id}/comments`, { text: t })); } catch (x) { setText(t); throw x; } }); }}><input value={text} onChange={(e) => setText(e.target.value)} maxLength="300" placeholder="Write a comment" aria-label="Write a comment" enterKeyHint="send" /><button className="icon solid" disabled={!text.trim()} aria-label="Send"><Send size={19} /></button></form>
  </Sheet>;
}

const PHOTOS = 4;
function Composer({ onPosted }) {
  const { room, attempt, say } = useApp(), [text, setText] = useState(''), [media, setMedia] = useState([]), [share, setShare] = useState(null), [busy, setBusy] = useState(null); // busy: how far along, 0 to 1
  const video = media.some((m) => m.kind === 'video'), full = video || media.length >= PHOTOS;
  const add = async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    setBusy(0);
    await attempt(async () => {
      for (const f of files.slice(0, PHOTOS - media.length)) { const m = await uploadMedia(f, setBusy); setMedia((l) => [...l, m]); }
      if (files.length > PHOTOS - media.length) say('Up to four photos in one moment');
    });
    setBusy(null);
  };
  const addRoom = async () => {
    const r = room?.state ? { ...room.state, count: room.state.members.length } : (await get('/rooms/mine')).own[0];
    if (!r) throw new Error('Open a room first, then you can share it here');
    setShare(r);
  };
  return <div className="composer">
    <textarea rows="2" maxLength="500" value={text} onChange={(e) => setText(e.target.value)} placeholder="What’s going on?" aria-label="New moment" />
    {media.length > 0 && <div className="picked">{media.map((m) => <span key={m.id}>{m.kind === 'video' ? <><video src={`${mediaUrl(m.id)}#t=0.1`} muted playsInline preload="auto" /><i><Play size={18} fill="currentColor" /></i></> : <img src={mediaUrl(m.id)} alt="" />}<button className="icon" aria-label="Remove" onClick={() => setMedia(media.filter((x) => x !== m))}><X size={16} /></button></span>)}</div>}
    {share && <div className="room-link"><RoomCard r={share} /><button className="icon" aria-label="Remove" onClick={() => setShare(null)}><X size={18} /></button></div>}
    {busy !== null && <div className="making" role="status"><span>{busy > 0 ? 'Making your video smaller…' : 'Uploading…'}</span><progress value={busy || undefined} max="1" /></div>}
    <small>Up to 4 photos, or one video of 60 seconds at most.</small>
    <div className="add-row">
      <label className="pill a-photo" aria-disabled={full || busy !== null}><ImagePlus size={18} />Photo<input type="file" accept="image/*" multiple disabled={full || busy !== null} onChange={add} /></label>
      <label className="pill a-video" aria-disabled={media.length > 0 || busy !== null}><Video size={18} />Video<input type="file" accept="video/*" disabled={media.length > 0 || busy !== null} onChange={add} /></label>
      <Go className="pill a-room" disabled={!!share} onClick={addRoom}><DoorOpen size={18} />Room</Go>
      <Go className="btn small" disabled={busy !== null || (!text.trim() && !media.length && !share)} onClick={async () => { await post('/moments', { text, media: media.map((m) => m.id), ...(share && { roomId: share.id }) }); setText(''); setMedia([]); setShare(null); await onPosted(); }}>Post</Go>
    </div>
  </div>;
}
export function Moments() {
  const [tab, setTab] = useState(''), load = useLoad(`/moments${tab}`);
  return (
    <Page title="Moments">
      <Composer onPosted={load.reload} />
      <Tabs value={tab} onChange={setTab} items={[['', 'Everyone'], ['?following=1', 'Following']]} />
      <Loaded load={load}>{(l) => l.length ? l.map((m) => <Moment key={m.id} m={m} reload={load.reload} />) : <Empty title="No moments yet"><p>{tab ? 'Follow people to see their moments here.' : 'Be the first to post.'}</p></Empty>}</Loaded>
    </Page>
  );
}
