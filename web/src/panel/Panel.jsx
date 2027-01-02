/** @jsxImportSource react */
// The admin panel stays in English.
// The ELU team's own side, apart from the app and behind its own login (screens/AdminLogin.jsx). Its own file in the build: VITE_PANEL=0 leaves it out completely.
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Building2, ArrowLeft, CalendarDays, Crown, Flag, Gauge, House, ImagePlus, IndianRupee, LifeBuoy, LogOut, MessageSquareText, Package, Plus, Search, Users } from 'lucide-react';
import { api, post, session } from '../api.js';
import { signOut } from '../login.js';
import { useApp } from '../store.jsx';
import { photoUrl } from '../photo.js';
import { mediaUrl, uploadMedia } from '../media.js';
import { GiftIcon } from '../gifts.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Name, ago, day, fmt, money, useLoad } from '../ui.jsx';
import { Preview, StoreLooks } from '../looks.jsx';
import './panel.css';

const NAV = [['', 'Overview', Gauge], ['people', 'People', Users], ['inventory', 'Inventory', Package], ['rooms', 'Rooms', House], ['posts', 'Posts', MessageSquareText], ['families', 'Families', Crown], ['events', 'Events', CalendarDays], ['sales', 'Sales', IndianRupee], ['reports', 'Reports', Flag], ['feedback', 'Feedback', LifeBuoy], ['agencies', 'Agencies', Building2]];
const lasts = (d) => (d ? `${d} days` : 'For good');
const KINDS = { frame: 'Frames', entry: 'Entries', bubble: 'Chat bubbles', theme: 'Room themes', wall: 'Wallpapers', seat: 'Seats', ring: 'Mic rings', page: 'Profile pages', card: 'CP cards', box: 'Box skins', emoji: 'Emojis', set: 'Sets', id: 'Special IDs', plate: 'Name plates' };
const Pics = ({ list }) => (list?.length ? <div className="p-media">{list.map((m) => (m.kind === 'video' ? <video key={m.id} src={`${mediaUrl(m.id)}#t=0.1`} controls playsInline preload="metadata" /> : <a key={m.id} href={mediaUrl(m.id)} target="_blank" rel="noreferrer"><img src={mediaUrl(m.id)} alt="" /></a>))}</div> : null);

export default function Panel() {
  const { me, setMe } = useApp(), nav = useNavigate(), { pathname } = useLocation();
  const out = async () => { await signOut(); session.set(null); setMe(null); nav('/', { replace: true }); };
  useEffect(() => { document.querySelector('.panel aside a.active')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [pathname]);
  if (me.role !== 'admin') return <main className="panel-stop"><Empty title="Only for the ELU team"><p>{me.name} isn’t an admin. Log in with an admin account to open this side.</p><Go onClick={out}>Log out</Go></Empty></main>;
  return (
    <div className="panel">
      <aside>
        <header><b>ELU admin</b><small>{me.name}</small></header>
        <nav aria-label="Admin">{NAV.map(([to, l, Icon]) => <NavLink key={l} to={`/panel/${to}`} end={!to}><Icon size={20} />{l}</NavLink>)}</nav>
        <Go className="leave" onClick={out}><LogOut size={18} />Log out</Go>
      </aside>
      <main>
        <Routes>
          <Route index element={<Overview />} /><Route path="people" element={<People />} /><Route path="people/:id" element={<Person />} /><Route path="inventory" element={<Inventory />} />
          <Route path="rooms" element={<Rooms />} /><Route path="posts" element={<Posts />} /><Route path="reports" element={<Reports />} /><Route path="agencies" element={<Agencies />} /><Route path="feedback" element={<FeedbackBox />} />
          <Route path="families" element={<Families />} /><Route path="events" element={<Events />} /><Route path="sales" element={<Sales />} />
          <Route path="*" element={<Navigate to="/panel" replace />} />
        </Routes>
      </main>
    </div>
  );
}
/** What people wrote under Help and feedback. An answer arrives in their notifications. */
function FeedbackBox() {
  const load = useLoad('/admin/feedback'), { say } = useApp(), [text, setText] = useState({});
  return <><h1>Feedback</h1><Loaded load={load}>{(l) => l.length ? l.map((x) => <section className="p-card" key={x.id}><Who user={x.user} sub={`${x.reason}, ${ago(x.at)}`}><span className="p-marks"><i>{x.status === 'open' ? 'open' : 'done'}</i></span></Who><blockquote>{x.text}</blockquote><Pics list={x.media} />
    {x.reply && <p>You answered: {x.reply}</p>}{x.status === 'open' && <><label>Answer (optional)<textarea rows="2" maxLength="300" value={text[x.id] || ''} onChange={(e) => setText({ ...text, [x.id]: e.target.value })} /></label><Go onClick={async () => { await post(`/admin/feedback/${x.id}`, { reply: text[x.id] || '' }); await load.reload(); say(text[x.id]?.trim() ? 'Answer sent' : 'Closed'); }}>{text[x.id]?.trim() ? 'Send answer' : 'Close without answer'}</Go></>}</section>) : <Empty title="No feedback yet"><p>It shows up here when people write to you.</p></Empty>}</Loaded></>;
}
const Who = ({ user, sub, children }) => <div className="p-row"><NavLink to={`/panel/people/${user.id}`} className="row-main"><Avatar user={user} size={42} /><span><Name user={{ ...user, family: null }} /><small>{sub ?? user.eluId}</small></span></NavLink>{children}</div>;
const Log = ({ list }) => (list.length ? <ul className="p-log">{list.map((l) => <li key={l.id}><span>{l.action}</span><small>{l.name}, {ago(l.at)}</small></li>)}</ul> : <p className="muted">Nothing yet.</p>);

function Overview() {
  const { say } = useApp(), load = useLoad('/admin/stats'), [text, setText] = useState('');
  return <><h1>Overview</h1><Loaded load={load}>{(s) => <>
    <dl className="p-stats">{[['People', fmt(s.users)], ['New today', fmt(s.newUsers)], ['Online now', fmt(s.online)], ['VIP members', fmt(s.vip)], ['Open rooms', fmt(s.rooms)], ['Sales', money(s.revenue)], ['Sales today', money(s.revenueDay)], ['Open reports', fmt(s.reports), 'reports']].map(([k, v, to]) => <div key={k}><dt>{k}</dt><dd>{to ? <NavLink to={`/panel/${to}`}>{v}</NavLink> : v}</dd></div>)}</dl>
    <section className="p-card"><h2>Send a notice to everyone</h2><label>Message<textarea rows="2" maxLength="300" value={text} onChange={(e) => setText(e.target.value)} placeholder="It arrives in everyone’s Notifications" /></label>
      <Go disabled={text.trim().length < 3} onClick={async () => { if (!confirm(`Send this to all ${fmt(s.users)} people?\n\n${text.trim()}`)) return; const r = await post('/admin/announce', { text }); setText(''); say(`Sent to ${fmt(r.sent)} people`); await load.reload(); }}>Send notice</Go></section>
    <section className="p-card"><h2>What admins did</h2><Log list={s.log} /></section></>}</Loaded></>;
}

const FILTERS = [['all', 'Everyone'], ['new', 'New this week'], ['vip', 'VIP'], ['verified', 'Verified'], ['sellers', 'Sellers'], ['banned', 'Suspended']];
function People() {
  const [q, setQ] = useState(''), [filter, setFilter] = useState('all'), [older, setOlder] = useState({ key: '', users: [], more: null }), key = `${filter}|${q.trim()}`;
  const path = `/admin/users?${new URLSearchParams({ q: q.trim(), filter })}`, load = useLoad(path), extra = older.key === key ? older : { users: [], more: null };
  return <><h1>People</h1>
    <div className="search"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, @username or ELU ID" aria-label="Search people" /></div>
    <div className="p-chips">{FILTERS.map(([id, l]) => <button key={id} aria-pressed={id === filter} onClick={() => setFilter(id)}>{l}</button>)}</div>
    <Loaded load={load}>{(d) => { const list = [...d.users, ...extra.users]; return list.length ? <section className="p-card">{list.map((u) => <Who key={u.id} user={u} sub={u.eluId}>
      <span className="p-marks">{u.role !== 'user' && <i>{u.role}</i>}{u.banned && <i className="bad">suspended</i>}{!u.onboarded && <i>signing up</i>}</span><Amount kind="coins" n={u.coins} /></Who>)}
      {(extra.more ?? d.more) && <Go className="btn ghost" onClick={async () => { const r = await api('GET', `${path}&before=${list.at(-1).id}`); setOlder({ key, users: [...extra.users, ...r.users], more: r.more }); }}>Show more</Go>}</section> : <Empty title="No one found"><p>Try another name or ID.</p></Empty>; }}</Loaded></>;
}

function Person() {
  const { id } = useParams(), { me, say, refreshMe, config } = useApp(), load = useLoad(`/admin/users/${id}`), nav = useNavigate();
  const save = async (b, done = 'Saved') => { load.setData(await post(`/admin/users/${id}`, b)); if (Number(id) === me.id) await refreshMe(); say(done); };
  return <><button className="p-back" onClick={() => nav('/panel/people')}><ArrowLeft size={18} />People</button><Loaded load={load} skeleton="profile">{(u) => <>
    <section className="p-card p-head"><Avatar user={u} size={76} /><div><h1><Name user={{ ...u, family: null }} /></h1>
      <button className="pill" onClick={() => navigator.clipboard.writeText(u.eluId).then(() => say('ELU ID copied'), () => say(u.eluId))}>{u.eluId}</button>
      <p className="p-marks">{u.role !== 'user' && <i>{u.role}</i>}{u.banned && <i className="bad">suspended</i>}{u.family && <i>{u.family.emoji} {u.family.name}</i>}</p></div></section>
    <div className="p-cols"><Vip u={u} save={save} /><Items u={u} save={save} store={config.economy.store} /><Balance u={u} save={save} /><Account u={u} save={save} />
      <section className="p-card"><h2>About</h2><dl className="p-facts">{[['Joined', day(u.createdAt)], ['Log in', u.login], ['Age', u.age ?? 'Not given'], ['Country', u.country || 'Not given'], ['Username', u.handle ? `@${u.handle}` : 'None'], ['Profession', u.profession || 'None'], ['Followers', fmt(u.counts.followers)], ['Posts', fmt(u.counts.posts)], ['Friends invited', fmt(u.counts.invited)], ['Spent', money(u.counts.paid)], ['Reports about them', fmt(u.counts.reports)], ['Blocked by', fmt(u.counts.blockedBy)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {u.invitedBy && <p>Invited by <NavLink className="strong" to={`/panel/people/${u.invitedBy.id}`}>{u.invitedBy.name} {u.invitedBy.eluId}</NavLink></p>}{u.bio && <blockquote>{u.bio}</blockquote>}{u.link && <p className="muted">{u.link}</p>}
        {u.rooms.length > 0 && <p>Rooms: {u.rooms.map((r) => `${r.emoji} ${r.title} (${r.code})`).join(', ')}</p>}</section>
      <section className="p-card"><h2>Balance history</h2>{u.ledger.length ? <div className="p-table"><table><thead><tr><th>What</th><th>Change</th><th>Left</th><th>When</th></tr></thead><tbody>{u.ledger.map((l) => <tr key={l.id}><td>{l.note || l.kind}</td><td className={l.delta < 0 ? 'minus' : 'plus'}>{l.delta > 0 && '+'}{fmt(l.delta)} {l.currency}</td><td>{fmt(l.balance)}</td><td>{ago(l.at)}</td></tr>)}</tbody></table></div> : <p className="muted">Nothing yet.</p>}</section>
      <section className="p-card"><h2>What admins did here</h2><Log list={u.log} /></section></div></>}</Loaded></>;
}
const Days = ({ value, onChange, label = 'Days', forever }) => <label>{label}<select value={value} onChange={(e) => onChange(Number(e.target.value))}>{[1, 7, 30, 90, 365, ...(forever ? [0] : [])].map((d) => <option key={d} value={d}>{d === 1 ? '1 day' : lasts(d)}</option>)}</select></label>;

function Vip({ u, save }) {
  const [level, setLevel] = useState(1), [days, setDays] = useState(30), [tick, setTick] = useState(30), now = Date.now();
  return <section className="p-card"><h2>VIP, badge and pass</h2>
    <div className="p-list">{u.vipUntils.map((t, i) => t > now && <div className="p-row" key={i}><span className="grow"><b>VIP {i + 1}</b><small>{u.vip > i + 1 ? 'Waits, then runs to' : 'Active until'} {day(t)}</small></span><Go className="btn small ghost" onClick={async () => { if (confirm(`Remove VIP ${i + 1} from ${u.name}?`)) await save({ vip: { level: i + 1, days: 0 } }, 'VIP removed'); }}>Remove</Go></div>)}
      {!u.vip && <p className="muted">Not a VIP member.</p>}</div>
    <div className="p-form"><label>Level<select value={level} onChange={(e) => setLevel(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>VIP {l}</option>)}</select></label><Days value={days} onChange={setDays} /><Go onClick={() => save({ vip: { level, days } }, `VIP ${level} added`)}>Give VIP</Go></div>
    <div className="p-list"><div className="p-row"><span className="grow"><b>Verified badge</b><small>{u.verifyBlocked ? 'Blocked for this person' : u.verified ? `Until ${day(u.verifiedUntil)}` : 'Not active'}</small></span>{u.verified && <Go className="btn small ghost" onClick={() => save({ verifyDays: 0 }, 'Badge removed')}>Remove</Go>}<Go className="btn small ghost" onClick={() => save({ verifyBlocked: !u.verifyBlocked })}>{u.verifyBlocked ? 'Allow' : 'Block'}</Go></div></div>
    {!u.verifyBlocked && <div className="p-form"><Days label="Badge for" value={tick} onChange={setTick} /><Go className="btn ghost" onClick={() => save({ verifyDays: tick }, 'Badge added')}>Give badge</Go></div>}
    <div className="p-list"><div className="p-row"><span className="grow"><b>ELU Pass, {u.pass.season}</b><small>Level {u.pass.level} of {u.pass.levels}, {fmt(u.pass.points)} points{u.pass.hasPlus && ', has Plus'}</small></span>{!u.pass.hasPlus && <Go className="btn small ghost" onClick={() => save({ passPlus: true }, 'Pass Plus added')}>Give Plus</Go>}</div></div></section>;
}
function Items({ u, save, store }) {
  const [id, setId] = useState('frame-petal'), [days, setDays] = useState(30), has = u.items.map((x) => ({ ...x, item: store.find((s) => s.id === x.id) })).filter((x) => x.item), pick = store.find((x) => x.id === id);
  return <section className="p-card"><h2>Inventory</h2>
    {has.length ? <div className="p-list">{has.map(({ item, until }) => <div className="p-row" key={item.id}><span className={`p-pic k-${item.kind}`}><Preview item={item} me={{ ...u, frame: null }} Avatar={Avatar} size={38} /></span><span className="grow"><b>{item.name}</b><small>{until ? `Until ${day(until)}` : 'For good'}{u.wearing[item.kind] === item.id && ', wearing it'}</small></span><Go className="btn small ghost" onClick={async () => { if (confirm(`Take ${item.name} from ${u.name}?`)) await save({ take: item.id }, 'Item taken back'); }}>Take</Go></div>)}</div> : <p className="muted">No items yet{u.vip > 0 && '. Things that come with VIP aren’t listed here'}.</p>}
    <div className="p-form"><label className="wide">Item<select value={id} onChange={(e) => setId(e.target.value)}>{Object.entries(KINDS).map(([k, l]) => <optgroup key={k} label={l}>{store.filter((x) => x.kind === k).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}</select></label><Days value={days} onChange={setDays} forever /><Go onClick={() => save({ give: { id, days } }, `${pick.name} given`)}>Give item</Go></div></section>;
}
const MONEY = [['coins', 'Coins'], ['stock', 'Seller stock']];
function Balance({ u, save }) {
  const [cur, setCur] = useState('coins'), [amt, setAmt] = useState(''), [why, setWhy] = useState(''), n = Number(amt), ok = Number.isInteger(n) && n > 0;
  const go = (sign) => async () => { await save({ adjust: { currency: cur, amount: sign * n }, reason: why }, 'Balance changed'); setAmt(''); setWhy(''); };
  return <section className="p-card"><h2>Balances</h2><div className="p-money">{['coins', ...(u.role === 'seller' ? ['stock'] : [])].map((k) => <span key={k}><Amount kind={k} n={u[k]} size={18} /><small>{k === 'stock' ? 'seller stock' : k}</small></span>)}</div>
    <div className="p-form"><label>Balance<select value={cur} onChange={(e) => setCur(e.target.value)}>{MONEY.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label><label>Amount<input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="500" /></label><label className="wide">Reason<input value={why} maxLength="200" onChange={(e) => setWhy(e.target.value)} placeholder="Only admins see this" /></label></div>
    <div className="grid2"><Go disabled={!ok} onClick={go(1)}>Add</Go><Go className="btn ghost" disabled={!ok} onClick={go(-1)}>Take away</Go></div></section>;
}
function Account({ u, save }) {
  const [msg, setMsg] = useState(''), ask = (q, b, done) => async () => { if (confirm(q)) await save(b, done); };
  return <section className="p-card"><h2>Account</h2>
    <div className="p-form"><label className="wide">Message to {u.name}<input value={msg} maxLength="300" onChange={(e) => setMsg(e.target.value)} placeholder="Arrives in their Notifications" /></label><Go disabled={!msg.trim()} onClick={async () => { await save({ message: msg }, 'Message sent'); setMsg(''); }}>Send</Go></div>
    <div className="grid2"><Go className="btn ghost" onClick={ask(`Remove ${u.name}’s profile and room photos?`, { removePhotos: true }, 'Photos removed')}>Remove photos</Go><Go className="btn ghost" onClick={ask(`Clear ${u.name}’s name, username, bio and link?`, { clearText: true }, 'Profile text cleared')}>Clear profile text</Go>
      {u.role !== 'admin' && <><Go className="btn ghost" onClick={() => save({ role: u.role === 'seller' ? 'user' : 'seller' })}>{u.role === 'seller' ? 'Stop being seller' : 'Make seller'}</Go><Go className={`btn ${u.banned ? 'ghost' : 'danger'}`} onClick={ask(u.banned ? `Let ${u.name} back in?` : `Suspend ${u.name}? They are logged out right away.`, { banned: !u.banned })}>{u.banned ? 'Lift suspension' : 'Suspend'}</Go></>}</div></section>;
}

function Inventory() {
  const { me, refreshConfig, say } = useApp(), load = useLoad('/admin/inventory'), [kind, setKind] = useState('all'), [edit, setEdit] = useState(null), [adding, setAdding] = useState(false);
  const remove = (x) => async () => { if (!confirm(`Delete ${x.name}?`)) return; load.setData(await api('DELETE', `/admin/inventory/${x.id}`)); await refreshConfig(); setEdit(null); say('Deleted'); };
  const save = async () => { const prices = Object.fromEntries(edit.start.map((p) => [p.days, Number(edit.prices[p.days])]).filter(([d, n]) => n !== edit.start.find((p) => p.days === Number(d)).price)); load.setData(await post(`/admin/inventory/${edit.id}`, { off: edit.off, prices })); await refreshConfig(); setEdit(null); say('Store updated'); };
  return <><div className="p-title"><h1>Inventory</h1>{!adding && <button className="btn small" onClick={() => setAdding(true)}><Plus size={18} />Add new</button>}</div>
    {adding && <AddItem onDone={async (all, x) => { load.setData(all); await refreshConfig(); setAdding(false); setKind(x.kind); say(`${x.name} is on sale`); }} onCancel={() => setAdding(false)} />}<p className="muted">Everything people can own, how many have it, and what it costs. Price changes start right away; nobody pays a price they didn’t see.</p>
    <div className="p-chips">{[['all', 'All'], ['gift', 'Gifts'], ['vip', 'VIP and badge'], ...Object.entries(KINDS)].map(([id, l]) => <button key={id} aria-pressed={id === kind} onClick={() => setKind(id)}>{l}</button>)}</div>
    <Loaded load={load}>{(all) => <div className="p-goods">{all.filter((x) => kind === 'all' || x.kind === kind || (kind === 'vip' && x.kind === 'verified')).map((x) => { const on = edit?.id === x.id; return <section key={x.id} className={`p-card ${x.off ? 'off' : ''}`}>
      <div className="p-row">{x.kind === 'gift' && <GiftIcon gift={x.id} size={52} />}{KINDS[x.kind] && <span className={`p-pic k-${x.kind}`}><Preview item={x} me={{ ...me, frame: null }} Avatar={Avatar} size={42} /></span>}<span className="grow"><b>{x.name}</b><small>{x.kind === 'gift' ? `Gift, sent ${fmt(x.sent)} times` : `${fmt(x.owners)} ${x.owners === 1 ? 'person has' : 'people have'} it`}{x.added && ', added by you'}{x.vip ? `, comes with VIP ${x.vip}` : ''}{x.pass ? ', from the pass' : ''}</small></span>
        {x.sold && !on && <button className="btn small ghost" onClick={() => setEdit({ id: x.id, off: !!x.off, start: x.start, prices: Object.fromEntries(x.plans.map((p) => [p.days, String(p.price)])) })}>Edit</button>}</div>
      {on ? <><div className="p-form">{edit.start.map((p) => <label key={p.days}>{x.kind === 'gift' ? 'Price' : lasts(p.days)}<input inputMode="numeric" value={edit.prices[p.days]} onChange={(e) => setEdit({ ...edit, prices: { ...edit.prices, [p.days]: e.target.value.replace(/\D/g, '').slice(0, 6) } })} /></label>)}</div>
        <label className="check"><input type="checkbox" checked={!edit.off} onChange={(e) => setEdit({ ...edit, off: !e.target.checked })} />On sale</label>
        <div className="grid2"><Go disabled={edit.start.some((p) => !Number(edit.prices[p.days]))} onClick={save}>Save</Go><button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>{x.added && <Go className="btn quiet" onClick={remove(x)}>Delete</Go>}</>
        : <p className="p-prices">{x.off ? <i className="bad">Not on sale</i> : x.plans ? x.plans.map((p) => <span key={p.days}>{x.kind !== 'gift' && lasts(p.days)} <Amount kind="coins" n={p.price} size={14} /></span>) : <span>Not sold on its own</span>}</p>}
    </section>; })}</div>}</Loaded></>;
}
const NEW_KINDS = [['gift', 'Gift'], ['frame', 'Frame'], ['entry', 'Entry'], ['bubble', 'Chat bubble'], ['theme', 'Room theme'], ['wall', 'Wallpaper'], ['seat', 'Seat']];
const ABOUT = { gift: 'People send it in rooms.', frame: 'A ring around someone’s picture.', entry: 'A banner when someone walks into a room.', bubble: 'The bubble around what someone says in rooms.', theme: 'A background for someone’s own rooms.', wall: 'A picture behind someone’s own rooms. A tall picture fits best.', seat: 'The seats in someone’s own rooms: your emoji on a glowing ring.' };
const LENGTHS = [['7', '7 days'], ['30', '30 days'], ['0', 'For good']];
/** Adds a gift or a store item. The picture on the right is exactly what people will see. */
function AddItem({ onDone, onCancel }) {
  const { me, attempt } = useApp(), [f, setF] = useState({ kind: 'gift', name: '', line: '', icon: '', a: '#7a3ff2', b: '#ff8fc4', price: '', prices: {}, picture: null }), [busy, setBusy] = useState(false);
  const put = (k) => (e) => setF({ ...f, [k]: e.target.value }), num = (v) => v.replace(/\D/g, '').slice(0, 6), gift = f.kind === 'gift';
  const prices = Object.fromEntries(Object.entries(f.prices).filter(([, v]) => Number(v)).map(([d, v]) => [d, Number(v)]));
  const look = { id: `${f.kind}-new`, kind: f.kind, name: f.name || 'New item', line: f.line || 'walks in', picture: f.picture, look: { a: f.a, b: f.b, icon: f.icon } };
  const ready = f.name.trim().length > 1 && (gift ? Number(f.price) && (f.icon || f.picture) : Object.keys(prices).length && (f.kind !== 'entry' || f.line.trim()) && (f.kind !== 'wall' || f.picture) && (f.kind !== 'seat' || f.icon));
  const pick = async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; setBusy(true); await attempt(async () => { const m = await uploadMedia(file); setF((x) => ({ ...x, picture: m.id })); }); setBusy(false); };
  return <section className="p-card p-add"><h2>Add to the inventory</h2>
    <div className="p-chips">{NEW_KINDS.map(([id, l]) => <button key={id} aria-pressed={id === f.kind} onClick={() => setF({ ...f, kind: id })}>{l}</button>)}</div>
    <p className="muted">{ABOUT[f.kind]}</p>
    <div className={`p-show k-${f.kind}`}>{gift ? <span className="gift-pic snap" style={{ '--g': '96px' }}>{f.picture ? <img src={mediaUrl(f.picture)} alt="" /> : f.icon || '🎁'}</span> : <><StoreLooks items={[look]} /><Preview key={f.kind} item={look} me={{ ...me, frame: null }} Avatar={Avatar} size={96} /></>}</div>
    <div className="p-form"><label className="wide">Name<input value={f.name} maxLength="24" onChange={put('name')} placeholder={gift ? 'Peacock' : 'Royal lotus'} /></label>
      {f.kind === 'entry' && <label className="wide">What people see<input value={f.line} maxLength="40" onChange={put('line')} placeholder="arrives on an elephant" /></label>}
      {!['theme', 'bubble', 'wall'].includes(f.kind) && <label>Emoji{gift || f.kind === 'seat' ? '' : ' (optional)'}<input value={f.icon} maxLength="8" onChange={(e) => setF({ ...f, icon: e.target.value.replace(/[\x20-\x7e]/g, '') })} placeholder="🦚" /></label>}
      {gift ? <><label>Price in coins<input inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: num(e.target.value) })} placeholder="150" /></label>
        <label className="btn ghost photo-btn wide" aria-busy={busy}><ImagePlus size={19} /><span>{busy ? 'Uploading…' : f.picture ? 'Change picture' : 'Add a picture (optional)'}</span><input type="file" accept="image/*" disabled={busy} onChange={pick} /></label></>
        : f.kind === 'wall' ? <label className="btn ghost photo-btn wide" aria-busy={busy}><ImagePlus size={19} /><span>{busy ? 'Uploading…' : f.picture ? 'Change picture' : 'Pick a picture'}</span><input type="file" accept="image/*" disabled={busy} onChange={pick} /></label>
        : <><label>Colour 1<input type="color" value={f.a} onChange={put('a')} /></label><label>Colour 2<input type="color" value={f.b} onChange={put('b')} /></label></>}</div>
    {!gift && <><p className="muted">Price in coins. Leave a length empty if you don’t want to sell it.</p><div className="p-form three">{LENGTHS.map(([d, l]) => <label key={d}>{l}<input inputMode="numeric" value={f.prices[d] || ''} onChange={(e) => setF({ ...f, prices: { ...f.prices, [d]: num(e.target.value) } })} placeholder={{ 7: '60', 30: '200', 0: '500' }[d]} /></label>)}</div></>}
    <div className="grid2"><Go disabled={!ready || busy} onClick={async () => { const b = { kind: f.kind, name: f.name, line: f.kind === 'entry' ? f.line : '', icon: ['theme', 'bubble', 'wall'].includes(f.kind) ? '' : f.icon, a: f.a, b: f.b, ...(gift ? { price: Number(f.price), ...(f.picture && { picture: f.picture }) } : { prices, ...(f.kind === 'wall' && { picture: f.picture }) }) }; await onDone(await post('/admin/inventory', b), b); }}>Add and start selling</Go><button className="btn ghost" onClick={onCancel}>Cancel</button></div>
  </section>;
}
function Rooms() {
  const { say } = useApp(), load = useLoad('/admin/rooms'), act = (r, b, q, done) => async () => { if (confirm(q)) { await post(`/admin/rooms/${r.id}`, b); say(done); await load.reload(); } };
  return <><h1>Rooms</h1><Loaded load={load} skeleton="rooms">{(l) => l.length ? l.map((r) => <section className="p-card" key={r.id}><div className="p-row"><span className="big">{r.photo ? <img className="p-photo" src={photoUrl(r.photo)} alt="" /> : r.emoji}</span><span className="grow"><b>{r.title}</b><small>Room {r.code}{r.locked && ', locked'}, {fmt(r.live)} here now</small></span></div>{r.rules && <blockquote>{r.rules}</blockquote>}<Who user={r.host} sub={`Host, ${r.host.eluId}`} />
    <div className="grid2"><Go className="btn ghost" onClick={act(r, { clean: true }, 'Clear this room’s name, rules and cover?', 'Room cleared')}>Clear name and cover</Go><Go className="btn danger" onClick={act(r, { close: true }, `Close ${r.title} for everyone?`, 'Room closed')}>Close room</Go></div></section>) : <Empty title="No open rooms" />}</Loaded></>;
}
function Posts() {
  const { say } = useApp(), load = useLoad('/admin/posts'), [older, setOlder] = useState([]);
  const reload = async () => { setOlder([]); await load.reload(); };
  return <><h1>Posts</h1><Loaded load={load}>{(d) => { const l = [...d, ...older]; return l.length ? <>{l.map((m) => <section className="p-card" key={m.id}><Who user={m.user} sub={`${m.user.eluId}, ${ago(m.at)}`}><Go className="btn small danger" onClick={async () => { if (confirm('Remove this post?')) { await api('DELETE', `/admin/posts/${m.id}`); say('Post removed'); await reload(); } }}>Remove</Go></Who>{m.text && <blockquote>{m.text}</blockquote>}<Pics list={m.media} /></section>)}
    {l.length % 30 === 0 && <Go className="btn ghost" onClick={async () => setOlder([...older, ...await api('GET', `/admin/posts?before=${l.at(-1).id}`)])}>Show more</Go>}</> : <Empty title="No posts yet" />; }}</Loaded></>;
}
function Families() {
  const { say } = useApp(), load = useLoad('/admin/families');
  return <><h1>Families</h1><Loaded load={load}>{(l) => l.length ? l.map((f) => <section className="p-card" key={f.id}><div className="p-row"><span className="big">{f.emoji}</span><span className="grow"><b>{f.name}</b><small>{fmt(f.members)} {f.members === 1 ? 'member' : 'members'}</small></span><Go className="btn small danger" onClick={async () => { if (confirm(`Close the family ${f.name}? Everyone in it leaves.`)) { await api('DELETE', `/admin/families/${f.id}`); say('Family closed'); await load.reload(); } }}>Close</Go></div>{f.notice && <blockquote>{f.notice}</blockquote>}<Who user={f.owner} sub={`Leader, ${f.owner.eluId}`} /></section>) : <Empty title="No families yet" />}</Loaded></>;
}
function Events() {
  const { say } = useApp(), load = useLoad('/admin/events');
  return <><h1>Events</h1><Loaded load={load}>{(l) => l.length ? l.map((e) => <section className="p-card" key={e.id}><div className="p-row">{e.poster && <img className="p-photo" src={mediaUrl(e.poster)} alt="" />}<span className="grow"><b>{e.title}</b><small>{new Date(e.startsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{e.room && `, in ${e.room}`}</small></span><Go className="btn small danger" onClick={async () => { if (confirm(`Remove the event ${e.title}?`)) { await api('DELETE', `/admin/events/${e.id}`); say('Event removed'); await load.reload(); } }}>Remove</Go></div>{e.about && <blockquote>{e.about}</blockquote>}<Who user={e.user} sub={`Planned by, ${e.user.eluId}`} /></section>) : <Empty title="No events yet" />}</Loaded></>;
}
const SELLERS = { razorpay: 'Razorpay', play: 'Google Play', test: 'Test, no money' };
function Sales() {
  const load = useLoad('/admin/orders'), [older, setOlder] = useState([]);
  return <><h1>Sales</h1><p className="muted">Every coin pack people paid for, newest first. Refund them in the Razorpay dashboard (search the order number) or in the Play Console.</p><Loaded load={load}>{(d) => { const l = [...d, ...older.filter((o) => o.n < d.at(-1)?.n)]; return l.length ? <section className="p-card">{l.map((o) => <Who key={o.id} user={o.user} sub={`${SELLERS[o.provider] || o.provider}, ${ago(o.at)}${o.provider === 'razorpay' && o.ref ? `, ${o.ref}` : ''}`}><span className="p-marks">{o.status !== 'paid' && <i className="bad">{o.status}</i>}</span><span className="p-sum"><b>{money(o.price)}</b><Amount kind="coins" n={o.coins} size={14} /></span></Who>)}
    {l.length % 30 === 0 && <Go className="btn ghost" onClick={async () => { const more = await api('GET', `/admin/orders?before=${l.at(-1).n}`); setOlder([...older, ...more]); }}>Show more</Go>}</section> : <Empty title="No sales yet" />; }}</Loaded></>;
}
function Reports() {
  const load = useLoad('/admin/reports'), close = (id, b, q) => async () => { if (!q || confirm(q)) { await post(`/admin/reports/${id}`, b); await load.reload(); } };
  return <><h1>Reports</h1><Loaded load={load}>{(l) => l.length ? l.map((r) => <section className="p-card" key={r.id}><b>{r.reason}</b><small> {r.type} reported by {r.reporter.name} {r.reporter.eluId}, {ago(r.at)}</small>{r.owner && <Who user={r.owner} />}{r.photo && <img className="report-photo" src={photoUrl(r.photo)} alt="Room cover" />}<Pics list={r.media} />{r.content && <blockquote>{r.content}</blockquote>}{r.details && <p>{r.details}</p>}
    <div className="grid2"><Go className="btn ghost" onClick={close(r.id, {})}>Close report</Go>{r.type === 'room' && <Go className="btn ghost" onClick={close(r.id, { clean: true })}>Clear name, rules and cover</Go>}{r.type !== 'user' && <Go className="btn danger" onClick={close(r.id, { remove: true }, `Remove this ${r.type}?`)}>Remove {r.type}</Go>}</div></section>) : <Empty title="No open reports" />}</Loaded></>;
}
function Agencies() {
  const { say } = useApp(), load = useLoad('/admin/agencies'), set = (a, status, q) => async () => { if (!q || confirm(q)) { load.setData(await post(`/admin/agencies/${a.id}`, { status })); say(status === 'open' ? `${a.name} is open` : `${a.name} is closed`); } };
  return <><h1>Agencies</h1><p className="muted">An agency brings hosts to ELU. ELU pays it a share on top of what its hosts earn from gifts. Check who is behind it before you open one.</p>
    <Loaded load={load}>{(l) => l.length ? l.map((a) => <section className="p-card" key={a.id}><div className="p-row"><span className="grow"><b>{a.name}</b><small>{a.status === 'waiting' ? 'Waiting for you' : a.status === 'open' ? 'Open' : 'Closed'}, {fmt(a.hosts)} {a.hosts === 1 ? 'host' : 'hosts'}, earned {fmt(a.paid)} coins, asked {ago(a.at)}</small></span></div><Who user={a.owner} sub={`Owner, ${a.owner.eluId}`} />{a.bd && <Who user={a.bd} sub={`BD who brought it, ${a.bd.eluId}`} />}
      {a.status === 'open' ? <Go className="btn danger" onClick={set(a, 'closed', `Close ${a.name}? It stops earning.`)}>Close agency</Go> : <div className="grid2"><Go onClick={set(a, 'open')}>{a.status === 'closed' ? 'Open again' : 'Open agency'}</Go>{a.status === 'waiting' && <Go className="btn ghost" onClick={set(a, 'closed', `Say no to ${a.name}?`)}>Say no</Go>}</div>}</section>) : <Empty title="No agencies yet" />}</Loaded></>;
}
