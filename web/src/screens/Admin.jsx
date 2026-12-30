import { useState } from 'react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { photoUrl } from '../photo.js';
import { Amount, Empty, Go, Loaded, Page, Sheet, Tabs, UserRow, ago, fmt, money, useLoad } from '../ui.jsx';

export function Admin() {
  const [tab, setTab] = useState('stats');
  return <Page title="Admin" back><Tabs value={tab} onChange={setTab} items={[['stats', 'Overview'], ['users', 'Users'], ['reports', 'Reports'], ['payouts', 'Payouts']]} />{{ stats: <Stats />, users: <Users />, reports: <Reports />, payouts: <Payouts /> }[tab]}</Page>;
}
function Stats() {
  const load = useLoad('/admin/stats');
  return <Loaded load={load}>{(s) => <><dl className="stats">{[['Users', fmt(s.users)], ['New today', fmt(s.newUsers)], ['Online', fmt(s.online)], ['Sales', money(s.revenue)], ['Sales today', money(s.revenueDay)], ['Open reports', fmt(s.reports)], ['Payouts to review', fmt(s.withdrawals)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <h2>Admin activity</h2><div className="list">{s.log.map((l) => <div className="row" key={l.id}><span>{l.action}</span><span className="meta">{l.name}, {ago(l.at)}</span></div>)}{!s.log.length && <p className="muted">Nothing yet.</p>}</div></>}</Loaded>;
}
function Users() {
  const [q, setQ] = useState(''), load = useLoad(`/admin/users?q=${encodeURIComponent(q.trim())}`), [u, setU] = useState(null);
  return <><div className="search"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or ELU ID" aria-label="Search users" /></div>
    <Loaded load={load}>{(l) => <div className="list">{l.map((x) => <UserRow key={x.id} user={x} sub={`ID ${x.eluId}${x.role !== 'user' ? `, ${x.role}` : ''}${x.banned ? ', suspended' : ''}`}><button className="btn small ghost" onClick={() => setU(x)}>Manage</button></UserRow>)}</div>}</Loaded>
    {u && <Manage u={u} onClose={() => { setU(null); load.reload(); }} setU={setU} />}</>;
}
function Manage({ u, setU, onClose }) {
  const { say } = useApp(), [cur, setCur] = useState('diamonds'), [amt, setAmt] = useState('');
  const save = (b) => async () => { setU(await post(`/admin/users/${u.id}`, b)); setAmt(''); say('Saved'); };
  return <Sheet title={u.name} onClose={onClose}>
    <p className="wrap"><Amount kind="diamonds" n={u.diamonds} /> <Amount kind="beans" n={u.beans} /> <Amount kind="coins" n={u.coins} />{u.role === 'seller' && <> Stock <Amount kind="stock" n={u.stock} /></>}</p>
    <div className="grid2"><label>Balance<select value={cur} onChange={(e) => setCur(e.target.value)}><option value="diamonds">Diamonds</option><option value="coins">Coins</option><option value="stock">Seller stock</option></select></label>
      <label>Add or remove<input value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="500 or -500" /></label></div>
    <Go disabled={!Number.isInteger(Number(amt)) || !Number(amt)} onClick={save({ adjust: { currency: cur, amount: Number(amt) } })}>Change balance</Go>
    <Go className="btn ghost" onClick={async () => { if (confirm('Remove this person’s profile and room photos?')) await save({ removePhotos: true })(); }}>Remove photos</Go>
    <Go className="btn ghost" onClick={save({ verifyBlocked: !u.verifyBlocked })}>{u.verifyBlocked ? 'Allow verified badge again' : 'Remove and block verified badge'}</Go>
    {u.role !== 'admin' && <div className="grid2"><Go className="btn ghost" onClick={save({ role: u.role === 'seller' ? 'user' : 'seller' })}>{u.role === 'seller' ? 'Stop being seller' : 'Make seller'}</Go><Go className="btn danger" onClick={save({ banned: !u.banned })}>{u.banned ? 'Lift suspension' : 'Suspend'}</Go></div>}
  </Sheet>;
}
function Reports() {
  const load = useLoad('/admin/reports'), close = (id, remove) => async () => { await post(`/admin/reports/${id}`, { remove }); await load.reload(); };
  return <Loaded load={load}>{(l) => l.length ? l.map((r) => <article className="moment" key={r.id}><b>{r.reason}</b><small> {r.type} reported by {r.reporter.name}, {ago(r.at)}</small>{r.owner && <UserRow user={r.owner} sub={`ID ${r.owner.eluId}`} />}{r.photo && <img className="report-photo" src={photoUrl(r.photo)} alt="Room cover" />}{r.content && <blockquote>{r.content}</blockquote>}{r.details && <p>{r.details}</p>}
    <div className="grid2"><Go className="btn ghost" onClick={close(r.id, false)}>Close report</Go>{r.type === 'room' && <Go className="btn ghost" onClick={async () => { await post(`/admin/reports/${r.id}`, { clean: true }); await load.reload(); }}>Clear name, rules and cover</Go>}{r.type !== 'user' && <Go className="btn danger" onClick={close(r.id, true)}>Remove {r.type}</Go>}</div></article>) : <Empty title="No open reports" />}</Loaded>;
}
function Payouts() {
  const load = useLoad('/admin/withdrawals'), settle = (id, paid) => async () => { if (confirm(paid ? 'Have you already sent the money?' : 'Reject and return the beans?')) { await post(`/admin/withdrawals/${id}`, { paid }); await load.reload(); } };
  return <Loaded load={load}>{(l) => l.length ? l.map((w) => <article className="moment" key={w.id}><UserRow user={w.user} sub={`ID ${w.user.eluId}`}><b>{money(w.paise)}</b></UserRow><p>{w.method}: <b>{w.account}</b><br /><small>{fmt(w.beans)} beans, {ago(w.at)}</small></p>
    <div className="grid2"><Go onClick={settle(w.id, true)}>Mark as paid</Go><Go className="btn ghost" onClick={settle(w.id, false)}>Reject</Go></div></article>) : <Empty title="No payouts to review" />}</Loaded>;
}
