import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Backpack, BadgeCheck, Bell, Briefcase, ChartNoAxesColumnIncreasing, ChevronRight, Copy, Ellipsis, Footprints, Gem, Heart, LifeBuoy, Link as LinkIcon, ListChecks, Search, Settings as Cog, Share2, Shield, Ticket, Trophy, UserCog, Users } from 'lucide-react';
import { PANEL, post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Face, Go, Loaded, Medals, Name, Page, Plate, ReportSheet, Sheet, SvipMark, Tick, UserRow, VipMark, fmt, nameColor, useLoad } from '../ui.jsx';
import { PageBits } from '../looks.jsx';
import { character } from '../characters.js';
import { flag } from '../countries.js';
import { Person } from '../Person.jsx';
import { ProfileForm } from './Login.jsx';
import { Moment } from './Moments.jsx';
import { FamilyTag, Pair } from './Social.jsx';
import { locale } from '../i18n/index.js';

function Card({ u, children }) {
  const { say } = useApp(), [list, setList] = useState(null), [tick, setTick] = useState(false);
  return (
    <section className="ig">
      <div className={`ig-cover cv-${u.cover} ${u.page || ''} ${u.frame || ''}`}>{u.page && <PageBits id={u.page} />}{character(u.avatar) ? <><span className="stand" /><Person avatar={u.avatar} /></> : <Avatar user={u} size={116} />}</div>
      <div className="ig-name"><h2 className={nameColor(u)} translate="no">{u.name}</h2>{u.verified && <button onClick={() => setTick(true)} aria-label="About the verified badge"><Tick size={24} /></button>}{u.svip > 0 && <SvipMark level={u.svip} size={13} />}{u.vip > 0 && <VipMark level={u.vip} size={17} />}</div>
      <div className="ig-marks"><i className="level">Lv {u.level}</i><i className="level charm"><Heart size={11} fill="currentColor" />{u.charm}</i>{u.plate && <Plate id={u.plate} />}<Medals ids={u.badges} size={34} /></div>
      <div className="ig-sub">{u.handle && <b>@{u.handle}</b>}{u.profession && <span className="job"><Briefcase size={14} />{u.profession}</span>}{u.gender && <span>{u.gender === 'male' ? '♂ Male' : '♀ Female'}</span>}{u.country && <span>{flag(u.country)} <span>{u.country}</span></span>}<FamilyTag family={u.family} /></div>
      {u.bio && <p translate="no" dir="auto">{u.bio}</p>}
      {u.link && <a className="ig-link" href={u.link} target="_blank" rel="noopener noreferrer nofollow ugc"><LinkIcon size={16} />{u.link.replace(/^https?:\/\/(www\.)?|\/$/g, '')}</a>}
      <div className="counts"><span><b>{fmt(u.posts)}</b>posts</span><button onClick={() => setList('followers')}><b>{fmt(u.followers)}</b>followers</button><button onClick={() => setList('following')}><b>{fmt(u.following)}</b>following</button><span><b>{fmt(u.gifts)}</b>gifts</span></div>
      {children}
      {u.cp && <div className={`cp-card ${u.card || ''}`}><Pair c={u.cp} size={52} /><Link to="/cp"><b>CP, day {u.cp.days}</b><small>{fmt(u.cp.points)} diamonds in gifts</small></Link></div>}
      <button className={`pill ${u.nice ? 'nice-id' : ''}`} onClick={() => navigator.clipboard.writeText(u.eluId).then(() => say('ELU ID copied'), () => {})}>ID {u.eluId}<Copy size={14} /></button>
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
const SHORTCUTS = [['/wallet', 'Wallet', '/art/i_wallet'], ['/badges', 'Badges', '/art/i_medal'], ['/store', 'Store', '/art/i_bag'], ['/vip', 'VIP', '/gifts/crown']];
/** The Me tab. */
export function Me() {
  const { me, say } = useApp(), load = useLoad(`/users/${me.id}`), [list, setList] = useState(''), c = load.data;
  const copy = () => navigator.clipboard.writeText(me.eluId).then(() => say('ELU ID copied'), () => say('Couldn’t copy. Your ID is ' + me.eluId, 'error'));
  const count = (n) => n > 0 && <em className="badge">{n > 99 ? '99+' : n}</em>, boxes = me.bag.box || 0;
  const first = [['/level', 'Level', ChartNoAxesColumnIncreasing, <small key="s">{`Lv ${me.level} · Charm ${me.charm}`}</small>], ['/bag', 'Bag', Backpack, count(boxes)], ['/control', 'User control', UserCog], [me.family ? `/family/${me.family.id}` : '/families', 'Family', Users, me.family && <small translate="no">{me.family.emoji} {me.family.name}</small>],
    ['/tasks', 'Tasks', ListChecks, count(me.ready)], ['/visitors', 'Visitors', Footprints, count(me.visitors)], ['/feedback', 'Help and feedback', LifeBuoy], ['/invite', 'Invite rewards', Share2]];
  const more = [['/alerts', 'Notifications', Bell, count(me.alerts)], ['/cp', 'Couple', Heart], ['/pass', 'ELU Pass', Ticket], ['/top', 'Rankings', Trophy], ['/verified', 'Verified badge', BadgeCheck, me.verified && <small>Active</small>],
    ...(me.role === 'seller' || me.stock > 0 ? [['/wallet', 'Diamond seller', Gem, <Amount key="s" kind="stock" n={me.stock} />]] : [])];
  const Row = ([to, label, Icon, extra]) => <Link key={to} className="row" to={to}><i className="m-ic"><Icon size={20} /></i><b>{label}</b>{extra}<ChevronRight size={18} /></Link>;
  return (
    <Page className="me">
      <Link className="icon me-gear" to="/settings" aria-label="Settings"><Cog /></Link>
      <header className="me-top"><Link to="/me/profile" className="row-main"><Avatar user={me} size={78} /><span><Name user={{ ...me, family: null }} /><small>See my profile and posts</small></span><ChevronRight size={20} /></Link>
        <button className={`pill ${me.nice ? 'nice-id' : ''}`} onClick={copy}>ID {me.eluId}<Copy size={14} /></button><Medals ids={me.badges} />{me.plate && <Plate id={me.plate} />}</header>
      {PANEL && me.role === 'admin' && <Link className="p-door" to="/panel"><Shield size={24} /><span><b>Admin panel</b><small>Manage people, VIP, inventory and rooms</small></span><ChevronRight size={18} /></Link>}
      <div className="counts three">{[['friends', 'Friends'], ['following', 'Following'], ['followers', 'Followers']].map(([id, l]) => <button key={id} disabled={!c} onClick={() => setList(id)}><b>{c ? fmt(c[id]) : '–'}</b>{l}</button>)}</div>
      <Link className="member svip-door" to="/svip"><img src={`/art/svip${Math.max(1, me.mySvip)}.webp`} alt="" /><span><b>{me.mySvip ? `You’re SVIP ${me.mySvip}` : 'SVIP'}</b><small>Own frames, entries and a coloured name</small></span><span className="btn small">Enter</span></Link>
      <nav className="shortcuts" aria-label="Shortcuts">{SHORTCUTS.map(([to, l, pic]) => <Link key={to} to={to}><i className="art"><img src={`${pic}.webp`} alt="" draggable="false" /></i>{l}</Link>)}</nav>
      <div className="list menu me-menu">{first.map(Row)}</div><div className="list menu me-menu">{more.map(Row)}</div>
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
      <div className="ig-cover cv-night verified-hero"><span className="stand" /><Person avatar="c:nova" /><Tick size={64} /></div>
      <h2>{me.verified ? 'You’re verified' : 'Stand out on ELU'}</h2>
      {me.verified && <p>Your badge is active until <b>{new Date(me.verifiedUntil).toLocaleDateString(locale())}</b>.</p>}
      <ul className="perks">
        <li><Tick size={26} /><span><b>Blue badge by your name</b><small>In rooms, chats, rankings and on your profile</small></span></li>
        <li><Face avatar="c:rayan" /><span><b>Two exclusive avatars</b><small>Captain Nova and Prince Rayan</small></span></li>
        <li><Search size={24} /><span><b>First in people search</b><small>Verified members are listed at the top</small></span></li>
      </ul>
      {short ? <Link className="btn wide" to="/wallet">Get diamonds ({fmt(price)} needed)</Link>
        : <Go className="btn wide" onClick={async () => { setMe(await post('/store/buy', { id: item.id, price })); say(me.verified ? 'Added 30 more days' : 'You’re verified'); }}>{me.verified ? 'Add 30 days' : 'Get verified for 30 days'} <Amount kind="diamonds" n={price} /></Go>}
      <p className="muted">It doesn’t renew by itself. Pretending to be someone else loses you the badge, with no refund.</p>
    </Page>
  );
}
export const EditProfile = () => { const nav = useNavigate(); return <Page title="Edit profile" back><ProfileForm onDone={() => nav('/me/profile', { replace: true })} /></Page>; };
