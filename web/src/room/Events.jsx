// Parties people plan in their rooms.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, CalendarPlus, ImagePlus, Trash2, Users } from 'lucide-react';
import { api, get, post } from '../api.js';
import { useApp } from '../store.jsx';
import { mediaUrl, uploadMedia } from '../media.js';
import { Avatar, Empty, Go, Loaded, Sheet } from '../ui.jsx';
import { locale } from '../i18n/index.js';

export const when = (t) => new Date(t).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function EventCard({ e, reload, here }) {
  const { say, attempt } = useApp();
  return <article className={`event ev${e.id % 4} ${e.live ? 'on' : ''}`}>
    <div className="poster">{e.poster ? <img src={mediaUrl(e.poster)} alt="" loading="lazy" /> : <i>🎉</i>}<span className="ev-time">{e.live ? 'On now' : when(e.at)}</span></div>
    <div className="ev-body"><b translate="no">{e.title}</b>{e.about && <p translate="no" dir="auto">{e.about}</p>}
      <small className="ev-host"><Avatar user={e.host} size={24} /><bdi>{e.host.name}</bdi><span><Users size={13} /> {e.fans}</span></small>
      <div className="ev-foot">{e.mine ? <Go className="btn small ghost" onClick={async () => { if (confirm('Delete this event?')) { await attempt(() => api('DELETE', `/events/${e.id}`)); await reload(); } }}><Trash2 size={15} />Delete</Go>
        : !e.live && <Go className={`btn small ${e.going ? 'ghost' : ''}`} aria-pressed={e.going} onClick={async () => { const x = await post(`/events/${e.id}/remind`); say(x.going ? 'We’ll tell you when it starts' : 'Reminder off'); await reload(); }}>{e.going ? <><BellRing size={15} />Reminder on</> : <><Bell size={15} />Remind me</>}</Go>}
        {!here && <Link className={`btn small ${e.live ? '' : 'ghost'}`} to={`/room/${e.room.id}`}>{e.live ? 'Join' : 'See the room'}</Link>}</div></div></article>;
}
/** load: a useLoad of events. mayPlan: whether to offer planning one. */
export function Events({ load, here, mayPlan = true, hint }) {
  const [plan, setPlan] = useState(false);
  return <>{mayPlan && <button className="btn ghost plan" onClick={() => setPlan(true)}><CalendarPlus size={18} />Plan an event</button>}
    <Loaded load={load}>{(l) => l.length ? <div className="events">{l.map((e) => <EventCard key={e.id} e={e} reload={load.reload} here={here} />)}</div> : <Empty title="No events planned"><p>{hint || 'Plan a birthday, a song night or a game evening in your room, and people can set a reminder.'}</p></Empty>}</Loaded>
    {plan && <PlanEvent onClose={() => setPlan(false)} onDone={load.reload} />}</>;
}
const local = (t) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
function PlanEvent({ onClose, onDone }) {
  const { say, attempt } = useApp(), [f, setF] = useState({ title: '', about: '', at: local(Math.ceil((Date.now() + 36e5) / 18e5) * 18e5), poster: '' }), [busy, setBusy] = useState(false), put = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const photo = async (e) => { const x = e.target.files[0]; e.target.value = ''; if (!x) return; setBusy(true); await attempt(async () => { const m = await uploadMedia(x); setF((o) => ({ ...o, poster: m.id })); }); setBusy(false); };
  return <Sheet title="Plan an event" onClose={onClose}>
    <label className="poster-pick" aria-busy={busy}>{f.poster ? <img src={mediaUrl(f.poster)} alt="Poster. Tap to change" /> : <><ImagePlus size={26} /><b>{busy ? 'Uploading…' : 'Add a poster (optional)'}</b></>}<input type="file" accept="image/*" disabled={busy} onChange={photo} /></label>
    <label>Title<input value={f.title} maxLength="40" onChange={put('title')} placeholder="Birthday party" /></label>
    <label>What happens (optional)<textarea rows="2" maxLength="200" value={f.about} onChange={put('about')} /></label>
    <label>Starts<input type="datetime-local" value={f.at} min={local(Date.now())} max={local(Date.now() + 30 * 864e5)} onChange={put('at')} /></label>
    <p className="muted">It happens in your own room. People with a reminder get a message when it starts.</p>
    <Go disabled={busy || !f.title.trim() || !f.at} onClick={async () => { const own = (await get('/rooms/mine')).own[0]; if (!own) throw new Error('Open your own room first, then plan the event there'); await post('/events', { title: f.title, about: f.about, at: new Date(f.at).getTime(), roomId: own.id, ...(f.poster && { poster: f.poster }) }); say('Your event is planned'); await onDone(); onClose(); }}>Plan it</Go></Sheet>;
}
