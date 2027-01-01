import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Flag, Heart, Plus, Search } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Page, ReportSheet, Sheet, UserRow, fmt, useLoad } from '../ui.jsx';

/** Two people with a heart between them. */
export const Pair = ({ c, size = 84 }) => <div className="pair"><Link to={`/u/${c.a.id}`} aria-label={c.a.name}><Avatar user={c.a} size={size} /></Link><Heart className="beat" size={size * .42} fill="currentColor" aria-hidden="true" /><Link to={`/u/${c.b.id}`} aria-label={c.b.name}><Avatar user={c.b} size={size} /></Link></div>;

export function Couples() {
  const { say, refreshMe } = useApp(), load = useLoad('/cp/home');
  const answer = (id, yes) => async () => { await post('/cp/answer', { id, yes }); await load.reload(); await refreshMe(); };
  return (
    <Page title="CP" back>
      <Loaded load={load}>{({ mine, received, sent, top }) => <>
        <section className={`cp-hero ${mine?.a.card || mine?.b.card || ''}`}>{mine ? <>
          <Pair c={mine} size={104} /><b translate="no">{mine.a.name} ♥ {mine.b.name}</b>
          <p>Day {mine.days} together, <Amount kind="diamonds" n={mine.points} /> in gifts to each other</p>
          <Go className="pill" onClick={async () => { if (confirm('End your CP? Your days and points will be lost.')) { await post('/cp/end'); await load.reload(); } }}>End CP</Go>
        </> : <><Heart className="beat" size={64} fill="currentColor" aria-hidden="true" /><b>Find your CP</b><p>Pair up with one special friend. Gifts you send each other move you up the ranking.</p><Link className="btn" to="/search">Find someone to ask</Link></>}</section>
        {received.length > 0 && <><h2>Asked you</h2><div className="list">{received.map((x) => <UserRow key={x.id} user={x.user}><Go className="btn small" onClick={async () => { await answer(x.id, true)(); say('You’re CP now'); }}>Yes</Go><Go className="btn small ghost" onClick={answer(x.id, false)}>No</Go></UserRow>)}</div></>}
        {sent.length > 0 && <><h2>Waiting for an answer</h2><div className="list">{sent.map((x) => <UserRow key={x.id} user={x.user}><Go className="btn small ghost" onClick={answer(x.id, false)}>Cancel</Go></UserRow>)}</div></>}
        <h2>Top couples</h2>
        {top.length ? <ol className="list ranks">{top.map((c, i) => <li key={c.id}><b className={`rank r${i + 1}`}>{i + 1}</b><div className="row cp-row"><Pair c={c} size={46} /><span><b translate="no">{c.a.name} ♥ {c.b.name}</b><small>Day {c.days}</small></span><Amount kind="diamonds" n={c.points} /></div></li>)}</ol> : <p className="muted">No couples yet. You could be the first.</p>}
      </>}</Loaded>
    </Page>
  );
}

/** A family's badge on a shield that gets richer with its level. */
export const Crest = ({ e, level, size = 48 }) => <span className={`f-crest c${Math.min(5, Math.ceil(level / 2))}`} style={{ '--w': `${size}px` }}><svg viewBox="0 0 100 110" aria-hidden="true"><path className="c-out" d="M50 3l42 14v38c0 26-18 42-42 52C26 97 8 81 8 55V17z" /><path className="c-in" d="M50 15l31 10v30c0 19-13 31-31 39-18-8-31-20-31-39V25z" /></svg><i translate="no">{e}</i><small>{level}</small></span>;
const ICONS = ['⭐', '🔥', '👑', '🦁', '🐉', '🦅', '⚡', '🌙', '💎', '🌹', '🎵', '🎮'];
export function Families() {
  const { me, config } = useApp(), nav = useNavigate(), [q, setQ] = useState(''), load = useLoad(`/family/top${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`), mine = useLoad('/family/mine');
  const [make, setMake] = useState(false), f = mine.data?.family;
  return (
    <Page title="Families" back>
      {mine.data && (f ? <Link className="fam-mine" to={`/family/${f.id}`}><i>{f.emoji}</i><span><small>{f.status === 'pending' ? 'Waiting for the leader' : 'Your family'}</small><b translate="no">{f.name}</b></span><Amount kind="diamonds" n={f.points} /></Link>
        : <div className="banner"><span><b>Join a family</b><small>Play together and climb the weekly ranking</small></span><button className="btn small" onClick={() => setMake(true)}><Plus size={18} />Start one</button></div>)}
      <div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Family name or leader’s ID" aria-label="Search families" /></div>
      <h2>{q.trim() ? 'Families found' : 'This week’s top families'}</h2>
      <Loaded load={load}>{(l) => l.length ? <ol className="list ranks">{l.map((x, i) => <li key={x.id}><b className={`rank r${i + 1}`}>{i + 1}</b><Link className="row" to={`/family/${x.id}`}><Crest e={x.emoji} level={x.level} /><span className="row-main"><span><b translate="no">{x.name}</b><small><bdi>{x.leader}</bdi> · {x.members}/{x.room}</small></span></span><Amount kind="diamonds" n={x.points} /></Link></li>)}</ol> : <Empty title={q.trim() ? 'No family found' : 'No families yet'}><p>{q.trim() ? 'Check the name or the leader’s ID.' : 'Start the first one.'}</p></Empty>}</Loaded>
      {make && <StartFamily cost={config.economy.familyCoins} coins={me.coins} onClose={() => setMake(false)} onDone={(id) => nav(`/family/${id}`)} />}
    </Page>
  );
}
function StartFamily({ cost, coins, onClose, onDone }) {
  const { refreshMe } = useApp(), [f, setF] = useState({ name: '', emoji: '⭐', notice: '' });
  return <Sheet title="Start a family" onClose={onClose}>
    <label>Name<input value={f.name} maxLength="20" onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
    <fieldset className="faces"><legend>Badge</legend>{ICONS.map((x) => <button type="button" key={x} aria-pressed={x === f.emoji} aria-label={`Badge ${x}`} onClick={() => setF({ ...f, emoji: x })}>{x}</button>)}</fieldset>
    <label>Welcome message (optional)<textarea rows="2" maxLength="200" value={f.notice} onChange={(e) => setF({ ...f, notice: e.target.value })} /></label>
    <Go disabled={f.name.trim().length < 2 || coins < cost} onClick={async () => { const { id } = await post('/family/create', f); await refreshMe(); onDone(id); }}>{coins < cost ? `You need ${fmt(cost)} coins` : <>Start for <Amount kind="coins" n={cost} /></>}</Go>
  </Sheet>;
}
export function Family() {
  const { id } = useParams(), { me, refreshMe, say } = useApp(), nav = useNavigate(), load = useLoad(`/family/${id}/info`), [report, setReport] = useState(false), [notice, setNotice] = useState(null);
  const act = (path, body, done) => async () => { await post(`/family/${path}`, body); await refreshMe(); if (done) done(); else await load.reload(); };
  return (
    <Page title="Family" back actions={load.data?.ownerId !== me.id && <button className="icon" onClick={() => setReport(true)} aria-label="Report family"><Flag size={20} /></button>}>
      <Loaded load={load}>{(f) => { const boss = f.ownerId === me.id; return <>
        <section className="fam-hero"><Crest e={f.emoji} level={f.level} size={104} /><h2 translate="no">{f.name}</h2><div className="fam-level"><span>{`Level ${f.level}`}</span><div className="meter"><i style={{ width: `${f.next ? Math.min(100, (100 * f.total) / f.next) : 100}%` }} /></div><small>{f.next ? `${fmt(f.next - f.total)} more diamonds to level ${f.level + 1}` : 'The highest level'}</small></div><p><Amount kind="diamonds" n={f.points} /> gifted this week by {f.members.length} {f.members.length === 1 ? 'member' : 'members'}</p>
          {f.status === null && <Go onClick={act(`${f.id}/join`, {}, () => { load.reload(); say('Request sent to the leader'); })}>Ask to join</Go>}
          {f.status === 'pending' && <Go className="pill" onClick={act('leave')}>Cancel request</Go>}
          {f.status === 'other' && <small>Leave your current family to join this one.</small>}</section>
        {(f.notice || boss) && <blockquote>{f.notice || 'No welcome message yet.'}{boss && <> <button className="strong" onClick={() => setNotice(f.notice)}>Edit</button></>}</blockquote>}
        {f.requests.length > 0 && <><h2>Want to join</h2><div className="list">{f.requests.map((u) => <UserRow key={u.id} user={u}><Go className="btn small" onClick={act(`${f.id}/member`, { userId: u.id, accept: true })}>Accept</Go><Go className="btn small ghost" onClick={act(`${f.id}/member`, { userId: u.id, accept: false })}>No</Go></UserRow>)}</div></>}
        <h2>{`Members ${f.members.length}/${f.room}`}</h2><div className="list">{f.members.map((u) => <UserRow key={u.id} user={{ ...u, family: null }} sub={u.id === f.ownerId ? 'Leader' : u.profession || `ID ${u.eluId}`}>{boss && u.id !== me.id && <Go className="btn small ghost" onClick={async () => { if (confirm(`Remove ${u.name} from the family?`)) await act(`${f.id}/member`, { userId: u.id, accept: false })(); }}>Remove</Go>}</UserRow>)}</div>
        {f.status === 'member' && <Go className="btn quiet wide" onClick={async () => { if (confirm(boss && f.members.length > 1 ? 'Leave? The longest-standing member becomes the leader.' : 'Leave this family?')) await act('leave', {}, () => nav('/families', { replace: true }))(); }}>Leave family</Go>}
      </>; }}</Loaded>
      {report && <ReportSheet type="family" id={Number(id)} onClose={() => setReport(false)} />}
      {notice !== null && <Sheet title="Welcome message" onClose={() => setNotice(null)}><textarea rows="3" maxLength="200" aria-label="Welcome message" value={notice} onChange={(e) => setNotice(e.target.value)} /><Go onClick={act(`${id}/notice`, { notice }, () => { setNotice(null); load.reload(); })}>Save</Go></Sheet>}
    </Page>
  );
}
export const FamilyTag = ({ family }) => family && <Link className="fam-tag" to={`/family/${family.id}`}>{family.emoji} <bdi>{family.name}</bdi></Link>;
