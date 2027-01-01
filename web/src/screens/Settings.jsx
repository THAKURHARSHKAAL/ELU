// Settings and the pages they open: blocked people, account, network check, about, feedback, invitations and wallet history.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Crown, Brush, ChevronRight, Clock, Copy, Database, Eye, FileText, Info, ImagePlus, LifeBuoy, LogOut, Moon, Repeat2, Scale, Share2, ShieldCheck, ShieldX, Smartphone, Sun, Trash2, Wifi, X } from 'lucide-react';
import { TEST_BUILD, api, choose, get, post, session } from '../api.js';
import { accounts, dropAccount } from '../accounts.js';
import { signOut } from '../login.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Page, Sheet, Skeleton, Tabs, UserRow, ago, day, fmt, typedId, useLoad } from '../ui.jsx';
import { Legal } from '../legal.jsx';
import { forget, keepStar } from '../recent.js';
import { getHours, getTheme, setHours, setTheme } from '../theme.js';
import { play, setSound, soundOn } from '../sfx.js';
import { LangPick, musicOn, setMusicOn } from '../Extras.jsx';
import { mediaUrl, uploadMedia } from '../media.js';
import { KIND } from './Wallet.jsx';
import { Toggle } from './Mine.jsx';

export const VERSION = '1.6';
const SWITCH = 'elu-room-switch';
export const roomSwitch = () => localStorage.getItem(SWITCH) === '1';
function Licences({ onClose }) {
  const [text, setText] = useState(''), [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); fetch('/licenses.txt').then((r) => (r.ok ? r.text() : Promise.reject())).then(setText).catch(() => setFailed(true)); };
  useEffect(load, []);
  return <Sheet title="Open-source licences" onClose={onClose}>{failed ? <Empty title="Couldn’t load this"><button className="btn" onClick={load}>Try again</button></Empty> : text ? <pre className="licences">{text}</pre> : <Skeleton />}</Sheet>;
}
const size = (b) => (b < 1e5 ? `${Math.max(0, b / 1e3).toFixed(1)} KB` : `${(b / 1e6).toFixed(1)} MB`);
/** Pictures and lists the phone keeps to be quicker. Never your login or your settings. */
async function cacheSize() { let n = 0; for (const k of Object.keys(localStorage)) if (/^elu-(searches|star)/.test(k)) n += 2 * localStorage[k].length; if (window.caches) for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) n += (await (await c.match(r)).blob()).size; } return n; }

function Network({ onClose }) {
  const { online, config } = useApp(), [res, setRes] = useState(null);
  const test = async () => { setRes(null); const t = []; for (let i = 0; i < 3; i++) { const a = performance.now(); try { await get('/config'); t.push(performance.now() - a); } catch { t.push(null); } } setRes(t); };
  useEffect(() => { test(); }, []);
  const good = res?.filter((x) => x !== null) || [], ms = good.length ? Math.round(Math.min(...good)) : null, Line = ({ ok, label, text }) => <div className="row"><i className={`lamp ${ok ? 'ok' : 'bad'}`} /><b>{label}</b><span className="meta">{text}</span></div>;
  return <Sheet title="Network check" onClose={onClose}>{!res ? <p className="center">Checking…</p> : <div className="list net"><Line ok={navigator.onLine} label="Internet" text={navigator.onLine ? 'Connected' : 'Off'} /><Line ok={good.length === 3 && ms < 600} label="ELU server" text={ms === null ? 'No answer' : `${ms} ms`} /><Line ok={online} label="Chat and rooms" text={online ? 'Connected' : 'Not connected'} /><Line ok={!!config.voice} label="Voice" text={config.voice === 'demo' ? 'Demo only' : config.voice ? 'Ready' : 'Not set up'} /></div>}
    {res && <p className="muted">{!good.length ? 'ELU can’t be reached. Check your Wi-Fi or mobile data.' : ms < 250 ? 'Your connection is good.' : 'Your connection is slow. Voice may break up. Try another network.'}</p>}<button className="btn ghost" onClick={test} disabled={!res}>Check again</button></Sheet>;
}
function Account({ onClose }) {
  const load = useLoad('/mine/account');
  return <Sheet title="Account security" onClose={onClose}><Loaded load={load}>{(a) => <><dl className="bill"><div><dt>ELU ID</dt><dd>{a.id}</dd></div><div><dt>Login</dt><dd>{a.login}</dd></div><div><dt>Member since</dt><dd>{day(a.since)}</dd></div></dl>
    <p>ELU never sees your Google or Facebook password. Nobody from ELU asks for your codes. Keep the phone number or email you log in with up to date.</p></>}</Loaded></Sheet>;
}
function Blocked({ onClose }) {
  const load = useLoad('/mine/blocked'), { refreshMe } = useApp();
  return <Sheet title="Blocked people" onClose={onClose}><Loaded load={load}>{(l) => l.length ? <div className="list">{l.map((u) => <UserRow key={u.id} user={{ ...u, family: null }} sub={`ID ${u.eluId}`}><Go className="btn small ghost" onClick={async () => { await post(`/users/${u.id}/block`); await load.reload(); await refreshMe(); }}>Unblock</Go></UserRow>)}</div> : <Empty title="You haven’t blocked anyone"><p>Blocked people can’t message you or see your moments.</p></Empty>}</Loaded></Sheet>;
}
function Switch({ onClose, add }) {
  const { me, setMe, refreshMe } = useApp(), nav = useNavigate(), [list, setList] = useState(accounts);
  const open = async (a) => { const old = session.get(); session.set(a.token); try { const r = await fetchMe(); nav('/'); setMe(r); } catch (e) { session.set(old); await refreshMe().catch(() => {}); if (e.status === 401) { dropAccount(a.id); setList(accounts()); throw new Error('This login is too old. Add the account again'); } throw e; } };
  return <Sheet title="Switch account" onClose={onClose}><div className="list">{list.map((a) => <div className="row" key={a.id}><span className="row-main"><Avatar user={a} size={44} /><span><b translate="no">{a.name}</b><small>ID {a.eluId}</small></span></span>{a.id === me.id ? <span className="tag paid">Open now</span> : <><Go className="btn small" onClick={() => open(a)}>Switch</Go><button className="icon" aria-label="Remove from this phone" onClick={() => { dropAccount(a.id); setList(accounts()); }}><X size={18} /></button></>}</div>)}</div>
    <button className="btn ghost" onClick={add}>Add another account</button><p className="muted">Accounts stay on this phone until you log out. Don’t use this on a phone you share.</p></Sheet>;
}
// A plain request, so an old login doesn't throw people out of the app.
const fetchMe = () => api('GET', '/me', undefined, true);

export function Settings() {
  const { me, setMe, say, leaveRoom, room } = useApp(), [look, setLook] = useState(getTheme()), [hours, setH] = useState(getHours()), [sound, setS] = useState(soundOn()), [music, setM] = useState(musicOn()), [next, setNext] = useState(roomSwitch()), [sheet, setSheet] = useState(''), [cache, setCache] = useState(null);
  useEffect(() => { cacheSize().then(setCache).catch(() => setCache(0)); }, []);
  const leave = () => { if (room) leaveRoom(); }, out = async () => { leave(); forget(me.id); dropAccount(me.id); await signOut(); session.set(null); setMe(null); };
  const set = (k) => async (v) => setMe(await post('/mine/settings', { [k]: v })), close = () => setSheet('');
  const Row = ({ icon: I, label, extra, onClick, to }) => { const inner = <><I size={20} /><b>{label}</b>{extra}<ChevronRight size={18} /></>; return to ? <Link className="row" to={to}>{inner}</Link> : <Go className="row" onClick={onClick}>{inner}</Go>; };
  return (
    <Page title="Settings" back><div className="settings">
      <h2>Privacy</h2><div className="card-list">
        <Toggle label="No messages from strangers" hint="Only people you follow, or wrote to, can message you" on={me.noStrangers} onChange={set('noStrangers')} />
        <Toggle label="Incognito" hint="People don’t see that you looked at their profile" on={me.incognito} onChange={set('incognito')} />
        {me.mySvip > 0 && <Toggle label="Hide my SVIP badge" on={me.hideSvip} onChange={set('hideSvip')} />}
        <Row icon={ShieldX} label="Blocked people" extra={me.blocked?.length > 0 && <small>{me.blocked.length}</small>} onClick={() => setSheet('blocked')} /></div>
      <h2>Account</h2><div className="card-list"><Row icon={ShieldCheck} label="Account security" onClick={() => setSheet('account')} /><Row icon={Repeat2} label="Switch account" onClick={() => setSheet('switch')} /></div>
      <h2>Rooms and sound</h2><div className="card-list">
        <Toggle label="Next room button" hint="A button in rooms that takes you to another one" on={next} onChange={(v) => { localStorage.setItem(SWITCH, v ? '1' : '0'); setNext(v); }} />
        <Toggle label="Music in the app" on={music} onChange={(v) => { setMusicOn(v); setM(v); }} /><Toggle label="Sounds and vibration" on={sound} onChange={(v) => { setSound(v); setS(v); play('pop', 3); }} /></div>
      <h2>Look and language</h2><div className="stack"><fieldset><legend>Appearance</legend><div className="looks">{[['royal', 'Royal', Crown], ['time', 'By time of day', Clock], ['light', 'Light', Sun], ['dark', 'Dark', Moon], ['auto', 'Same as phone', Smartphone]].map(([id, l, Icon]) => <button key={id} aria-pressed={look === id} onClick={() => { setTheme(id); setLook(id); }}><Icon size={22} />{l}</button>)}</div>
        {look === 'time' && <><div className="grid2 hours">{['Day starts', 'Night starts'].map((l, i) => <label key={l}>{l}<input type="time" value={hours[i]} onChange={(e) => { if (!e.target.value) return; const h = hours.with(i, e.target.value); setH(h); setHours(h); }} /></label>)}</div><small>Light by day, dark by night. ELU changes by itself.</small></>}</fieldset><LangPick /></div>
      <h2>This phone</h2><div className="card-list">
        <Row icon={Brush} label="Clear chat history" onClick={async () => { if (confirm('Clear all your private chats? Only your side is cleared.')) { setMe(await post('/mine/clear-chats')); say('Your chats are cleared'); } }} />
        <Row icon={Database} label="Clear cache" extra={cache !== null && <small>{size(cache)}</small>} onClick={async () => { forget(me.id); keepStar(null); if (window.caches) for (const k of await caches.keys()) await caches.delete(k); setCache(await cacheSize()); say('Cache cleared'); }} />
        <Row icon={Wifi} label="Network check" onClick={() => setSheet('net')} /></div>
      <h2>About ELU</h2><div className="card-list"><Row icon={Info} label="About" extra={<small>{`Version ${VERSION}`}</small>} onClick={() => setSheet('about')} /><Row icon={LifeBuoy} label="Help and feedback" to="/feedback" /><Row icon={Eye} label="Privacy Policy" onClick={() => setSheet('privacy')} /><Row icon={Scale} label="Terms of Service" onClick={() => setSheet('terms')} /><Row icon={FileText} label="Open-source licences" onClick={() => setSheet('notes')} /></div>
      <div className="stack"><Go className="btn ghost" onClick={out}><LogOut size={18} />Log out</Go>{TEST_BUILD && <button className="btn ghost" onClick={() => choose(null)}>Change demo or server</button>}
        <Go className="btn danger" onClick={async () => { if (confirm('Delete your account for good? Your profile, chats, moments, diamonds and beans will be lost.')) { await api('DELETE', '/me'); await out(); } }}><Trash2 size={18} />Delete account</Go></div>
      {sheet === 'blocked' && <Blocked onClose={close} />}{sheet === 'account' && <Account onClose={close} />}{sheet === 'net' && <Network onClose={close} />}{sheet === 'notes' && <Licences onClose={close} />}
      {sheet === 'switch' && <Switch onClose={close} add={() => { leave(); session.set(null); setMe(null); }} />}{['privacy', 'terms'].includes(sheet) && <Legal page={sheet} onClose={close} />}
      {sheet === 'about' && <Sheet title="About ELU" onClose={close}><div className="about-elu"><img src="/icon-192.png" alt="" width="84" /><b>ELU</b><small>{`Version ${VERSION}`}</small></div><p>Voice rooms, games and friends. For people who are 18 or older.</p><p>Be kind, keep it legal, and don’t share personal details in rooms. Report anyone who breaks this.</p></Sheet>}
    </div></Page>
  );
}

// ---- Help and feedback ----
export function Feedback() {
  const { say } = useApp(), load = useLoad('/mine/feedback'), [f, setF] = useState({ reason: '', text: '', media: null }), [busy, setBusy] = useState(false), { attempt } = useApp();
  const pick = async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; setBusy(true); await attempt(async () => { const m = await uploadMedia(file); setF((o) => ({ ...o, media: m })); }); setBusy(false); };
  return <Page title="Help and feedback" back><Loaded load={load}>{(d) => <><div className="stack">
    <fieldset><legend>What is it about?</legend><div className="chips wrap-chips">{d.reasons.map((r) => <button key={r} aria-pressed={f.reason === r} onClick={() => setF({ ...f, reason: r })}>{r}</button>)}</div></fieldset>
    <label>Tell us what happened<textarea rows="5" maxLength="500" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /><small>{f.text.length}/500</small></label>
    <div className="fb-media">{f.media ? <span>{f.media.kind === 'video' ? <video src={`${mediaUrl(f.media.id)}#t=0.1`} muted playsInline /> : <img src={mediaUrl(f.media.id)} alt="" />}<button className="icon" aria-label="Remove" onClick={() => setF({ ...f, media: null })}><X size={16} /></button></span> : <label className="btn ghost photo-btn" aria-busy={busy}><ImagePlus size={19} />{busy ? 'Uploading…' : 'Add a picture or video'}<input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" disabled={busy} onChange={pick} /></label>}</div>
    <Go disabled={!f.reason || f.text.trim().length < 5 || busy} onClick={async () => { await post('/mine/feedback', { reason: f.reason, text: f.text, ...(f.media && { media: f.media.id }) }); setF({ reason: '', text: '', media: null }); await load.reload(); say('Thank you. The ELU team will read it'); }}>Send</Go></div>
    {d.sent.length > 0 && <><h2>What you sent</h2><div className="list">{d.sent.map((x) => <div className="fb" key={x.id}><span className={`tag ${x.status === 'open' ? '' : 'paid'}`}>{x.status === 'open' ? 'Sent' : 'Answered'}</span><small>{x.reason} · {ago(x.at)}</small><p translate="no" dir="auto">{x.text}</p>{x.reply && <blockquote><b>ELU team</b> <bdi>{x.reply}</bdi></blockquote>}</div>)}</div></>}</>}</Loaded></Page>;
}

// ---- Invite friends ----
export function Invite() {
  const { me, setMe, config, say } = useApp(), load = useLoad('/mine/invites'), [code, setCode] = useState(''), e = config.economy, n = e.newcomer, coins = e.inviteCoins;
  const share = async () => { const text = `Join me on ELU. Use my invitation code ${me.eluId} and we both get free coins.`; if (navigator.share) await navigator.share({ text }).catch(() => {}); else { await navigator.clipboard.writeText(text); say('Invitation copied'); } };
  return <Page title="Invite rewards" back>
    <section className="inv-hero"><div className="inv-crew"><img src="/c/bunny-full.webp" alt="" /><img src="/c/panda-full.webp" alt="" /><img src="/c/tiger-full.webp" alt="" /></div><b>Bring your friends to ELU</b><p>{`You both get ${coins} coins. Your friend also gets VIP 1 and a frame for ${n.days} days.`}</p>
      <button className="code" onClick={() => navigator.clipboard.writeText(me.eluId).then(() => say('Code copied'), () => {})}><small>Your code</small><b translate="no">{me.eluId.replace('#', '')}</b><Copy size={18} /></button><button className="btn" onClick={share}><Share2 size={18} />Invite friends</button></section>
    {me.canClaimInvite && <section className="inv-enter"><h2>Did a friend invite you?</h2><div className="split"><input inputMode="numeric" value={code} onChange={(x) => setCode(typedId(x.target.value))} placeholder="12345678" aria-label="Their code" /><Go disabled={code.length < 4} onClick={async () => { setMe(await post('/mine/invited', { code })); await load.reload(); play('win'); say('Your gifts are in your bag'); }}>Get my gift</Go></div><small>This works in your first 7 days.</small></section>}
    <Loaded load={load}>{(d) => <><dl className="facts"><div><dt>Friends</dt><dd>{fmt(d.total)}</dd></div><div><dt>Coins you got</dt><dd><Amount kind="coins" n={d.coins} /></dd></div></dl>
      {d.by && <><h2>You came with</h2><UserRow user={{ ...d.by, family: null }} /></>}
      <h2>Friends you brought</h2>{d.list.length ? <div className="list">{d.list.map((x) => <UserRow key={x.user.id} user={{ ...x.user, family: null }} sub={ago(x.at)} />)}</div> : <Empty title="No one yet"><p>Send your code to a friend to start.</p></Empty>}
      <p className="muted">Coins count for your first 50 friends. They are only for games and can’t be sold.</p></>}</Loaded></Page>;
}

// ---- Wallet history ----
export function Details() {
  const [cur, setCur] = useState('diamonds'), [type, setType] = useState('all'), load = useLoad(`/mine/ledger?cur=${cur}&type=${type}`);
  const more = async () => { const d = load.data, r = await get(`/mine/ledger?cur=${cur}&type=${type}&before=${d.rows.at(-1).id}`); load.setData({ rows: [...d.rows, ...r.rows], more: r.more }); };
  return <Page title="Wallet details" back><Tabs value={cur} onChange={setCur} items={[['diamonds', 'Diamonds'], ['beans', 'Beans'], ['coins', 'Coins']]} />
    <div className="chips">{[['all', 'All'], ['recharge', 'Money'], ['gift', 'Gifts'], ['game', 'Games'], ['other', 'Others']].map(([id, l]) => <button key={id} aria-pressed={type === id} onClick={() => setType(id)}>{l}</button>)}</div>
    <Loaded load={load}>{(d) => d.rows.length ? <><div className="list">{d.rows.map((x) => <div className="row" key={x.id}><span className="row-main"><span><b>{KIND[x.kind] || x.kind}</b><small>{x.note}, {ago(x.at)}</small></span></span><Amount kind={x.currency} n={`${x.delta > 0 ? '+' : '−'}${fmt(Math.abs(x.delta))}`} /></div>)}</div>{d.more && <Go className="btn ghost wide" onClick={more}>Show more</Go>}</> : <Empty title="Nothing here yet"><p>What comes in and goes out shows up here.</p></Empty>}</Loaded></Page>;
}
