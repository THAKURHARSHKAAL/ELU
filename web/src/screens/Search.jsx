import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, Search as Glass, X } from 'lucide-react';
import { forget, recall, remember } from '../recent.js';
import { useApp } from '../store.jsx';
import { Empty, Loaded, Page, UserRow, useBack, useLoad } from '../ui.jsx';
import { RoomRow } from './Home.jsx';

export function Search() {
  const { me } = useApp(), back = useBack(), [q, setQ] = useState(''), [find, setFind] = useState(''), [past, setPast] = useState(() => recall(me.id)), box = useRef(null);
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), q ? 250 : 0); return () => clearTimeout(t); }, [q]);
  const load = useLoad(`/search?q=${encodeURIComponent(find)}`);
  const save = () => find && setPast(remember(me.id, find));
  return (
    <Page>
      <form className="search-top" onSubmit={(e) => { e.preventDefault(); setFind(q.trim()); if (q.trim()) setPast(remember(me.id, q.trim())); box.current.blur(); }}>
        <button type="button" className="icon" onClick={back} aria-label="Back"><ArrowLeft /></button>
        <div className="search"><Glass size={18} /><input ref={box} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength="40" placeholder="Name or ID of a person or room" aria-label="Search people and rooms" autoFocus /></div>
      </form>
      {!find && past.length > 0 && <section><div className="split"><h2>Recent searches</h2><button className="btn quiet small" onClick={() => setPast(forget(me.id))}>Clear</button></div>
        <div className="past">{past.map((x) => <span key={x} className="pill"><button onClick={() => { setQ(x); setFind(x); }}><Clock size={14} />{x}</button><button aria-label={`Remove ${x}`} onClick={() => setPast(forget(me.id, x))}><X size={14} /></button></span>)}</div></section>}
      <Loaded load={load} skeleton="rows">{({ people, rooms }) => people.length + rooms.length === 0 ? <Empty title="Nothing found"><p>Check the spelling, or ask for their ELU ID or room ID.</p></Empty> : <div onClickCapture={save}>
        {rooms.length > 0 && <><h2>Rooms</h2><div className="list">{rooms.map((r) => <RoomRow key={r.id} r={r} />)}</div></>}
        {people.length > 0 && <><h2>{find ? 'People' : 'New on ELU'}</h2><div className="list">{people.map((u) => <UserRow key={u.id} user={{ ...u, family: null }} sub={find ? `ID ${u.eluId}` : undefined}>{u.id !== me.id && <Link className="btn small ghost" to={`/chats/${u.id}`}>Message</Link>}</UserRow>)}</div></>}
      </div>}</Loaded>
    </Page>
  );
}
