import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, DoorOpen, Flame, Lock, Plus, Search, X } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Avatar, Empty, Face, Go, Loaded, Name, Page, PhotoButton, Sheet, Tick, useLoad } from '../ui.jsx';
import { photoUrl } from '../photo.js';
import { flag } from '../countries.js';

export const CAT = { chat: 'Chat', music: 'Music', games: 'Games', karaoke: 'Karaoke', friends: 'Friends', pk: 'PK battle' };
const ICONS = ['☕', '🎵', '🎮', '🎤', '💬', '🌙', '🔥', '🌈', '🏏', '⚽', '📚', '🎬'];

const LISTS = [['hot', 'Hot'], ['top', 'Top'], ['new', 'New'], ['following', 'Following'], ['mine', 'Mine']];
const NONE = {
  hot: ['It’s quiet here', 'Start a room and invite your friends.'], top: ['It’s quiet here', 'Start a room and invite your friends.'], new: ['No new rooms yet', 'Be the first to start one.'],
  following: ['No one you follow is hosting', 'Follow hosts you like and their rooms show up here.'], mine: ['You have no rooms yet', 'Start a room and invite your friends.'],
};
const short = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
/** From 28 December to 7 January. */
function newYear() { const d = new Date(), m = d.getMonth(); return m === 11 && d.getDate() >= 28 ? d.getFullYear() + 1 : m === 0 && d.getDate() <= 7 ? d.getFullYear() : 0; }

function Slides({ children }) {
  const ref = useRef(null), [at, setAt] = useState(0), list = children.filter(Boolean);
  return <><div className="slides" ref={ref} onScroll={(e) => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth) * (list.length - 1))); }}>{list}</div>
    <div className="dots" aria-hidden="true">{list.map((_, i) => <i key={i} className={i === at ? 'on' : ''} />)}</div></>;
}
export function Home() {
  const { me, refreshMe, say } = useApp(), nav = useNavigate(), year = newYear();
  const [list, setList] = useState('hot'), [cat, setCat] = useState(''), [country, setCountry] = useState('');
  const [searching, setSearching] = useState(false), [q, setQ] = useState(''), [find, setFind] = useState(''), [create, setCreate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const params = new URLSearchParams({ ...(['mine', 'following'].includes(list) ? { [list]: 1 } : { sort: list }), ...(cat && { category: cat }), ...(country && { country }), ...(find && { q: find }) });
  const load = useLoad(`/rooms?${params}`), around = useLoad('/home');
  useEffect(() => { const t = setInterval(() => { load.reload(); around.reload(); }, 10_000); return () => clearInterval(t); }, [load.reload, around.reload]);
  const { friends = [], countries = [], top = [], families = [], couple, myRoom } = around.data || {};
  const filtered = cat || country || find, ranked = !filtered && (list === 'hot' || list === 'top');
  return (
    <Page className="home">
      <header className="home-top">
        <Link to="/me" aria-label="My profile"><Avatar user={me} size={42} /></Link>
        <span className="hello"><Name user={{ ...me, level: 0, family: null }} /><small>{me.handle ? `@${me.handle}` : `ID ${me.eluId}`}</small></span>
        <button className="icon" aria-label={myRoom ? 'My room' : 'Create my room'} onClick={() => (myRoom ? nav(`/room/${myRoom}`) : setCreate(true))}><DoorOpen /></button>
        <button className="icon" aria-label={searching ? 'Close search' : 'Search'} aria-expanded={searching} onClick={() => { setSearching(!searching); setQ(''); }}>{searching ? <X /> : <Search />}</button>
        <Link className="icon" to="/alerts" aria-label="Notifications"><Bell />{me.alerts > 0 && <em>{me.alerts}</em>}</Link>
      </header>
      {searching && <><div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Room name, host or room ID" aria-label="Search rooms" autoFocus /></div><Link className="btn ghost small" to="/people">Search for people instead</Link></>}

      {!searching && <>
        <Slides>
          {year > 0 && <button key="ny" className="slide s-year" onClick={() => setCreate(true)}><span className="sparks" aria-hidden="true"><i /><i /><i /></span><span><b>Hello, {year}!</b><small>Start a New Year party room</small><span className="btn small">Open a room</span></span><i><Face avatar="c:froggo" moving /></i></button>}
          <div key="coins" className="slide s-coins"><span><b>{me.dailyReady ? 'Your daily coins are ready' : 'Coins claimed today'}</b><small>{me.dailyReady ? 'Free coins for games, every day' : 'Come back tomorrow for more'}</small>
            {me.dailyReady ? <Go className="btn small" onClick={async () => { await post('/me/daily'); await refreshMe(); say('Coins added'); }}>Claim</Go> : <Link className="btn small" to="/games">Play now</Link>}</span><i>🪙</i></div>
          <Link key="play" className="slide s-play" to="/games"><span><b>Ludo with friends</b><small>Two to four players, or practise with bots</small><span className="btn small">Open games</span></span><i>🎲</i></Link>
          <Link key="tick" className="slide s-tick" to="/verified"><span><b>{me.verified ? 'You’re verified' : 'Get the blue badge'}</b><small>With two exclusive characters</small><span className="btn small">See more</span></span><i><Face avatar="c:draco" moving /></i></Link>
        </Slides>
        <nav className="trio" aria-label="Rankings">
          <Link to="/cp" className="t-cp"><b>CP</b><i className="gem">💖</i><span>{couple ? <><Avatar user={couple.a} size={38} /><Avatar user={couple.b} size={38} /></> : 'Find yours'}</span></Link>
          <Link to="/top" className="t-rank"><b>Rank</b><i className="gem">🏆</i><span>{top.length ? top.map((x) => <Avatar key={x.user.id} user={x.user} size={32} />) : 'Be first'}</span></Link>
          <Link to="/families" className="t-fam"><b>Family</b><i className="gem">👑</i><span>{families.length ? families.map((x) => <i key={x.id} className="crest">{x.emoji}</i>) : 'Start one'}</span></Link>
        </nav>
        {friends.length > 0 && <section><h2>Friends in rooms</h2><div className="friends">{friends.map((f) => (
          <button key={f.user.id} onClick={() => nav(`/room/${f.roomId}`)} aria-label={`Join ${f.user.name} in ${f.title}`}><Avatar user={f.user} size={58} live /><b>{f.user.name}</b><small>{f.title}</small></button>))}</div></section>}
      </>}

      <div className="big-tabs">{LISTS.map(([id, l]) => <button key={id} aria-pressed={list === id} onClick={() => setList(id)}>{id === 'hot' && <Flame size={20} fill="currentColor" />}{l}</button>)}</div>
      <div className="chips">
        <select className="country" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country"><option value="">🌍 All countries</option>{[...new Set([country, ...countries])].filter(Boolean).map((c) => <option key={c} value={c}>{flag(c)} {c}</option>)}</select>
        {[['', 'All'], ...Object.entries(CAT)].map(([id, l]) => <button key={id} aria-pressed={cat === id} onClick={() => setCat(id)}>{l}</button>)}
      </div>
      <Loaded load={load}>{(rooms) => rooms.length ? <div className="covers">{rooms.map((r, i) => (
        <button key={r.id} className={`cover cat-${r.category} ${ranked && i < 3 ? `top${i + 1}` : ''}`} onClick={() => nav(`/room/${r.id}`)}>
          <span className="cover-art">{r.photo ? <img src={photoUrl(r.photo)} alt="" loading="lazy" /> : <i>{r.emoji}</i>}
            <span className="cover-tag">{r.pk ? 'PK live' : CAT[r.category]}</span>
            {ranked && i < 3 && <span className="medal" aria-label={`Number ${i + 1}`}>{i + 1}</span>}
            <span className="cover-foot"><span className="faces-row">{r.faces.map((f, k) => <i key={k}><Face avatar={f} /></i>)}</span>
              <span className="cover-count">{r.locked ? <Lock size={13} aria-label="Locked" /> : r.count > 0 && <span className="bars" aria-hidden="true"><i /><i /><i /></span>}{r.count}<span className="sr"> people</span></span></span></span>
          <span className="cover-name"><b>{r.title}</b><em aria-label={`Heat ${r.heat}`}><Flame size={14} fill="currentColor" />{short(r.heat)}</em></span>
          <small>{r.country && <>{flag(r.country)} </>}{r.hostName}{r.host.verified && <> <Tick size={13} /></>}{r.host.family && <> {r.host.family.emoji}</>}</small>
        </button>))}</div>
        : filtered ? <Empty title="No rooms match"><p>Try another country, type or search.</p><button className="btn" onClick={() => { setCat(''); setCountry(''); setQ(''); setFind(''); }}>Show all rooms</button></Empty>
          : <Empty title={NONE[list][0]}><p>{NONE[list][1]}</p><button className="btn" onClick={() => setCreate(true)}>Create a room</button></Empty>}</Loaded>
      <button className="fab" onClick={() => setCreate(true)}><Plus />New room</button>
      {create && <CreateRoom onClose={() => setCreate(false)} />}
    </Page>
  );
}
/** Choose, change or remove a room's cover photo. */
export const RoomPhoto = ({ value, onChange }) => <div className="room-photo">{value && <img src={photoUrl(value)} alt="Room cover" />}<PhotoButton onDone={onChange}>{value ? 'Change cover' : 'Add a cover photo'}</PhotoButton>{value && <button type="button" className="btn quiet small" onClick={() => onChange('')}>Remove</button>}</div>;
function CreateRoom({ onClose }) {
  const nav = useNavigate(), { me } = useApp();
  const [f, setF] = useState({ title: `${me.name}’s room`, category: 'chat', emoji: '☕', password: '', photo: '' });
  return (
    <Sheet title="New room" onClose={onClose}>
      <label>Name<input value={f.title} maxLength="40" onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <RoomPhoto value={f.photo} onChange={(photo) => setF((o) => ({ ...o, photo }))} />
      <fieldset className="faces"><legend>Icon</legend>{ICONS.map((x) => <button type="button" key={x} aria-pressed={x === f.emoji} aria-label={`Icon ${x}`} onClick={() => setF({ ...f, emoji: x })}>{x}</button>)}</fieldset>
      <label>Type<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{Object.entries(CAT).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      <label>Password (optional)<input value={f.password} maxLength="32" onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="Leave empty for an open room" autoComplete="off" /></label>
      <Go onClick={async () => { const r = await post('/rooms', { ...f, password: f.password || undefined }); nav(`/room/${r.id}`); }}>Create room</Go>
    </Sheet>
  );
}
