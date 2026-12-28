import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Copy, Pencil, Search, Settings as Cog, Shield, ShoppingBag, Trophy, Wallet as WalletIcon } from 'lucide-react';
import { TEST_BUILD, api, choose, post, session } from '../api.js';
import { signOut } from '../login.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Name, Page, ReportSheet, Sheet, UserRow, useLoad } from '../ui.jsx';
import { ProfileForm } from './Login.jsx';
import { Moment } from './Moments.jsx';

function Card({ u, children }) {
  const { say } = useApp(), [list, setList] = useState(null);
  return (
    <section className="profile">
      <Avatar user={u} size={104} /><h2><Name user={u} /></h2>
      <button className="pill" onClick={() => navigator.clipboard.writeText(u.eluId).then(() => say('ELU ID copied'), () => {})}>ID {u.eluId}<Copy size={14} /></button>
      {u.bio && <p>{u.bio}</p>}{u.country && <small>{u.country}</small>}
      <div className="counts"><button onClick={() => setList('followers')}><b>{u.followers}</b>followers</button><button onClick={() => setList('following')}><b>{u.following}</b>following</button><span><b>{u.gifts}</b>gifts</span></div>
      {children}
      {list && <Sheet title={list === 'followers' ? 'Followers' : 'Following'} onClose={() => setList(null)}><People1 path={`/users/${u.id}/${list}`} /></Sheet>}
    </section>
  );
}
const People1 = ({ path }) => { const load = useLoad(path); return <Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((u) => <UserRow key={u.id} user={u} />)}</div> : <p className="muted">No one yet.</p>}</Loaded>; };

export function MyProfile() {
  const { me } = useApp(), load = useLoad(`/users/${me.id}`);
  const links = [['/wallet', 'Wallet', WalletIcon, <Amount key="d" kind="diamonds" n={me.diamonds} />], ['/store', 'Store', ShoppingBag], ['/top', 'Rankings', Trophy], ['/settings', 'Settings', Cog], ...(me.role === 'admin' ? [['/admin', 'Admin', Shield]] : [])];
  return (
    <Page title="Me" actions={<Link className="icon" to="/me/edit" aria-label="Edit profile"><Pencil /></Link>}>
      <Loaded load={load}>{(u) => <><Card u={{ ...u, ...me, name: me.name }} />
        <div className="list menu">{links.map(([to, label, Icon, extra]) => <Link key={to} className="row" to={to}><Icon size={21} /><b>{label}</b>{extra}<ChevronRight size={18} /></Link>)}</div>
        {u.moments.map((m) => <Moment key={m.id} m={m} reload={load.reload} />)}</>}</Loaded>
    </Page>
  );
}
export function Profile() {
  const { id } = useParams(), { me } = useApp(), load = useLoad(`/users/${id}`), [report, setReport] = useState(false), nav = useNavigate(), { refreshMe } = useApp();
  useEffect(() => { if (Number(id) === me.id) nav('/me', { replace: true }); }, [id, me.id, nav]);
  return (
    <Page title="Profile" back>
      <Loaded load={load}>{(u) => <><Card u={u}><div className="grid2">
        <Go onClick={async () => { await post(`/users/${id}/follow`); await load.reload(); }} className={u.isFollowing ? 'btn ghost' : 'btn'} disabled={u.isBlocked}>{u.isFollowing ? 'Following' : 'Follow'}</Go>
        <Link className="btn ghost" to={`/chats/${id}`}>Message</Link>
        <Go className="btn quiet" onClick={async () => { if (u.isBlocked || confirm(`Block ${u.name}? You won’t get messages from each other.`)) { await post(`/users/${id}/block`); await Promise.all([load.reload(), refreshMe()]); } }}>{u.isBlocked ? 'Unblock' : 'Block'}</Go>
        <button className="btn quiet" onClick={() => setReport(true)}>Report</button></div></Card>
        {u.moments.map((m) => <Moment key={m.id} m={m} reload={load.reload} />)}</>}</Loaded>
      {report && <ReportSheet type="user" id={Number(id)} onClose={() => setReport(false)} />}
    </Page>
  );
}
export const EditProfile = () => { const nav = useNavigate(); return <Page title="Edit profile" back><ProfileForm onDone={() => nav('/me', { replace: true })} /></Page>; };
export function People() {
  const [q, setQ] = useState(''), [find, setFind] = useState('');
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const load = useLoad(`/users?q=${encodeURIComponent(find)}`);
  return <Page title="Find people" back><div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or ELU ID" aria-label="Search people" /></div>
    <Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((u) => <UserRow key={u.id} user={u}><Link className="btn small ghost" to={`/chats/${u.id}`}>Message</Link></UserRow>)}</div> : <Empty title="No one found"><p>Check the name or ask for their ELU ID.</p></Empty>}</Loaded></Page>;
}
export function Settings() {
  const { setMe } = useApp();
  const out = async () => { await signOut(); session.set(null); setMe(null); };
  return (
    <Page title="Settings" back><div className="stack">
      <p>Be kind, keep it legal, and don’t share personal details in rooms. Report anyone who breaks this.</p>
      <Go className="btn ghost" onClick={out}>Log out</Go>
      {TEST_BUILD && <button className="btn ghost" onClick={() => choose(null)}>Change demo or server</button>}
      <Go className="btn danger" onClick={async () => { if (confirm('Delete your account for good? Your profile, chats, moments, diamonds and beans will be lost.')) { await api('DELETE', '/me'); await out(); } }}>Delete account</Go>
    </div></Page>
  );
}
