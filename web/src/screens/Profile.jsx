import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Bell, Building2, Gem, Handshake, UserPlus, Ticket, Briefcase, ChevronRight, Copy, Crown, Ellipsis, Heart, Link as LinkIcon, Clock, Moon, Search, Settings as Cog, Share2, Shield, ShoppingBag, Smartphone, Sun, Trophy, Users, Wallet as WalletIcon } from 'lucide-react';
import { PANEL, TEST_BUILD, api, choose, post, session } from '../api.js';
import { signOut } from '../login.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Face, Go, Loaded, Name, Page, ReportSheet, Sheet, Skeleton, Tick, UserRow, VipMark, day, fmt, nameColor, useLoad } from '../ui.jsx';
import { character } from '../characters.js';
import { flag } from '../countries.js';
import { Person3D } from '../Person3D.jsx';
import { ProfileForm } from './Login.jsx';
import { Moment } from './Moments.jsx';
import { FamilyTag, Pair } from './Social.jsx';
import { forget } from '../recent.js';
import { getHours, getTheme, setHours, setTheme } from '../theme.js';
import { play, setSound, soundOn } from '../sfx.js';
import { locale } from '../i18n/index.js';
import { LangPick, musicOn, setMusicOn } from '../Extras.jsx';

function Card({ u, children }) {
  const { say } = useApp(), [list, setList] = useState(null), [tick, setTick] = useState(false);
  return (
    <section className="ig">
      <div className={`ig-cover cv-${u.cover} ${u.frame || ''}`}>{character(u.avatar) ? <><span className="stand" /><Person3D avatar={u.avatar} /></> : <Avatar user={u} size={116} />}</div>
      <div className="ig-name"><h2 className={nameColor(u)} translate="no">{u.name}</h2>{u.verified && <button onClick={() => setTick(true)} aria-label="About the verified badge"><Tick size={24} /></button>}{u.vip > 0 && <VipMark level={u.vip} size={17} />}{u.level > 1 && <i className="level">Lv {u.level}</i>}</div>
      <div className="ig-sub">{u.handle && <b>@{u.handle}</b>}{u.profession && <span className="job"><Briefcase size={14} />{u.profession}</span>}{u.gender && <span>{u.gender === 'male' ? '♂ Male' : '♀ Female'}</span>}{u.country && <span>{flag(u.country)} {u.country}</span>}<FamilyTag family={u.family} /></div>
      {u.bio && <p translate="no" dir="auto">{u.bio}</p>}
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
    {list.length ? <div className="grid3">{list.map((x) => <button key={x.id} className={`post p${x.id % 5} ${x.text.length > 60 ? 'long' : ''}`} onClick={() => setOpen(x.id)}><span translate="no">{x.text}</span><small><Heart size={12} fill="currentColor" />{x.likes}</small></button>)}</div>
      : <p className="muted">{mine ? <>Nothing here yet. <Link className="strong" to="/moments">Share your first moment</Link></> : 'No posts yet.'}</p>}
    {m && <Sheet title="Post" onClose={() => setOpen(null)}><Moment m={m} reload={reload} /></Sheet>}
  </>;
}
const People1 = ({ path }) => { const load = useLoad(path); return <Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((u) => <UserRow key={u.id} user={u} />)}</div> : <p className="muted">No one yet.</p>}</Loaded>; };

function Insights() {
  const load = useLoad('/me/insights');
  return load.data && <section className="insights"><h2>Your last 7 days</h2><dl>{[['Gifts', load.data.gifts], ['Beans earned', load.data.beans], ['Posts', load.data.posts], ['Likes, all time', load.data.likes]].map(([k, v]) => <div key={k}><dd>{fmt(v)}</dd><dt>{k}</dt></div>)}</dl></section>;
}
const SHORTCUTS = [['/wallet', 'Wallet', WalletIcon], ['/store', 'Store', ShoppingBag], ['/pass', 'ELU Pass', Ticket], ['/cp', 'Couple', Heart]];
/** The Me tab. */
export function Me() {
  const { me, say, config } = useApp(), load = useLoad(`/users/${me.id}`), [list, setList] = useState(''), c = load.data;
  const copy = () => navigator.clipboard.writeText(me.eluId).then(() => say('ELU ID copied'), () => say('Couldn’t copy. Your ID is ' + me.eluId, 'error'));
  const invite = async () => {
    const text = `Join me on ELU. Use my invitation code ${me.eluId} and we both get free coins.`;
    if (navigator.share) await navigator.share({ text }).catch(() => {}); else { await navigator.clipboard.writeText(text); say('Invitation copied'); }
  };
  const rows = [['/alerts', 'Notifications', Bell, me.alerts > 0 && <em className="badge">{me.alerts}</em>], [me.family ? `/family/${me.family.id}` : '/families', 'Family', Users, me.family && <small translate="no">{me.family.emoji} {me.family.name}</small>], ['/top', 'Rankings', Trophy], ['/verified', 'Verified badge', BadgeCheck, me.verified && <small>Active</small>],
    ['/agency', 'Agency', Building2], ['/agency?tab=host', 'Become a host', UserPlus], ['/agency?tab=bd', 'BD', Handshake, <small key="s">Bring agencies</small>], ...(me.role === 'seller' || me.stock > 0 ? [['/wallet', 'Diamond seller', Gem, <Amount key="s" kind="stock" n={me.stock} />]] : [])];
  const Row = ([to, label, Icon, extra]) => <Link key={to} className="row" to={to}><Icon size={21} /><b>{label}</b>{extra}<ChevronRight size={18} /></Link>;
  return (
    <Page className="me">
      <header className="me-top"><Link to="/me/profile" className="row-main"><Avatar user={me} size={74} /><span><Name user={{ ...me, family: null }} /><small>See my profile and posts</small></span><ChevronRight size={20} /></Link>
        <button className="pill" onClick={copy}>ID {me.eluId}<Copy size={14} /></button></header>
      {PANEL && me.role === 'admin' && <Link className="p-door" to="/panel"><Shield size={24} /><span><b>Admin panel</b><small>Manage people, VIP, inventory and rooms</small></span><ChevronRight size={18} /></Link>}
      <div className="counts three">{[['friends', 'Friends'], ['following', 'Following'], ['followers', 'Followers']].map(([id, l]) => <button key={id} disabled={!c} onClick={() => setList(id)}><b>{c ? fmt(c[id]) : '–'}</b>{l}</button>)}</div>
      <Link className="member" to="/vip"><Crown size={34} /><span><b>{me.vip ? `You’re VIP ${me.vip}` : 'Become a VIP member'}</b><small>{me.vip ? `Until ${day(me.vipUntils[me.vip - 1])}` : 'Crests, colours and grand entries'}</small></span><span className="btn small">{me.vip ? 'My VIP' : 'See VIP'}</span></Link>
      <nav className="shortcuts" aria-label="Shortcuts">{SHORTCUTS.map(([to, l, Icon]) => <Link key={to} to={to}><i><Icon size={24} /></i>{l}</Link>)}</nav>
      <div className="list menu">
        {rows.map(Row)}
        <button className="row" onClick={invite}><Share2 size={21} /><b>Invite friends</b><small>You both get {config.economy.inviteCoins} coins</small><ChevronRight size={18} /></button>
        {Row(['/settings', 'Settings', Cog])}
      </div>
      {list && <Sheet title={{ friends: 'Friends', following: 'Following', followers: 'Followers' }[list]} onClose={() => setList('')}>{list === 'friends' && <p className="muted">Friends are people who follow each other.</p>}<People1 path={`/users/${me.id}/${list}`} /></Sheet>}
    </Page>
  );
}
export function MyProfile() {
  const { me } = useApp(), load = useLoad(`/users/${me.id}`);
  return (
    <Page title={me.handle || 'My profile'} back>
      <Loaded load={load} skeleton="profile">{(u) => <><Card u={{ ...u, ...me, cp: u.cp }}><div className="grid2"><Link className="btn" to="/me/edit">Edit profile</Link><Link className="btn ghost" to="/moments">New post</Link></div></Card>
        {me.profession && <Insights />}
        <Posts list={u.moments} reload={load.reload} mine /></>}</Loaded>
    </Page>
  );
}
export function Profile() {
  const { id } = useParams(), { me, refreshMe, say } = useApp(), load = useLoad(`/users/${id}`), [sheet, setSheet] = useState(''), nav = useNavigate();
  useEffect(() => { if (Number(id) === me.id) nav('/me/profile', { replace: true }); }, [id, me.id, nav]);
  return (
    <Page title={load.data?.handle || 'Profile'} back actions={load.data && <button className="icon" onClick={() => setSheet('more')} aria-label="More"><Ellipsis /></button>}>
      <Loaded load={load} skeleton="profile">{(u) => <><Card u={u}><div className="grid2">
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
  const { me, setMe, config, say } = useApp(), item = config.economy.store.find((x) => x.kind === 'verified'), price = item.plans[0].price, short = me.diamonds < price;
  return (
    <Page title="Verified" back actions={<Amount kind="diamonds" n={me.diamonds} />}>
      <div className="ig-cover cv-night verified-hero"><span className="stand" /><Person3D avatar="c:nova" /><Tick size={64} /></div>
      <h2>{me.verified ? 'You’re verified' : 'Stand out on ELU'}</h2>
      {me.verified && <p>Your badge is active until <b>{new Date(me.verifiedUntil).toLocaleDateString(locale())}</b>.</p>}
      <ul className="perks">
        <li><Tick size={26} /><span><b>Blue badge by your name</b><small>In rooms, chats, rankings and on your profile</small></span></li>
        <li><Face avatar="c:rayan" /><span><b>Two exclusive avatars</b><small>Captain Nova and show host Rayan</small></span></li>
        <li><Search size={24} /><span><b>First in people search</b><small>Verified members are listed at the top</small></span></li>
      </ul>
      {short ? <Link className="btn wide" to="/wallet">Get diamonds ({fmt(price)} needed)</Link>
        : <Go className="btn wide" onClick={async () => { setMe(await post('/store/buy', { id: item.id, price })); say(me.verified ? 'Added 30 more days' : 'You’re verified'); }}>{me.verified ? 'Add 30 days' : 'Get verified for 30 days'} <Amount kind="diamonds" n={price} /></Go>}
      <p className="muted">It doesn’t renew by itself. Pretending to be someone else loses you the badge, with no refund.</p>
    </Page>
  );
}
export const EditProfile = () => { const nav = useNavigate(); return <Page title="Edit profile" back><ProfileForm onDone={() => nav('/me/profile', { replace: true })} /></Page>; };
function Licences({ onClose }) {
  const [text, setText] = useState(''), [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); fetch('/licenses.txt').then((r) => (r.ok ? r.text() : Promise.reject())).then(setText).catch(() => setFailed(true)); };
  useEffect(load, []);
  return <Sheet title="Open-source licences" onClose={onClose}>{failed ? <Empty title="Couldn’t load this"><button className="btn" onClick={load}>Try again</button></Empty> : text ? <pre className="licences">{text}</pre> : <Skeleton />}</Sheet>;
}
export function Settings() {
  const { me, setMe } = useApp(), [look, setLook] = useState(getTheme()), [hours, setH] = useState(getHours()), [sound, setS] = useState(soundOn()), [music, setM] = useState(musicOn()), [notes, setNotes] = useState(false);
  const out = async () => { forget(me.id); await signOut(); session.set(null); setMe(null); };
  return (
    <Page title="Settings" back><div className="stack">
      <fieldset><legend>Appearance</legend><div className="looks">{[['time', 'By time of day', Clock], ['light', 'Light', Sun], ['dark', 'Dark', Moon], ['auto', 'Same as phone', Smartphone]].map(([id, l, Icon]) => <button key={id} aria-pressed={look === id} onClick={() => { setTheme(id); setLook(id); }}><Icon size={22} />{l}</button>)}</div>
        {look === 'time' && <><div className="grid2 hours">{['Day starts', 'Night starts'].map((l, i) => <label key={l}>{l}<input type="time" value={hours[i]} onChange={(e) => { if (!e.target.value) return; const h = hours.with(i, e.target.value); setH(h); setHours(h); }} /></label>)}</div><small>Light by day, dark by night. ELU changes by itself.</small></>}</fieldset>
      <LangPick />
      <label className="check"><input type="checkbox" checked={music} onChange={(e) => { setMusicOn(e.target.checked); setM(e.target.checked); }} />Music in the app</label>
      <label className="check"><input type="checkbox" checked={sound} onChange={(e) => { setSound(e.target.checked); setS(e.target.checked); play('pop', 3); }} />Sounds and vibration</label>
      <p>Be kind, keep it legal, and don’t share personal details in rooms. Report anyone who breaks this.</p>
      <button className="btn quiet" onClick={() => setNotes(true)}>Open-source licences</button>{notes && <Licences onClose={() => setNotes(false)} />}
      <Go className="btn ghost" onClick={out}>Log out</Go>
      {TEST_BUILD && <button className="btn ghost" onClick={() => choose(null)}>Change demo or server</button>}
      <Go className="btn danger" onClick={async () => { if (confirm('Delete your account for good? Your profile, chats, moments, diamonds and beans will be lost.')) { await api('DELETE', '/me'); await out(); } }}>Delete account</Go>
    </div></Page>
  );
}
