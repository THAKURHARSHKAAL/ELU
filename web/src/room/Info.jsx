// About the room: what it is, who belongs to it, and its events. And the card of one person.
import { RoomIcon } from '../roomicon.jsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AtSign, Copy, Flag, Heart, Pencil, Search, Share2, ShieldCheck } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Medals, Name, Plate, Sheet, SvipMark, Tick, VipMark, ago, fmt, nameColor, useLoad } from '../ui.jsx';
import { photoUrl } from '../photo.js';
import { flag } from '../countries.js';
import { CAT } from '../screens/CreateRoom.jsx';
import { FamilyTag } from '../screens/Social.jsx';
import { Events } from './Events.jsx';

export function InfoSheet({ r, tab: first, host, boss, onUser, onShare, onEdit, onReport, onClose }) {
  const { say } = useApp(), [tab, setTab] = useState(first === true ? 'info' : first === 'admins' ? 'members' : first), owner = r.members.find((m) => m.id === r.hostId);
  return <Sheet title={r.title} onClose={onClose}>
    <div className="big-tabs">{[['info', 'Info'], ['here', 'Here now'], ['members', 'Members'], ['events', 'Events']].map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
    {tab === 'info' && <><div className="about"><span className={`thumb cat-${r.category}`}><i><RoomIcon e={r.emoji} /></i>{r.photo && <img src={photoUrl(r.photo)} alt="" />}</span><span><b translate="no">{r.title}</b><small>{CAT[r.category]}{r.country && <> {flag(r.country)} <span>{r.country}</span></>}</small><button className="pill" onClick={() => navigator.clipboard.writeText(r.code).then(() => say('Room ID copied'), () => {})}>ID {r.code}<Copy size={13} /></button></span></div>
      <dl className="facts"><div><dt>Level</dt><dd>{r.level}</dd></div><div><dt>Heat</dt><dd>{fmt(r.heat)}</dd></div><div><dt>Here now</dt><dd>{r.members.length}</dd></div></dl>
      {owner && <button className="row row-main" onClick={() => onUser(owner.id)}><Avatar user={owner} size={42} /><span><Name user={owner} /><small>Host</small></span></button>}
      <div className="rules-card"><b>Room rules</b>{host && <button className="icon" aria-label="Edit" onClick={onEdit}><Pencil size={17} /></button>}<p translate={r.rules ? 'no' : undefined} dir="auto">{r.rules || 'No rules yet.'}</p></div>
      <div className="grid2"><button className="btn" onClick={onShare}><Share2 size={18} />Share</button>{!host && <button className="btn ghost" onClick={onReport}><Flag size={17} />Report room</button>}</div></>}
    {tab === 'here' && <div className="list">{[...r.members].sort((a, b) => b.svip - a.svip || b.vip - a.vip).map((m) => <button key={m.id} className="row row-main" onClick={() => onUser(m.id)}><Avatar user={m} /><span><Name user={m} /><small>{m.id === r.hostId ? 'Host' : r.admins.includes(m.id) ? 'Room admin' : `ID ${m.eluId}`}</small></span></button>)}</div>}
    {tab === 'members' && <People host={host} only={first === 'admins'} key={r.admins.join()} />}
    {tab === 'events' && <RoomEvents id={r.id} host={host} />}
    {tab === 'here' && boss && <p className="muted">Tap a person to give them a seat, mute them or remove them.</p>}
  </Sheet>;
}
const RoomEvents = ({ id, host }) => <Events load={useLoad(`/events?room=${id}`)} here mayPlan={host} hint={host ? undefined : 'The host can plan parties here.'} />;
function People({ host, only }) {
  const { emit } = useApp(), [q, setQ] = useState(''), [admins, setAdmins] = useState(!!only), [d, setD] = useState(null);
  useEffect(() => { let on = true; const t = setTimeout(() => emit('room:people', { q }).then((x) => on && setD(x)).catch(() => {}), q ? 300 : 0); return () => { on = false; clearTimeout(t); }; }, [q, emit]);
  const list = d?.people.filter((x) => !admins || x.role) || [];
  return <><div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or ELU ID" aria-label="Search members" /></div>
    <div className="chips"><button aria-pressed={!admins} onClick={() => setAdmins(false)}>All members{d && ` (${d.total})`}</button><button aria-pressed={admins} onClick={() => setAdmins(true)}>Host and admins</button></div>
    {list.length > 0 ? <div className="list">{list.map((x) => <div className="row" key={x.id}><Link className="row-main" to={`/u/${x.id}`}><Avatar user={x} size={42} live={x.here} /><span><Name user={{ ...x, family: null }} /><small>{x.role === 'host' ? 'Host' : x.role === 'admin' ? 'Room admin' : `ID ${x.eluId}`}{' · '}{x.here ? 'here now' : x.seen ? <>seen {ago(x.seen)}</> : 'not seen lately'}</small></span></Link>
      {host && x.role !== 'host' && <Go className="btn small ghost" onClick={() => emit('room:admin', { userId: x.id, on: x.role !== 'admin' })}>{x.role === 'admin' ? 'Remove' : 'Make admin'}</Go>}</div>)}</div>
      : d && <Empty title="No one found"><p>People who tap Join in this room are its members.</p></Empty>}</>;
}

/** One person in the room: who they are, and everything you can do. */
export function UserCard({ u, r, host, admin, seat, onGift, onMention, onReport, onClose }) {
  const { me, emit, say } = useApp(), self = u.id === me.id, isAdmin = r.admins.includes(u.id), load = useLoad(`/users/${u.id}`), f = load.data;
  // Admins look after guests. Only the host can act on an admin.
  const may = !self && u.id !== r.hostId && (host || (admin && !isAdmin)), quiet = r.hushed.includes(u.id), then = (event, data) => async () => { await emit(event, data); onClose(); };
  return <Sheet title={u.name} onClose={onClose}><div className="ucard">
    <Avatar user={u} size={92} live /><div className="name"><b className={nameColor(u)} translate="no">{u.name}</b>{u.verified && <Tick size={19} />}{u.svip > 0 && <SvipMark level={u.svip} />}{u.vip > 0 && <VipMark level={u.vip} />}</div>{u.plate && <Plate id={u.plate} />}<Medals ids={u.badges} size={38} />
    <div className="ucard-tags"><i className="level">Lv {u.level}</i><i className="level charm"><Heart size={11} fill="currentColor" />{u.charm}</i>{u.id === r.hostId ? <i className="role">Host</i> : isAdmin && <i className="role"><ShieldCheck size={12} />Room admin</i>}{u.gender && <span>{u.gender === 'male' ? '♂' : '♀'}</span>}{u.country && <span>{flag(u.country)} <span>{u.country}</span></span>}<FamilyTag family={u.family} />
      <button className={`pill ${u.nice ? 'nice-id' : ''}`} onClick={() => navigator.clipboard.writeText(u.eluId).then(() => say('ELU ID copied'), () => {})}>ID {u.eluId}<Copy size={13} /></button></div>
    {u.bio && <p translate="no" dir="auto">{u.bio}</p>}
    <div className="counts three">{[['followers', 'Followers'], ['following', 'Following'], ['gifts', 'Gifts']].map(([k, l]) => <span key={k}><b>{f ? fmt(f[k]) : '–'}</b>{l}</span>)}</div>
    {seat?.hearts > 0 && <p className="muted">Gifts here: <Amount kind="diamonds" n={seat.hearts} size={14} /></p>}</div>
    <div className="grid2">
      {!self && <><button className="btn" onClick={onGift}>Send gift</button><Go className="btn ghost" disabled={!f} onClick={async () => { await post(`/users/${u.id}/follow`); await load.reload(); }}>{f?.isFollowing ? 'Following' : 'Follow'}</Go>
        <Link className="btn ghost" to={`/chats/${u.id}`}>Message</Link><button className="btn ghost" onClick={onMention}><AtSign size={17} />Mention</button></>}
      {self && seat && <Go onClick={then('room:stand')}>Leave seat</Go>}{self && <button className="btn ghost" onClick={onGift}>Gift myself</button>}
      <Link className="btn ghost" to={self ? '/me/profile' : `/u/${u.id}`}>See profile</Link>{!self && <button className="btn ghost" onClick={onReport}>Report</button>}</div>
    {(may || (host && !self)) && <><h3>Manage</h3><div className="grid2">
      {host && <Go className="btn ghost" onClick={then('room:admin', { userId: u.id, on: !isAdmin })}><ShieldCheck size={18} />{isAdmin ? 'Remove as admin' : 'Make room admin'}</Go>}
      {may && !seat && <Go className="btn ghost" onClick={async () => { await emit('room:bring', { userId: u.id }); say(`${u.name} was invited to a seat`); onClose(); }}>Invite to a seat</Go>}
      {may && seat && <Go className="btn ghost" onClick={then('room:hostMute', { userId: u.id, muted: !seat.hostMuted })}>{seat.hostMuted ? 'Allow mic' : 'Mute mic'}</Go>}
      {may && seat && <Go className="btn ghost" onClick={then('room:stand', { userId: u.id })}>Remove from seat</Go>}
      {may && <Go className="btn ghost" onClick={then('room:hush', { userId: u.id, on: !quiet })}>{quiet ? 'Allow chat' : 'Mute chat'}</Go>}
      {may && <Go className="btn ghost" onClick={then('room:kick', { userId: u.id })}>Remove from room</Go>}
      {may && <Go className="btn danger" onClick={async () => { if (confirm(`Block ${u.name} from this room? They can’t come back until you unblock them.`)) { await emit('room:ban', { userId: u.id, on: true }); onClose(); } }}>Block from this room</Go>}</div></>}
  </Sheet>;
}
