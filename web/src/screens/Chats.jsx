import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bell, Headset, Send, Sparkles, UserPlus } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { mediaUrl } from '../media.js';
import { RoomCard } from './Moments.jsx';
import { Avatar, Empty, Loaded, Name, Page, ago, useLoad } from '../ui.jsx';

function useDm(fn) {
  const { socket, online } = useApp(), ref = useRef(fn);
  ref.current = fn;
  useEffect(() => { const s = socket.current, h = (m) => ref.current(m); s?.on('dm', h); return () => s?.off('dm', h); }, [socket, online]);
}
export function ChatList() {
  const load = useLoad('/chats');
  useDm(load.reload);
  return <Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((c) => (
        <Link className="row" key={c.user.id} to={`/chats/${c.user.id}`}><span className="row-main"><Avatar user={c.user} /><span><Name user={c.user} /><small className={c.unread ? 'strong' : ''}>{c.mine && 'You: '}<Words t={c.text} /></small></span></span><span className="meta">{ago(c.at)}{c.unread > 0 && <em>{c.unread}</em>}</span></Link>))}</div>
        : <Empty title="No chats yet"><p>Find someone and say hi.</p><Link className="btn" to="/search">Find people</Link></Empty>}</Loaded>;
}
const TILES = [['/alerts?show=feed', 'Feed activity', Sparkles, 'feed'], ['/alerts?show=friends', 'Friend requests', UserPlus, 'friends'], ['/feedback', 'System assistant', Headset], ['/alerts?show=system', 'System notices', Bell, 'system']];
export function Chats() {
  const { me } = useApp(), n = useLoad('/notifications/counts', [me.alerts]);
  return <Page title="Messages" actions={<Link className="icon" to="/search" aria-label="Find people"><UserPlus /></Link>}>
    <nav className="note-tiles" aria-label="Notifications">{TILES.map(([to, l, Icon, pile], i) => <Link key={to} to={to} className={`n${i}`}><i><Icon size={25} />{n.data?.[pile] > 0 && <em>{n.data[pile] > 99 ? '99+' : n.data[pile]}</em>}</i>{l}</Link>)}</nav><ChatList /></Page>;
}
/** ELU writes these itself when you share, so they are translated. */
const Words = ({ t }) => (['Come and join me in this room', 'Look at this moment'].includes(t) ? <span>{t}</span> : <bdi>{t}</bdi>);
/** A room or a moment someone shared with you. */
function Card({ c }) {
  if (c.room) return <Link className="dm-card" to={`/room/${c.room.id}`}><RoomCard r={c.room} /><b className="btn small">Join</b></Link>;
  if (c.moment) { const m = c.moment.media[0]; return <Link className="dm-card" to={`/u/${c.moment.user.id}`}>{m && (m.kind === 'video' ? <video src={`${mediaUrl(m.id)}#t=0.1`} muted playsInline preload="metadata" /> : <img src={mediaUrl(m.id)} alt="" />)}<span><b translate="no">{c.moment.user.name}</b><small translate="no">{c.moment.text.slice(0, 90)}</small></span></Link>; }
  return <p className="dm-card gone">This is gone now</p>;
}
export function Chat() {
  const id = Number(useParams().id), { me, refreshMe, attempt } = useApp();
  const load = useLoad(`/chats/${id}`), [text, setText] = useState(''), end = useRef(null);
  useDm((m) => { if (m.from === id || m.to === id) load.reload().then(refreshMe).catch(() => {}); });
  const n = load.data?.messages.length;
  useEffect(() => { end.current?.scrollIntoView(); if (n) refreshMe().catch(() => {}); }, [n, refreshMe]);
  return (
    <Page title={load.data ? <Link to={`/u/${id}`} className="title-user"><Avatar user={load.data.user} size={34} /><bdi>{load.data.user.name}</bdi></Link> : 'Chat'} back className="chat">
      <Loaded load={load}>{(d) => <div className="bubbles">{!d.messages.length && <p className="muted center">Say hi to {d.user.name}</p>}
        {d.messages.map((m) => <div key={m.id} className={m.from === me.id ? 'mine' : ''}>{m.card && <Card c={m.card} />}<Words t={m.text} /><time>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>)}<span ref={end} /></div>}</Loaded>
      <form className="bar" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (!t) return; setText(''); attempt(async () => { try { await post(`/chats/${id}`, { text: t }); } catch (x) { setText(t); throw x; } }); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength="1000" placeholder="Message" aria-label="Message" enterKeyHint="send" /><button className="icon solid" disabled={!text.trim()} aria-label="Send"><Send size={20} /></button></form>
    </Page>
  );
}
export function Alerts() {
  const [q] = useSearchParams(), show = q.get('show') || '', load = useLoad(`/notifications${show && `?show=${show}`}`), { refreshMe } = useApp();
  useEffect(() => { if (load.data) refreshMe().catch(() => {}); }, [load.data, refreshMe]);
  return <Page title={{ feed: 'Feed activity', friends: 'Friend requests', system: 'System notices' }[show] || 'Notifications'} back><Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((n) => <Link className="row" key={n.id} to={n.link || '/alerts'}><span className={n.read ? '' : 'strong'}>{n.text}</span><span className="meta">{ago(n.at)}</span></Link>)}</div> : <Empty title="Nothing new"><p>{{ feed: 'Comments on your moments show up here.', friends: 'New followers show up here. Follow them back to be friends.' }[show] || 'New followers and wallet updates show up here.'}</p></Empty>}</Loaded></Page>;
}
