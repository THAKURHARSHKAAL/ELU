import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Lock, Plus, Search, Trophy, Users } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Empty, Go, Loaded, Page, Sheet, useLoad } from '../ui.jsx';

export const CAT = { chat: 'Chat', music: 'Music', games: 'Games', karaoke: 'Karaoke', friends: 'Friends', pk: 'PK battle' };
const ICONS = ['☕', '🎵', '🎮', '🎤', '💬', '🌙', '🔥', '🌈', '🏏', '⚽', '📚', '🎬'];

export function Home() {
  const { me } = useApp(), nav = useNavigate();
  const [cat, setCat] = useState(''), [q, setQ] = useState(''), [find, setFind] = useState(''), [create, setCreate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const params = new URLSearchParams({ ...(cat === 'mine' ? { mine: 1 } : cat && { category: cat }), ...(find && { q: find }) });
  const load = useLoad(`/rooms?${params}`);
  useEffect(() => { const t = setInterval(load.reload, 10_000); return () => clearInterval(t); }, [load.reload]);
  return (
    <Page title="Rooms" actions={<>
      <Link className="icon" to="/top" aria-label="Rankings"><Trophy /></Link>
      <Link className="icon" to="/alerts" aria-label="Notifications"><Bell />{me.alerts > 0 && <em>{me.alerts}</em>}</Link>
    </>}>
      <div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Room name, host or room ID" aria-label="Search rooms" /></div>
      <div className="chips">{[['', 'All'], ...Object.entries(CAT), ['mine', 'My rooms']].map(([id, l]) => <button key={id} aria-pressed={cat === id} onClick={() => setCat(id)}>{l}</button>)}</div>
      <Loaded load={load}>{(rooms) => rooms.length ? <div className="rooms">{rooms.map((r) => (
        <button key={r.id} className={`room-card cat-${r.category}`} onClick={() => nav(`/room/${r.id}`)}>
          <span className="room-emoji">{r.emoji}</span>
          <b>{r.title}</b><small>{r.hostName}</small>
          <span className="room-foot"><span className="faces-row">{r.faces.map((f, i) => <i key={i}>{f}</i>)}</span><span>{r.locked && <Lock size={14} aria-label="Locked" />}<Users size={14} />{r.count}</span></span>
        </button>))}</div>
        : <Empty title={cat === 'mine' ? 'You have no rooms yet' : find ? 'No rooms match' : 'It’s quiet here'}><p>Start a room and invite your friends.</p><button className="btn" onClick={() => setCreate(true)}>Create a room</button></Empty>}</Loaded>
      <button className="fab" onClick={() => setCreate(true)}><Plus />New room</button>
      {create && <CreateRoom onClose={() => setCreate(false)} />}
    </Page>
  );
}
function CreateRoom({ onClose }) {
  const nav = useNavigate(), { me } = useApp();
  const [f, setF] = useState({ title: `${me.name}’s room`, category: 'chat', emoji: '☕', password: '' });
  return (
    <Sheet title="New room" onClose={onClose}>
      <label>Name<input value={f.title} maxLength="40" onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <fieldset className="faces"><legend>Icon</legend>{ICONS.map((x) => <button type="button" key={x} aria-pressed={x === f.emoji} aria-label={`Icon ${x}`} onClick={() => setF({ ...f, emoji: x })}>{x}</button>)}</fieldset>
      <label>Type<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{Object.entries(CAT).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      <label>Password (optional)<input value={f.password} maxLength="32" onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="Leave empty for an open room" autoComplete="off" /></label>
      <Go onClick={async () => { const r = await post('/rooms', { ...f, password: f.password || undefined }); nav(`/room/${r.id}`); }}>Create room</Go>
    </Sheet>
  );
}
