import { RoomIcon } from '../roomicon.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, ChevronDown, DoorOpen, Flame, Lock, MessagesSquare, Plus, Search, Users } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Face, Go, Loaded, Page, Sheet, Tick, ago, nameColor, useLoad } from '../ui.jsx';
import { photoUrl } from '../photo.js';
import { GiftGrid, GiftIcon } from '../gifts.jsx';
import { COUNTRIES, flag } from '../countries.js';
import { CountryPick, codeOf, startCountry } from '../CountryPick.jsx';
import { CAT, CreateRoom } from './CreateRoom.jsx';
import { Events } from '../room/Events.jsx';
import { Crest } from './Social.jsx';
import { keepStar } from '../recent.js';
import { Framed, Night, newYear } from '../party.jsx';

const short = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const Heat = ({ n }) => <em className="hot" aria-label={`Heat ${n}`}><Flame size={14} fill="currentColor" />{short(n)}</em>;
/** The icon shows until the photo arrives, and stays if it never does. */
const Cover = ({ r }) => <><i><RoomIcon e={r.emoji} /></i>{r.photo && <img src={photoUrl(r.photo)} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} />}</>;

/** One room as a row, for lists and search. */
export const RoomRow = ({ r, go }) => (
  <Link className="row room-row" to={`/room/${r.id}`}>
    <span className={`thumb cat-${r.category}`}><Cover r={r} /></span>
    <span className="room-text"><b>{r.locked && <Lock size={14} aria-label="Locked" />}<bdi className={r.host?.svip >= 3 ? nameColor(r.host) : undefined}>{r.title}</bdi></b><small>{r.country && `${flag(r.country)} `}{r.rules || `${CAT[r.category]} with ${r.hostName}`}</small></span>
    <span className="room-busy">{r.count > 0 ? <><span className="busy"><Users size={14} />{r.count}</span><Heat n={r.heat} /></> : <small>Empty</small>}</span>
    {go && <span className="btn small">Go</span>}
  </Link>
);
const RoomCard = ({ r, place }) => (
  <Link className={`cover cat-${r.category} ${place ? `top${place}` : ''}`} to={`/room/${r.id}`}>
    <span className="cover-art"><Cover r={r} />
      <span className="cover-tag">{r.pk ? 'PK live' : CAT[r.category]}</span>
      {place > 0 && <><img className="edge" src={`/art/card${place}.webp`} alt="" draggable="false" /><span className="crest" aria-label={`Number ${place}`}>{place}</span></>}
      <span className="cover-foot"><span className="faces-row">{r.faces.map((f, k) => <i key={k}><Face avatar={f} /></i>)}</span>
        <span className="cover-count">{r.locked ? <Lock size={13} aria-label="Locked" /> : r.count > 0 && <span className="bars" aria-hidden="true"><i /><i /><i /></span>}{r.count}<span className="sr"> people</span></span></span></span>
    <span className="cover-name"><b translate="no">{r.title}</b><Heat n={r.heat} /></span>
    <small><i className="level">Lv {r.level}</i> {r.country && flag(r.country)} {r.host.family ? <span className="fam-chip">{r.host.family.emoji} <bdi>{r.host.family.name}</bdi></span> : <>{r.hostName}{r.host.verified && <> <Tick size={13} /></>}</>}</small>
  </Link>
);
const usePoll = (...loads) => useEffect(() => { const t = setInterval(() => { if (!document.hidden) loads.forEach((l) => l.reload()); }, 10_000); return () => clearInterval(t); }, loads.map((l) => l.reload));

function Slides({ children }) {
  const ref = useRef(null), [at, setAt] = useState(0), list = children.filter(Boolean);
  return <><div className="slides" ref={ref} onScroll={(e) => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth) * (list.length - 1))); }}>{list}</div>
    <div className="dots" aria-hidden="true">{list.map((_, i) => <i key={i} className={i === at ? 'on' : ''} />)}</div></>;
}

const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
/** The logo with its friends, a hello, and the quickest ways in. */
function Hello({ onGifts, onKaraoke }) {
  const { me } = useApp(), year = newYear();
  return <section className="hello-card"><Night />
    <div className="hello-top"><span><small>{year ? `Happy New Year ${year}` : hello()}</small><b translate="no">{me.name}</b></span><img src={year ? '/art/duo.webp' : '/crew/crew.webp'} alt="ELU" /></div>
    <nav className="quick" aria-label="Shortcuts">
      <Link to="/games" className="q-games"><img src="/crew/zed.webp" alt="" /><b>Games</b></Link>
      <Link to="/moments" className="q-moments"><img src="/crew/mimi.webp" alt="" /><b>Moments</b></Link>
      <button className="q-karaoke" onClick={onKaraoke}><img src="/crew/sunny.webp" alt="" /><b>Karaoke</b></button>
      <button className="q-gifts" onClick={onGifts}><img src="/gifts/rose.webp" alt="" /><b>Gifts</b></button>
      <Link to="/vip" className="q-vip"><img src="/gifts/crown.webp" alt="" /><b>VIP</b></Link>
    </nav></section>;
}
const TABS = [['mine', 'Mine'], ['', 'All'], ['world', 'World']];
export function Home() {
  const { me } = useApp(), nav = useNavigate(), [params, setParams] = useSearchParams(), tab = params.get('tab') || '';
  const around = useLoad('/home'), [sheet, setSheet] = useState(''), [land, setLand] = useState(''), myRoom = around.data?.myRoom;
  usePoll(around);
  const mine = () => (myRoom ? nav(`/room/${myRoom}`) : setSheet('create'));
  return (
    <Page className="home">
      <header className="home-top">
        <nav className="home-tabs" aria-label="Rooms">{TABS.map(([id, l]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setParams(id ? { tab: id } : {}, { replace: true }); scrollTo(0, 0); }}>{l}</button>)}</nav>
        <button className="icon" disabled={!around.data} aria-label={myRoom ? 'My room' : 'Create my room'} onClick={mine}><DoorOpen /></button>
        <Link className="icon" to="/search" aria-label="Search"><Search /></Link>
        <Link className="icon" to="/alerts" aria-label="Notifications"><Bell />{me.alerts > 0 && <em>{me.alerts}</em>}</Link>
      </header>
      {tab === 'mine' ? <Mine create={() => setSheet('create')} /> : tab === 'world' ? <World /> : <All around={around} create={(c = '') => { setLand(c === me.country ? '' : c); setSheet('create'); }} gifts={() => setSheet('gifts')} />}
      {around.data?.friends.length > 0 && <FriendLive friends={around.data.friends} />}
      <button className="fab" onClick={() => setSheet('together')}><MessagesSquare size={20} />Chat together</button>
      {sheet === 'gifts' && <Sheet title="Gifts" onClose={() => setSheet('')}><p>Send these in any room, to one person, to everyone, or to yourself.</p><GiftGrid /><button className="btn" onClick={() => setSheet('together')}>Find a room</button></Sheet>}
      {sheet === 'create' && <CreateRoom country={land} onClose={() => { setSheet(''); setLand(''); }} />}
      {sheet === 'together' && <Together onClose={() => setSheet('')} create={() => setSheet('create')} />}
    </Page>
  );
}

/** A friend who is in a room now, at the edge of the screen. It moves on to the next one by itself. */
function FriendLive({ friends }) {
  const [i, setI] = useState(0), { room } = useApp(), list = friends.filter((f) => f.roomId !== room?.state.id), f = list[i % Math.max(1, list.length)];
  useEffect(() => { const t = setInterval(() => setI((n) => n + 1), 5000); return () => clearInterval(t); }, []);
  if (!f) return null;
  return <Link className="friend-live" to={`/room/${f.roomId}`} aria-label={`Join ${f.user.name} in ${f.title}`}><Avatar key={f.user.id} user={f.user} size={54} live /><small>Live</small></Link>;
}
const MINE = [['recent', 'Recent', 'Rooms you visit show up here.'], ['joined', 'Joined', 'Tap Join inside a room to keep it here.'], ['following', 'Following', 'Rooms of people you follow show up here.']];
function Mine({ create }) {
  const load = useLoad('/rooms/mine'), [list, setList] = useState('recent');
  usePoll(load);
  return <>
    <button className="create-card" onClick={create}><span className="btn"><Plus size={22} /></span><span><b>Create my room</b><small>Pick a cover, set your rules and invite friends</small></span><img className="slide-man" src="/c/meera-full.webp" alt="" draggable="false" /></button>
    <Loaded load={load} skeleton="rooms">{(d) => { const [, , hint] = MINE.find((x) => x[0] === list), rooms = d[list]; return <>
      {d.own.length > 0 && <><h2>{d.own.length > 1 ? 'My rooms' : 'My room'}</h2><div className="list">{d.own.map((r) => <RoomRow key={r.id} r={r} />)}</div></>}
      <div className="big-tabs">{MINE.map(([id, l]) => <button key={id} aria-pressed={list === id} onClick={() => setList(id)}>{l}</button>)}</div>
      {rooms.length ? <div className="list">{rooms.map((r) => <RoomRow key={r.id} r={r} />)}</div> : <>
        <p className="muted">Nothing here yet. {hint}</p>
        {d.suggested.length > 0 && <><h2>Try one of these</h2><div className="list">{d.suggested.map((r) => <RoomRow key={r.id} r={r} go />)}</div></>}</>}
    </>; }}</Loaded>
  </>;
}

const SORTS = [['hot', 'Hot'], ['top', 'Top'], ['new', 'New']];
function All({ around, create, gifts }) {
  const { me, refreshMe, say } = useApp(), nav = useNavigate(), year = newYear();
  const [sort, setSort] = useState('hot'), [cat, setCat] = useState(''), [land, setLand] = useState(() => startCountry(me.country)), [drop, setDrop] = useState(false), here = sort === 'land', country = here ? land : '', shut = useCallback(() => setDrop(false), []);
  const load = useLoad(`/rooms?${new URLSearchParams({ sort: here ? 'hot' : sort, ...(cat && { category: cat }), ...(country && { country }) })}`);
  usePoll(load);
  const { friends = [], countries = [], top = [], families = [], couple } = around.data || {}, star = top[0], ranked = !cat && !country && sort !== 'new', list = useRef(null);
  useEffect(() => { if (around.data) keepStar(star?.user); }, [around.data, star]);
  return <>
    <Hello onGifts={gifts} onKaraoke={() => { setCat('karaoke'); list.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
    <Slides>
      {year > 0 && <button key="ny" className="slide s-year" onClick={() => create()}><span className="sparks" aria-hidden="true"><i /><i /><i /></span><span><b>Hello, {year}!</b><small>Start a New Year party room</small><span className="btn small">Open a room</span></span><i><img className="slide-man" src="/c/jay-full.webp" alt="" draggable="false" /></i></button>}
      {star && <Link key="star" className="slide s-star" to={`/u/${star.user.id}`}><span><b>Star of the week</b><small translate="no">{star.user.name}</small><span className="btn small">See profile</span></span><i><Avatar user={star.user} size={104} live /></i></Link>}
      <div key="coins" className="slide s-coins"><span><b>{me.dailyReady ? 'Your daily coins are ready' : 'Coins claimed today'}</b><small>{me.dailyReady ? `${me.dailyCoins} free coins today` : 'Come back tomorrow for more'}</small>
        {me.dailyReady ? <Go className="btn small" onClick={async () => { await post('/me/daily'); await refreshMe(); say('Coins added'); }}>Claim</Go> : <Link className="btn small" to="/games">Play now</Link>}</span><i><img className="slide-art" src="/art/i_coins.webp" alt="" draggable="false" /></i></div>
      <Link key="tasks" className="slide s-tasks" to="/tasks"><span><b>New tasks today</b><small>They change every day. Free coins and gifts</small><span className="btn small">See tasks</span></span><i><img className="slide-art" src="/art/i_tasks.webp" alt="" draggable="false" /></i></Link>
      <button key="gifts" className="slide s-gifts" onClick={gifts}><span><b>New 3D gifts</b><small>Roses, cars, castles and a rocket</small><span className="btn small">See gifts</span></span><i><GiftIcon gift="rocket" size={124} /></i></button>
      <Link key="play" className="slide s-play" to="/games"><span><b>Ludo with friends</b><small>Carrom, pool and more, or practise with bots</small><span className="btn small">Open games</span></span><i><img className="slide-art" src="/art/i_dice.webp" alt="" draggable="false" /></i></Link>
      <Link key="tick" className="slide s-tick" to="/verified"><span><b>{me.verified ? 'You’re verified' : 'Get the blue badge'}</b><small>With two exclusive avatars</small><span className="btn small">See more</span></span><i><img className="slide-man" src="/c/nova-full.webp" alt="" draggable="false" /></i></Link>
    </Slides>
    <nav className="trio" aria-label="Rankings">
      <Link to="/cp" className="t-cp"><b>CP</b><img className="gem" src="/art/castle.webp" alt="" /><span>{couple ? <><Framed user={couple.a} place={1} size={31} /><Framed user={couple.b} place={1} size={31} /></> : around.data && 'Find yours'}</span></Link>
      <Link to="/top" className="t-rank"><b>Rank</b><img className="gem" src="/art/trophy.webp" alt="" /><span>{top.length ? top.slice(0, 2).map((x, i) => <Framed key={x.user.id} user={x.user} place={i + 1} size={31} />) : around.data && 'Be first'}</span></Link>
      <Link to="/families" className="t-fam"><b>Family</b><img className="gem" src="/gifts/crown.webp" alt="" /><span>{families.length ? families.map((x) => <Crest key={x.id} e={x.emoji} level={x.level} size={34} />) : around.data && 'Start one'}</span></Link>
    </nav>
    {friends.length > 0 && <section><h2>Friends in rooms</h2><div className="friends">{friends.map((f) => (
      <button key={f.user.id} onClick={() => nav(`/room/${f.roomId}`)} aria-label={`Join ${f.user.name} in ${f.title}`}><Avatar user={f.user} size={58} live /><b translate="no">{f.user.name}</b><small translate="no">{f.title}</small></button>))}</div></section>}
    <div className="land-bar"><div className="big-tabs" ref={list}>{SORTS.map(([id, l]) => <button key={id} aria-pressed={sort === id} onClick={() => { setSort(id); shut(); }}>{id === 'hot' && <Flame size={20} fill="currentColor" />}{l}</button>)}
      <button className="land-tab" aria-pressed={here} aria-expanded={drop} aria-label={`Rooms in ${land}. Choose a country`} onClick={() => { setSort('land'); setDrop(!drop); }}><i aria-hidden="true">{flag(land)}</i><span translate="no">{codeOf(land)}</span><ChevronDown size={18} /></button></div>
      {drop && <CountryPick value={here ? land : ''} mine={me.country} live={countries} onPick={(c) => { setLand(c); setSort('land'); shut(); }} onClose={shut} />}</div>
    <div className="chips">
      {[['', 'All'], ...Object.entries(CAT)].map(([id, l]) => <button key={id} aria-pressed={cat === id} onClick={() => setCat(id)}>{l}</button>)}
    </div>
    <Loaded load={load} skeleton="covers">{(rooms) => rooms.length ? <div className="covers">{rooms.map((r, i) => <RoomCard key={r.id} r={r} place={ranked && i < 3 ? i + 1 : 0} />)}</div>
      : here ? <Empty title={`No open rooms in ${land}`}><p>Start the first one, or choose another country.</p><button className="btn" onClick={() => create(land)}>Create my room</button><button className="btn quiet" onClick={() => { setCat(''); setSort('hot'); }}>Show all rooms</button></Empty>
      : cat ? <Empty title="No rooms match"><p>Try another type.</p><button className="btn" onClick={() => setCat('')}>Show all rooms</button></Empty>
        : <Empty title="It’s quiet here"><p>Start a room and invite your friends.</p><button className="btn" onClick={() => create()}>Create my room</button></Empty>}</Loaded>
  </>;
}

function World() {
  const { me, config } = useApp(), [country, setCountry] = useState(me.country), load = useLoad(`/world?country=${encodeURIComponent(country)}`), events = useLoad('/events');
  usePoll(load, events);
  const gifts = Object.fromEntries(config.economy.gifts.map((g) => [g.id, g]));
  return <>
    <div className="split world-top"><h2>This week’s stars</h2><select className="country" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country"><option value="">🌍 Everywhere</option>{COUNTRIES.map(([c]) => <option key={c} value={c}>{flag(c)} {c}</option>)}</select></div>
    <Loaded load={load} skeleton="world">{({ people, highlights }) => <>
      <section className="podium">{[1, 0, 2].map((i) => { const x = people[i]; return x ? <Link key={i} className={`step p${i + 1}`} to={`/u/${x.user.id}`}><Framed user={x.user} size={i ? 56 : 72} place={i + 1} /><b translate="no">{x.user.name}</b><Amount kind="coins" n={short(x.score)} size={14} /><span>{i + 1}</span></Link>
        : <div key={i} className={`step p${i + 1} open`}><i className="chair">?</i><b>Open spot</b><span>{i + 1}</span></div>; })}</section>
      {!people.length && <p className="muted center">Send a gift this week to take the top spot{country && ` in ${country}`}.</p>}
      <h2>Highlights</h2>
      {highlights.length ? <div className="moments-strip">{highlights.map((h) => <Link key={h.id} className="shine" to={`/room/${h.roomId}`}><i><GiftIcon gift={h.gift} size={62} /></i><span><b translate="no">{h.from.name}</b><small>sent {gifts[h.gift]?.name || 'a gift'}{h.qty > 1 && ` ×${h.qty}`} to {h.to.name}</small><small>{h.room}, {ago(h.at)}</small></span></Link>)}</div>
        : <p className="muted">Today’s biggest gifts show up here.</p>}
    </>}</Loaded>
    <h2>Events</h2><Events load={events} />
  </>;
}

/** Busy rooms to jump into. */
function Together({ onClose, create }) {
  const load = useLoad('/rooms/suggested');
  return <Sheet title="Chat together" onClose={onClose}><Loaded load={load} skeleton="rooms">{(l) => l.length ? <div className="list">{l.map((r) => <RoomRow key={r.id} r={r} go />)}</div>
    : <Empty title="No open rooms right now"><p>Start one and others can join you.</p><button className="btn" onClick={create}>Create my room</button></Empty>}</Loaded></Sheet>;
}
