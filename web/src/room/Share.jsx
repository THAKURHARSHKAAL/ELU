// "Share to": other apps, Moments, or friends as a message.
import { useState } from 'react';
import { Check, Copy, Ellipsis, MessageSquareText, Search, Sparkles, Users } from 'lucide-react';
import { SERVER, post } from '../api.js';
import { useApp } from '../store.jsx';
import { Avatar, Empty, Go, Loaded, Sheet, useLoad } from '../ui.jsx';

const LOGO = { WhatsApp: ['#25d366', 'M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3zm-3.3 4.7c.3 0 .6 0 .8.5l.7 1.7c.1.3 0 .5-.1.7l-.6.7c.7 1.4 1.7 2.3 3.1 3l.8-.9c.2-.2.4-.3.7-.2l1.7.8c.4.2.4.5.4.8-.1 1.1-1 1.8-2.1 1.8-3 0-6.9-3.7-6.9-6.7 0-1.2.7-2.2 1.5-2.2z'],
  Facebook: ['#1877f2', 'M13.5 21v-7h2.5l.5-3h-3V9.2c0-.9.4-1.5 1.6-1.5h1.5V5.1C16.3 5 15.5 5 14.7 5c-2.5 0-4.2 1.5-4.2 4v2H8v3h2.5v7z'], X: ['#111', 'M4 4h4.7l3.7 5.2L16.9 4H19l-5.6 6.6L20 20h-4.7l-4-5.7L6.4 20H4.2l6.1-7.2zm3 1.6 9.1 12.8h1L8 5.6z'], Telegram: ['#2aabee', 'M20.7 4.2 2.9 11.1c-1 .4-1 1.1-.1 1.4l4.5 1.4 1.7 5.3c.2.6.6.7 1.1.3l2.5-2.2 4.5 3.3c.8.5 1.4.2 1.6-.7l2.9-14.3c.3-1.2-.4-1.7-.9-1.4zM8.6 13.5l8.7-5.5c.4-.3.8-.1.5.2l-7.1 6.6-.3 3z'] };
const App = ({ name, href }) => <a className="mtile" href={href} target="_blank" rel="noopener noreferrer"><i style={{ '--c': LOGO[name][0] }}><svg viewBox="0 0 24 24" width="28" height="28"><path fill="currentColor" d={LOGO[name][1]} /></svg></i><span translate="no">{name}</span></a>;
/** what: { room: {id, title, code} } or { moment: {id, text} } */
export function ShareSheet({ room, moment, onClose, onShared }) {
  const { say } = useApp(), [who, setWho] = useState(false);
  const url = room ? `${SERVER || location.origin}/room/${room.id}` : `${SERVER || location.origin}/moments`, words = room ? `Join “${room.title}” on ELU. Room ID ${room.code}` : `A moment on ELU: ${moment.text.slice(0, 80)}`, all = encodeURIComponent(`${words} ${url}`), u = encodeURIComponent(url), t = encodeURIComponent(words);
  const more = async () => { if (navigator.share) await navigator.share({ title: 'ELU', text: words, url }).catch(() => {}); else { await navigator.clipboard.writeText(`${words} ${url}`); say('Link copied'); } };
  if (who) return <Friends {...{ room, moment, onClose, onShared }} />;
  return <Sheet title="Share to" onClose={onClose}><div className="tiles">
    <button className="mtile" onClick={() => setWho(true)}><i style={{ '--c': '#e5679c' }}><Users size={25} /></i>Friends</button>
    {room && <Go className="mtile" onClick={async () => { await post('/moments', { text: '', roomId: room.id }); say('Shared in Moments'); onClose(); }}><i style={{ '--c': '#7a4fd0' }}><Sparkles size={25} /></i>Moments</Go>}
    <App name="WhatsApp" href={`https://wa.me/?text=${all}`} /><App name="Facebook" href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} /><App name="Telegram" href={`https://t.me/share/url?url=${u}&text=${t}`} /><App name="X" href={`https://twitter.com/intent/tweet?text=${t}&url=${u}`} />
    <a className="mtile" href={`sms:?body=${all}`}><i style={{ '--c': '#2fa58c' }}><MessageSquareText size={25} /></i>SMS</a>
    <Go className="mtile" onClick={async () => { await navigator.clipboard.writeText(`${words} ${url}`); say('Link copied'); }}><i style={{ '--c': '#57829a' }}><Copy size={23} /></i>Copy link</Go>
    <Go className="mtile" onClick={more}><i style={{ '--c': '#57829a' }}><Ellipsis size={25} /></i>More</Go></div></Sheet>;
}
const LISTS = [['chats', 'Recent'], ['friends', 'Friends'], ['following', 'Following'], ['followers', 'Followers']];
function Friends({ room, moment, onClose, onShared }) {
  const { me, say } = useApp(), [tab, setTab] = useState('chats'), [q, setQ] = useState(''), [to, setTo] = useState([]), load = useLoad(q.trim() ? `/users?q=${encodeURIComponent(q.trim())}` : tab === 'chats' ? '/chats' : `/users/${me.id}/${tab}`);
  return <Sheet title="Send to friends" onClose={onClose}>
    <div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or ELU ID" aria-label="Search people" /></div>
    {!q.trim() && <div className="chips">{LISTS.map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>}
    <Loaded load={load}>{(l) => { const people = l.map((x) => x.user || x).filter((x) => x.id !== me.id); return people.length ? <div className="list pick-people">{people.map((x) => <button key={x.id} className="row row-main" aria-pressed={to.includes(x.id)} onClick={() => setTo(to.includes(x.id) ? to.filter((y) => y !== x.id) : [...to, x.id].slice(-20))}><Avatar user={x} size={42} /><span><b translate="no">{x.name}</b><small>ID {x.eluId}</small></span><i className="box">{to.includes(x.id) && <Check size={15} strokeWidth={4} />}</i></button>)}</div> : <Empty title="No one here yet"><p>Follow people, or search by name or ID.</p></Empty>; }}</Loaded>
    <div className="stick-foot"><Go disabled={!to.length} onClick={async () => { const r = await post('/share', { toIds: to, ...(room ? { room: room.id } : { moment: moment.id }) }); say(r.sent === 1 ? 'Sent to 1 person' : `Sent to ${r.sent} people`); onShared?.(); onClose(); }}>{to.length ? `Send to ${to.length}` : 'Pick people'}</Go></div>
  </Sheet>;
}
