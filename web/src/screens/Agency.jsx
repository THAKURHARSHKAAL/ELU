// Agencies: open one, join one as a host, or see what you earn from agencies you brought to ELU.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Building2, ChevronRight, ClipboardList, Handshake, Search, UserPlus } from 'lucide-react';
import { get, post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Name, Page, Sheet, Tabs, ago, typedId, useLoad } from '../ui.jsx';

const Earned = ({ month, total }) => <dl className="facts"><div><dt>This month</dt><dd><Amount kind="beans" n={month} /></dd></div><div><dt>All time</dt><dd><Amount kind="beans" n={total} /></dd></div></dl>;
const Ask = ({ title, text, label, button, send, onClose }) => { const [id, setId] = useState(''); return <Sheet title={title} onClose={onClose}><p>{text}</p><label>{label}<input inputMode="numeric" value={id} onChange={(e) => setId(typedId(e.target.value))} placeholder="12345678" /></label><Go disabled={id.length < 4} onClick={() => send(id)}>{button}</Go></Sheet>; };
export function Agency() {
  const { say } = useApp(), load = useLoad('/agency'), [q, setQ] = useSearchParams(), tab = q.get('tab') || 'agency', [sheet, setSheet] = useState('');
  const go = (path, body, done) => async () => { load.setData(await post(`/agency/${path}`, body)); setSheet(''); if (done) say(done); };
  return <Page title="Agency" back>
    <Tabs value={tab} onChange={(t) => setQ({ tab: t }, { replace: true })} items={[['agency', 'My agency'], ['host', 'I’m a host'], ['bd', 'BD']]} />
    <Loaded load={load}>{(d) => tab === 'agency' ? (d.mine ? <Mine d={d} go={go} invite={() => setSheet('invite')} /> : <>
      <div className="agency-hero"><i><Building2 size={44} /></i><h2>Open an agency</h2><p>Bring hosts to ELU and look after them. When people send your hosts gifts, ELU pays you {d.rates.share}% extra. Your hosts keep everything they earn.</p></div>
      {d.host?.state === 'host' ? <p className="notice">You’re a host of {d.host.name}. Leave it first to open your own.</p> : <button className="btn wide" onClick={() => setSheet('open')}>Open an agency</button>}</>)
      : tab === 'host' ? (d.host ? <section className="agency-card"><b translate="no">{d.host.name}</b><span className="row-main"><Avatar user={d.host.owner} size={44} /><span><Name user={{ ...d.host.owner, family: null }} /><small>Runs this agency</small></span></span>
          {d.host.state === 'invited' ? <><p>They invite you to be a host. You keep everything you earn. ELU pays the agency on top.</p><div className="grid2"><Go onClick={go('answer', { yes: true }, 'You’re a host now')}>Accept</Go><Go className="btn ghost" onClick={go('answer', { yes: false })}>No thanks</Go></div></>
            : d.host.state === 'asked' ? <><p>You asked to join. They get to say yes.</p><Go className="btn ghost" onClick={go('leave', {})}>Take it back</Go></>
              : <><p>You’re a host here. You keep everything you earn.</p><Go className="btn ghost" onClick={async () => { if (confirm(`Leave ${d.host.name}?`)) await go('leave', {}, 'You left the agency')(); }}>Leave agency</Go></>}</section>
        : <><div className="agency-hero"><i><UserPlus size={44} /></i><h2>Join as a host</h2><p>An agency helps you with your room and your fans. It costs you nothing: you keep everything you earn.</p></div>{d.mine ? <p className="notice">You have your own agency.</p> : <button className="btn wide" onClick={() => setSheet('ask')}>Ask an agency</button>}</>)
        : <><div className="agency-hero"><i><Handshake size={44} /></i><h2>Bring agencies to ELU</h2><p>Tell agency owners to enter your ELU ID when they open one. ELU pays you {d.rates.bd}% extra on their hosts’ gift earnings.</p></div><Earned {...d.bd} />
          {d.bd.agencies.length ? <div className="list">{d.bd.agencies.map((a) => <div className="row" key={a.id}><span className="row-main"><Avatar user={a.owner} size={42} /><span><b translate="no">{a.name}</b><small>{a.status === 'waiting' ? 'Waiting for the ELU team' : a.status === 'open' ? `${a.hosts} hosts` : 'Closed'}</small></span></span><Amount kind="beans" n={a.month} /></div>)}</div> : <p className="muted center">Agencies you brought show up here.</p>}</>}</Loaded>
    {sheet === 'open' && <Open go={go} onClose={() => setSheet('')} />}
    {sheet === 'invite' && <Ask title="Invite a host" text="They get a notification and decide themselves." label="Their ELU ID" button="Send invitation" onClose={() => setSheet('')} send={(eluId) => go('invite', { eluId }, 'Invitation sent')()} />}
    {sheet === 'ask' && <FindAgency onClose={() => setSheet('')} send={(code) => go('ask', { code }, 'Asked. They get to say yes')()} />}
  </Page>;
}
/** Look an agency up by its owner's ID, see who they are, then ask. */
function FindAgency({ onClose, send }) {
  const [id, setId] = useState(''), [found, setFound] = useState(null), a = found?.agency;
  return <Sheet title="Join an agency" onClose={onClose}><p>Ask the agency’s owner for their ELU ID.</p>
    <div className="split"><input inputMode="numeric" value={id} onChange={(e) => { setId(typedId(e.target.value)); setFound(null); }} placeholder="12345678" aria-label="The owner’s ELU ID" /><Go disabled={id.length < 4} onClick={async () => setFound(await get(`/agency/find?id=${id}`))}><Search size={18} />Search</Go></div>
    {found && (a ? <section className="agency-card"><b translate="no">{a.name}</b><span className="row-main"><Avatar user={a.owner} size={44} /><span><Name user={{ ...a.owner, family: null }} /><small>{a.hosts === 1 ? '1 host' : `${a.hosts} hosts`}</small></span></span><Go onClick={() => send(id)}>Ask to join</Go></section> : <p className="notice">No agency has this ID. Check the number.</p>)}
    <p className="muted">The owner answers, usually within 24 hours. You can see it under Application record.</p></Sheet>;
}
const STATUS = { asked: 'You asked to join', invited: 'They invited you', host: 'You became a host', refused: 'They said no', declined: 'You said no', cancelled: 'You took it back', removed: 'They removed you', left: 'You left' };
function Record({ onClose }) {
  const load = useLoad('/agency/record');
  return <Sheet title="Application record" onClose={onClose}><Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((x) => <div className="row" key={x.id}><span className="row-main"><span><b translate="no">{x.name}</b><small>{STATUS[x.status]}</small></span></span><span className="meta">{ago(x.at)}</span></div>)}</div> : <Empty title="No applications yet"><p>When you ask an agency, it shows up here.</p></Empty>}</Loaded></Sheet>;
}
/** Everything about working with agencies, in one place. */
export function Control() {
  const load = useLoad('/agency'), { say } = useApp(), [sheet, setSheet] = useState(''), d = load.data, h = d?.host;
  const Card = ({ icon: I, title, text, to, onClick }) => { const inner = <><i><I size={26} /></i><span><b>{title}</b><small>{text}</small></span><ChevronRight size={18} /></>; return to ? <Link className="ctl" to={to}>{inner}</Link> : <button className="ctl" onClick={onClick}>{inner}</button>; };
  return <Page title="User control" back><div className="ctls">
    {h ? <Card icon={UserPlus} title="Join an agency" text={h.state === 'host' ? `You’re a host of ${h.name}` : h.state === 'asked' ? 'Waiting for an answer' : `${h.name} invited you`} to="/agency?tab=host" /> : <Card icon={UserPlus} title="Join an agency" text="Become a host. You keep everything you earn" onClick={() => (d?.mine ? say('You have your own agency') : setSheet('find'))} />}
    <Card icon={ClipboardList} title="Application record" text="Who you asked and what they said" onClick={() => setSheet('record')} />
    <Card icon={Building2} title="My agency" text={d?.mine ? d.mine.name : 'Open one and bring hosts'} to="/agency" />
    <Card icon={Handshake} title="BD" text="Bring agencies to ELU and earn" to="/agency?tab=bd" /></div>
    {sheet === 'find' && <FindAgency onClose={() => setSheet('')} send={async (code) => { load.setData(await post('/agency/ask', { code })); setSheet(''); say('Asked. They get to say yes'); }} />}{sheet === 'record' && <Record onClose={() => setSheet('')} />}</Page>;
}
function Mine({ d, go, invite }) {
  const a = d.mine, asked = a.hosts.filter((h) => h.status === 'asked'), rest = a.hosts.filter((h) => h.status !== 'asked');
  if (a.status !== 'open') return <Empty title={a.name}><p>{a.status === 'waiting' ? 'The ELU team is looking at your request. You get a message when your agency is open.' : 'This agency was closed by the ELU team.'}</p></Empty>;
  const Host = ({ h, children }) => <div className="row"><span className="row-main"><Avatar user={h.user} size={42} /><span><Name user={{ ...h.user, family: null }} /><small>{h.status === 'host' ? <Amount kind="beans" n={h.beans} size={13} /> : h.status === 'invited' ? 'Invited' : 'Wants to join'}</small></span></span>{children}</div>;
  return <><h2 translate="no">{a.name}</h2><Earned month={a.month} total={a.total} /><p className="muted">You earn {d.rates.share}% on top of what your hosts earn from gifts. It goes to your wallet right away.</p>
    <button className="btn wide" onClick={invite}><UserPlus size={18} />Invite a host</button>
    {asked.length > 0 && <><h2>Asking to join</h2><div className="list">{asked.map((h) => <Host key={h.user.id} h={h}><Go className="btn small ghost" onClick={go('host', { userId: h.user.id, yes: false })}>No</Go><Go className="btn small" onClick={go('host', { userId: h.user.id, yes: true })}>Accept</Go></Host>)}</div></>}
    <h2>Hosts</h2>{rest.length ? <div className="list">{rest.map((h) => <Host key={h.user.id} h={h}><Go className="btn small ghost" onClick={async () => { if (confirm(`Remove ${h.user.name} from your agency?`)) await go('host', { userId: h.user.id, yes: false })(); }}>Remove</Go></Host>)}</div> : <p className="muted">No hosts yet. Invite people who like to run rooms.</p>}</>;
}
function Open({ go, onClose }) {
  const [name, setName] = useState(''), [bd, setBd] = useState('');
  return <Sheet title="Open an agency" onClose={onClose}><label>Agency name<input value={name} maxLength="24" onChange={(e) => setName(e.target.value)} /></label>
    <label>ELU ID of who told you about it (optional)<input inputMode="numeric" value={bd} onChange={(e) => setBd(typedId(e.target.value))} placeholder="12345678" /></label>
    <p className="muted">The ELU team checks every new agency before it opens.</p><Go disabled={!name.trim()} onClick={() => go('open', { name, bd }, 'Sent. The ELU team will look at it')()}>Send</Go></Sheet>;
}
