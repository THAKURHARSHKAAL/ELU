import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Briefcase, ChevronRight, Copy, Crown, Ellipsis, Heart, Link as LinkIcon, Search, Settings as Cog, Share2, Shield, ShoppingBag, Trophy, Users, Wallet as WalletIcon } from 'lucide-react';
import { TEST_BUILD, api, choose, post, session } from '../api.js';
import { signOut } from '../login.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Face, Go, Loaded, Page, ReportSheet, Sheet, Tick, UserRow, fmt, useLoad } from '../ui.jsx';
import { character } from '../characters.js';
import { flag } from '../countries.js';
import { Character3D } from '../Character3D.jsx';
import { ProfileForm } from './Login.jsx';
import { Moment } from './Moments.jsx';
import { FamilyTag, Pair } from './Social.jsx';

function Card({ u, children }) {
  const { say } = useApp(), [list, setList] = useState(null), [tick, setTick] = useState(false);
  return (
    <section className="ig">
      <div className={`ig-cover cv-${u.cover} ${u.frame || ''}`}>{character(u.avatar) ? <><span className="stand" /><Character3D avatar={u.avatar} /></> : <Avatar user={u} size={116} />}</div>
      <div className="ig-name"><h2>{u.name}</h2>{u.verified && <button onClick={() => setTick(true)} aria-label="About the verified badge"><Tick size={24} /></button>}{u.vip && <Crown size={20} className="vip" aria-label="VIP" />}{u.level > 1 && <i className="level">Lv {u.level}</i>}</div>
      <div className="ig-sub">{u.handle && <b>@{u.handle}</b>}{u.profession && <span className="job"><Briefcase size={14} />{u.profession}</span>}{u.gender && <span>{u.gender === 'male' ? '♂ Male' : '♀ Female'}</span>}{u.country && <span>{flag(u.country)} {u.country}</span>}<FamilyTag family={u.family} /></div>
      {u.bio && <p>{u.bio}</p>}
      {u.link && <a className="ig-link" href={u.link} target="_blank" rel="noopener noreferrer nofollow ugc"><LinkIcon size={16} />{u.link.replace(/^https?:\/\/(www\.)?|\/$/g, '')}</a>}
      <div className="counts"><span><b>{fmt(u.posts)}</b>posts</span><button onClick={() => setList('followers')}><b>{fmt(u.followers)}</b>followers</button><button onClick={() => setList('following')}><b>{fmt(u.following)}</b>following</button><span><b>{fmt(u.gifts)}</b>gifts</span></div>
      {children}
      {u.cp && <div className="cp-card"><Pair c={u.cp} size={52} /><Link to="/cp"><b>CP, day {u.cp.days}</b><small>{fmt(u.cp.points)} diamonds in gifts</small></Link></div>}
      <button className="pill" onClick={() => navigator.clipboard.writeText(u.eluId).then(() => say('ELU ID copied'), () => {})}>ID {u.eluId}<Copy size={14} /></button>
      {list && <Sheet title={list === 'followers' ? 'Followers' : 'Following'} onClose={() => setList(null)}><People1 path={`/users/${u.id}/${list}`} /></Sheet>}
      {tick && <Sheet title="Verified member" onClose={() => setTick(false)}><p>{u.name} pays for ELU’s verified badge. ELU can take it away from anyone who pretends to be someone else. It does not prove who a person is.</p><Link className="btn ghost" to="/verified">See what’s included</Link></Sheet>}
    </section>
  );
}
/** Posts as a grid of cards. Tap one to open it. */
function Posts({ list, reload, mine }) {
  const [open, setOpen] = useState(null), m = list.find((x) => x.id === open);
  return <>
    <h2>Posts</h2>
    {list.length ? <div className="grid3">{list.map((x) => <button key={x.id} className={`post p${x.id % 5} ${x.text.length > 60 ? 'long' : ''}`} onClick={() => setOpen(x.id)}><span>{x.text}</span><small><Heart size={12} fill="currentColor" />{x.likes}</small></button>)}</div>
      : <p className="muted">{mine ? <>Nothing here yet. <Link className="strong" to="/moments">Share your first moment</Link></> : 'No posts yet.'}</p>}
    {m && <Sheet title="Post" onClose={() => setOpen(null)}><Moment m={m} reload={reload} /></Sheet>}
  </>;
}
const People1 = ({ path }) => { const load = useLoad(path); return <Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((u) => <UserRow key={u.id} user={u} />)}</div> : <p className="muted">No one yet.</p>}</Loaded>; };

function Insights() {
  const load = useLoad('/me/insights');
  return load.data && <section className="insights"><h2>Your last 7 days</h2><dl>{[['Gifts', load.data.gifts], ['Beans earned', load.data.beans], ['Posts', load.data.posts], ['Likes, all time', load.data.likes]].map(([k, v]) => <div key={k}><dd>{fmt(v)}</dd><dt>{k}</dt></div>)}</dl></section>;
}
export function MyProfile() {
  const { me, say, config } = useApp(), load = useLoad(`/users/${me.id}`);
  const invite = async () => {
    const text = `Join me on ELU. Use my invitation code ${me.eluId} and we both get free coins.`;
    if (navigator.share) await navigator.share({ text }).catch(() => {}); else { await navigator.clipboard.writeText(text); say('Invitation copied'); }
  };
  const links = [['/families', 'Family', Users], ['/cp', 'CP', Heart], ['/people', 'Find people', Search], ['/wallet', 'Wallet', WalletIcon, <Amount key="d" kind="diamonds" n={me.diamonds} />], ['/verified', me.verified ? 'Verified badge' : 'Get verified', BadgeCheck], ['/store', 'Store', ShoppingBag], ['/top', 'Rankings', Trophy], ['/settings', 'Settings', Cog], ...(me.role === 'admin' ? [['/admin', 'Admin', Shield]] : [])];
  return (
    <Page title={me.handle || 'Me'} actions={<Link className="icon" to="/settings" aria-label="Settings"><Cog /></Link>}>
      <Loaded load={load}>{(u) => <><Card u={{ ...u, ...me, cp: u.cp }}><div className="grid2"><Link className="btn" to="/me/edit">Edit profile</Link><Link className="btn ghost" to="/moments">New post</Link></div></Card>
        {me.profession && <Insights />}
        <button className="banner invite" onClick={invite}><span><b>Invite friends</b><small>Your code is {me.eluId}. You both get {config.economy.inviteCoins} coins</small></span><Share2 size={24} /></button>
        <Posts list={u.moments} reload={load.reload} mine />
        <div className="list menu">{links.map(([to, label, Icon, extra]) => <Link key={to} className="row" to={to}><Icon size={21} /><b>{label}</b>{extra}<ChevronRight size={18} /></Link>)}</div></>}</Loaded>
    </Page>
  );
}
export function Profile() {
  const { id } = useParams(), { me, refreshMe, say } = useApp(), load = useLoad(`/users/${id}`), [sheet, setSheet] = useState(''), nav = useNavigate();
  useEffect(() => { if (Number(id) === me.id) nav('/me', { replace: true }); }, [id, me.id, nav]);
  return (
    <Page title={load.data?.handle || 'Profile'} back actions={load.data && <button className="icon" onClick={() => setSheet('more')} aria-label="More"><Ellipsis /></button>}>
      <Loaded load={load}>{(u) => <><Card u={u}><div className="grid2">
        <Go onClick={async () => { await post(`/users/${id}/follow`); await load.reload(); }} className={u.isFollowing ? 'btn ghost' : 'btn'} disabled={u.isBlocked}>{u.isFollowing ? 'Following' : 'Follow'}</Go>
        <Link className="btn ghost" to={`/chats/${id}`}>Message</Link></div></Card>
        <Posts list={u.moments} reload={load.reload} />
        {sheet === 'more' && <Sheet title={u.name} onClose={() => setSheet('')}>
          {!u.cp && !u.isBlocked && <Go className="btn" onClick={async () => { const r = await post('/cp/ask', { userId: u.id }); setSheet(''); say(r.active ? `You and ${u.name} are CP now` : `Asked ${u.name} to be your CP`); }}><Heart size={18} fill="currentColor" />Ask to be my CP</Go>}
          <Go className="btn ghost" onClick={async () => { if (u.isBlocked || confirm(`Block ${u.name}? You won’t get messages from each other.`)) { await post(`/users/${id}/block`); setSheet(''); await Promise.all([load.reload(), refreshMe()]); } }}>{u.isBlocked ? 'Unblock' : 'Block'}</Go>
          <button className="btn danger" onClick={() => setSheet('report')}>Report</button></Sheet>}
      </>}</Loaded>
      {sheet === 'report' && <ReportSheet type="user" id={Number(id)} onClose={() => setSheet('')} />}
    </Page>
  );
}
/** Sells the verified badge. */
export function Verified() {
  const { me, setMe, config, say } = useApp(), item = config.economy.store.find((x) => x.kind === 'verified'), short = me.diamonds < item.price;
  return (
    <Page title="Verified" back actions={<Amount kind="diamonds" n={me.diamonds} />}>
      <div className="ig-cover cv-night verified-hero"><span className="stand" /><Character3D avatar="c:nova" /><Tick size={64} /></div>
      <h2>{me.verified ? 'You’re verified' : 'Stand out on ELU'}</h2>
      {me.verified && <p>Your badge is active until <b>{new Date(me.verifiedUntil).toLocaleDateString()}</b>.</p>}
      <ul className="perks">
        <li><Tick size={26} /><span><b>Blue badge by your name</b><small>In rooms, chats, rankings and on your profile</small></span></li>
        <li><Face avatar="c:draco" /><span><b>Two exclusive characters</b><small>Draco the dragon and Nova the astronaut</small></span></li>
        <li><Search size={24} /><span><b>First in people search</b><small>Verified members are listed at the top</small></span></li>
      </ul>
      {short ? <Link className="btn wide" to="/wallet">Get diamonds ({fmt(item.price)} needed)</Link>
        : <Go className="btn wide" onClick={async () => { setMe(await post('/store/buy', { id: item.id })); say(me.verified ? 'Added 30 more days' : 'You’re verified'); }}>{me.verified ? 'Add 30 days' : 'Get verified for 30 days'} <Amount kind="diamonds" n={item.price} /></Go>}
      <p className="muted">It doesn’t renew by itself. Pretending to be someone else loses you the badge, with no refund.</p>
    </Page>
  );
}
export const EditProfile = () => { const nav = useNavigate(); return <Page title="Edit profile" back><ProfileForm onDone={() => nav('/me', { replace: true })} /></Page>; };
export function People() {
  const [q, setQ] = useState(''), [find, setFind] = useState('');
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const load = useLoad(`/users?q=${encodeURIComponent(find)}`);
  return <Page title="Find people" back><div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, @username or ELU ID" aria-label="Search people" /></div>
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
