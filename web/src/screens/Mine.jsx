// The pages behind the Me tab: level, SVIP, badges, bag, tasks and visitors.
import { Countdown } from '../party.jsx';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Crown, Gem, Lock, Megaphone, Package, Palette, Sparkles, Star } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Medals, Name, Page, Plate, Sheet, Tabs, UserRow, ago, day, fmt, useLoad } from '../ui.jsx';
import { Medal, Preview } from '../looks.jsx';
import { GiftIcon } from '../gifts.jsx';
import { BuySheet, mine } from './Store.jsx';
import { play } from '../sfx.js';

const Meter = ({ n, label }) => <div className="meter" role="progressbar" aria-valuenow={Math.round(n * 100)} aria-valuemax={100} aria-label={label}><i style={{ width: `${Math.min(100, Math.max(0, n * 100))}%` }} /></div>;
/** Things you get, as cards. Locked ones show what they need. */
function Gets({ items, need }) {
  const { me } = useApp(), [pick, setPick] = useState(null);
  return <><div className="gets">{items.map((x) => { const have = mine(me, x); return <button key={x.id} className={`get k-${x.kind} ${have ? '' : 'locked'}`} onClick={() => setPick(x)}><Preview item={x} me={me} Avatar={Avatar} size={58} />{x.kind !== 'plate' && <b>{x.name}</b>}<small>{have ? (me[x.kind] === x.id ? <><Check size={13} />Wearing</> : 'Yours') : <><Lock size={12} />{need(x)}</>}</small></button>; })}</div>
    {pick && <BuySheet item={pick} onClose={() => setPick(null)} />}</>;
}

// ---- Level ----
const WAYS = { wealth: ['Wealth', 'Grows with every gift you send to others.'], charm: ['Charm', 'Grows with every gift you get from others.'] };
export function Level() {
  const { me, config } = useApp(), load = useLoad('/mine/level'), [q, setQ] = useSearchParams(), way = q.get('tab') === 'charm' ? 'charm' : 'wealth';
  const items = config.economy.store.filter((x) => x[way]).sort((a, b) => a[way] - b[way]), need = (x) => `Level ${x[way]}`;
  return <Page title="Level" back>
    <Tabs value={way} onChange={(t) => setQ({ tab: t }, { replace: true })} items={[['wealth', 'Wealth'], ['charm', 'Charm']]} />
    <Loaded load={load} skeleton="profile">{(d) => { const x = d[way], have = items.filter((i) => x.level >= i[way]), bands = Array.from({ length: 10 }, (_, i) => [i * 10 + (i ? 0 : 1), i * 10 + 9]); return <>
      <section className={`lv-hero ${way}`}><Avatar user={me} size={78} /><span><b>{WAYS[way][0]} level {x.level}</b><small>{WAYS[way][1]}</small></span>
        <Meter n={x.next ? (x.points - x.from) / (x.next - x.from) : 1} label="To the next level" />
        <small>{x.next ? `${fmt(x.next - x.points)} more diamonds to level ${x.level + 1}` : 'You reached the highest level'}</small></section>
      <h2>Your rewards now</h2>{have.length ? <Gets items={have.slice(-4).reverse()} need={need} /> : <p className="muted">Your first reward comes at level {items[0][way]}.</p>}
      <h2>Rare rewards</h2><Gets items={items.filter((i) => [60, 70, 80].includes(i[way]))} need={need} />
      <h2>All rewards</h2><div className="bands">{bands.map(([a, b]) => { const list = items.filter((i) => i[way] >= a && i[way] <= b); return list.length > 0 && <section key={a}><h3 className={x.level >= a ? 'on' : ''}>{`Level ${a} to ${b}`}</h3><Gets items={list} need={need} /></section>; })}</div>
      <p className="muted">Levels never go down. Gifts to yourself and free gifts don’t count.</p>
    </>; }}</Loaded></Page>;
}

// ---- SVIP ----
const PRIV = [[1, Gem, 'SVIP badge', 'By your name, everywhere on ELU'], [1, Palette, 'Coloured name', 'Each level has its own colour'], [1, Megaphone, 'Level-up news', 'The room you’re in hears when you reach a new level'], [2, Sparkles, 'Glowing seat', 'Light under your seat in every room'], [3, Star, 'Coloured room name', 'Your own rooms stand out in the lists'], [3, Crown, 'Own profile page', 'A page background only your level has']];
export function Svip() {
  const { me, setMe, config } = useApp(), load = useLoad('/mine/svip'), [level, setLevel] = useState(Math.max(1, me.mySvip));
  const items = config.economy.store.filter((x) => x.svip === level);
  return <Page title="SVIP" back><Loaded load={load} skeleton="profile">{(d) => { const goal = d.steps[level - 1], left = goal - d.total; return <>
    <div className="tab-scroll"><Tabs value={level} onChange={setLevel} items={d.steps.map((_, i) => [i + 1, `SVIP ${i + 1}`])} /></div>
    <section className={`svip-hero s${level}`}><img key={level} src={`/art/svip${level}.webp`} alt="" /><b>{`SVIP ${level}`}</b>
      <Meter n={d.total / goal} label={`To SVIP ${level}`} /><p>{left > 0 ? `${fmt(left)} more diamonds to reach SVIP ${level}` : d.level === level ? 'This is your level now' : 'You passed this level'}</p>
      <small>You bought {fmt(d.total)} diamonds so far</small>{left > 0 && <Link className="btn" to="/wallet">Get diamonds</Link>}</section>
    <h2>Things to wear</h2><div className="svip-name"><Name user={{ ...me, svip: level, vip: 0, family: null }} /></div><Gets items={items} need={(x) => `SVIP ${x.svip}`} />
    <h2>What you can do</h2><ul className="perks">{PRIV.map(([from, I, b, small]) => <li key={b} className={from > level ? 'locked' : ''}><span className="perk-icon v3">{from > level ? <Lock size={20} /> : <I size={22} />}</span><span><b>{b}</b><small>{from > level ? `From SVIP ${from}` : small}</small></span></li>)}</ul>
    {d.level > 0 && <Toggle label="Hide my SVIP badge" hint="Nobody sees your level, in rooms or on your profile" on={me.hideSvip} onChange={async (hideSvip) => { setMe(await post('/mine/settings', { hideSvip })); await load.reload(); }} />}
    {d.top.length > 0 && <><h2>SVIP members</h2><div className="list">{d.top.map((u) => <UserRow key={u.id} user={{ ...u, vip: 0, family: null }} sub={`ID ${u.eluId}`} />)}</div></>}
    <p className="muted">SVIP comes from all the diamonds you ever bought. It doesn’t run out. Only a refund lowers it.</p>
  </>; }}</Loaded></Page>;
}
export function Toggle({ label, hint, on, onChange }) {
  const { attempt } = useApp(), [busy, setBusy] = useState(false);
  return <label className="switch"><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={busy} onChange={async (e) => { const v = e.target.checked; setBusy(true); await attempt(async () => onChange(v)); setBusy(false); }} /><i aria-hidden="true" /></label>;
}

// ---- Badges ----
export function Badges() {
  const { me, setMe, config, say } = useApp(), load = useLoad('/mine/badges'), [tab, setTab] = useState('me'), [open, setOpen] = useState(null), plates = config.economy.store.filter((x) => x.kind === 'plate');
  const need = (x) => (x.wealth ? `Wealth level ${x.wealth}` : x.charm ? `Charm level ${x.charm}` : x.vip ? `VIP ${x.vip}` : `SVIP ${x.svip}`);
  return <Page title="Badges" back>
    <section className="badge-hero"><Avatar user={me} size={84} /><Name user={{ ...me, family: null }} />{me.plate && <Plate id={me.plate} />}{me.badges.length ? <Medals ids={me.badges} size={52} /> : <small>Tap a badge you have to show it here</small>}</section>
    <Tabs value={tab} onChange={setTab} items={[['me', 'Profile'], ['room', 'Rooms'], ['plate', 'Name plates']]} />
    <Loaded load={load}>{(d) => tab === 'plate' ? <Gets items={plates} need={need} /> : <>
      <p className="muted">{`You have ${d.list.filter((b) => b.tab === tab && b.got).length} of ${d.list.filter((b) => b.tab === tab).length}`}</p>
      <div className="medal-grid">{d.list.filter((b) => b.tab === tab).map((b) => <button key={b.id} onClick={() => setOpen(b)} className={b.got ? 'got' : ''}><Medal id={b.id} size={74} off={!b.got} /><b>{b.name}{b.tier > 1 || d.list.some((x) => x.stat === b.stat && x.tier > 1) ? <i className="tier" translate="no"> {'I'.repeat(b.tier)}</i> : ''}</b>{b.got ? <small>{me.badges.includes(b.id) ? 'Showing' : 'Yours'}</small> : <small>{fmt(b.have)} / {fmt(b.need)}</small>}</button>)}</div>
      {open && <Sheet title={open.name} onClose={() => setOpen(null)}><div className="medal-show"><Medal id={open.id} size={150} off={!open.got} /><p>{open.how}: <b>{fmt(open.have)} / {fmt(open.need)}</b></p><Meter n={open.have / open.need} label={open.how} /></div>
        {open.got ? <Go onClick={async () => { const on = me.badges.includes(open.id); setMe(await post('/mine/badges', { ids: on ? me.badges.filter((x) => x !== open.id) : [...me.badges, open.id] })); if (!on) { play('win'); say('Everyone sees this badge now'); } setOpen(null); }}>{me.badges.includes(open.id) ? 'Take off' : 'Show it'}</Go> : <p className="muted center">Keep going, you get it by itself.</p>}</Sheet>}
    </>}</Loaded></Page>;
}

// ---- Bag ----
const BAG = [['gifts', 'Gifts'], ['boxes', 'Treasure boxes'], ['id', 'Special IDs'], ['frame', 'Frames'], ['entry', 'Entries'], ['ring', 'Mic rings'], ['bubble', 'Chat bubbles'], ['page', 'Profile pages'], ['card', 'CP cards'], ['plate', 'Name plates'], ['emoji', 'Emojis'], ['box', 'Box skins'], ['theme', 'Room themes'], ['wall', 'Wallpapers'], ['seat', 'Seats']];
export function Bag() {
  const { me, setMe, config } = useApp(), [q, setQ] = useSearchParams(), tab = q.get('tab') || 'gifts', [pick, setPick] = useState(null), [got, setGot] = useState(null), { free, store } = config.economy;
  const gifts = free.filter((g) => me.bag[g.id]), items = store.filter((x) => x.kind === tab && mine(me, x)), n = me.bag.box || 0;
  return <Page title="Bag" back actions={<Link className="strong" to="/store">Store</Link>}>
    <div className="tab-scroll"><Tabs value={tab} onChange={(t) => setQ({ tab: t }, { replace: true })} items={BAG} /></div>
    {tab === 'gifts' ? (gifts.length ? <><p className="muted">Free gifts from tasks and boxes. Send them in a room: tap the gift button, then Bag.</p><div className="gifts">{gifts.map((g) => <div key={g.id} className="bag-gift"><GiftIcon gift={g.id} size={70} /><b>{g.name}</b><small>×{fmt(me.bag[g.id])}</small></div>)}</div></> : <Empty title="No gifts in your bag"><p>Finish tasks to get free ones.</p><Link className="btn" to="/tasks">See tasks</Link></Empty>)
      : tab === 'boxes' ? <section className="chest"><img src={got ? '/art/chest_open.webp' : '/art/chest.webp'} className={got ? 'burst' : ''} alt="" />{got ? <><b>{got.coins ? `You got ${fmt(got.coins)} coins` : got.gift ? <>{`You got ${got.n} free gifts`} <GiftIcon gift={got.gift} size={38} /></> : <>{got.name}</>}</b>{got.item && <small>{`Yours for ${got.days} days`}</small>}</> : <b>{n === 1 ? 'You have 1 treasure box' : `You have ${n} treasure boxes`}</b>}
        {n > 0 ? <Go data-sfx="none" onClick={async () => { const r = await post('/mine/box'); setGot(r.got); setMe(r.me); play('win'); }}>{got ? 'Open another' : 'Open one'}</Go> : <Link className="btn" to="/tasks">Get boxes from tasks</Link>}
        <small>Treasure boxes are always free. Inside are coins, free gifts or something to wear for 3 days.</small></section>
        : items.length ? <div className={`goods k-${tab}`}>{items.map((x) => { const have = mine(me, x), on = tab === 'id' ? me.nice === x.id : me[x.kind] === x.id; return <button key={x.id} className={`good k-${x.kind}`} onClick={() => setPick(x)}><Preview item={x} me={me} Avatar={Avatar} />{!['plate', 'id'].includes(x.kind) && <b>{x.name}</b>}{on ? <span className="state on"><Check size={14} />Wearing</span> : <span className="state">{have.until ? `Until ${day(have.until)}` : 'Yours'}</span>}</button>; })}</div>
          : <Empty title="Nothing here yet"><p>Things you buy, earn or get as gifts show up here.</p><Link className="btn" to={store.some((x) => x.kind === tab && x.plans) ? `/store?tab=${tab}` : '/level'}>{store.some((x) => x.kind === tab && x.plans) ? 'Open the store' : 'See how to get them'}</Link></Empty>}
    {pick && <BuySheet item={pick} onClose={() => setPick(null)} />}</Page>;
}

// ---- Tasks ----
const Prize = ({ t }) => { const { config } = useApp(), item = t.item && config.economy.store.find((x) => x.id === t.item[0]); return <span className="prize">{t.coins ? <Amount kind="coins" n={`+${fmt(t.coins)}`} size={15} /> : t.box ? <><img src="/art/chest.webp" alt="" />{t.box === 1 ? 'Treasure box' : `${t.box} treasure boxes`}</> : t.gift ? <><GiftIcon gift={t.gift[0]} size={24} />×{t.gift[1]}</> : <><Package size={15} />{item?.name}</>}</span>; };
export function Tasks() {
  const { me, setMe, say } = useApp(), load = useLoad('/mine/tasks'), nav = useNavigate();
  const Row = (t) => <div className="row" key={t.id}><span className="row-main"><span><b>{t.name}</b><small className="t-line"><Prize t={t} />{t.n > 1 && <>{` ${t.done}/${t.n}`}</>}{t.left !== undefined && !t.claimed && <> · {t.left === 1 ? '1 star left' : `${t.left} stars left`}</>}</small></span></span>
    {t.claimed ? <span className="state on"><Check size={16} />Done</span> : t.ready ? <Go className="btn small" data-sfx="none" onClick={async () => { const r = await post('/mine/tasks', { id: t.id }); load.setData(r); setMe(r.me); play('coin'); say('It’s yours'); }}>Claim</Go> : t.left === 0 ? <span className="state">All gone</span> : <button className="btn small ghost" onClick={() => nav(t.to)}>Go</button>}</div>;
  return <Page title="Tasks" back actions={<Link to="/bag?tab=boxes" className="strong">My bag</Link>}>
    <section className="task-hero"><img src="/art/chest_open.webp" alt="" /><span><b>Play, chat, collect</b><small>You have <Amount kind="coins" n={me.coins} size={15} /></small></span></section>
    <Loaded load={load}>{({ tasks, first, ends }) => <>
      <h2>Today’s lucky star</h2><p className="muted">{`Only for the first ${first} people every day.`}</p><div className="list stars">{tasks.filter((t) => t.set === 'lucky').map(Row)}</div>
      <h2>Daily tasks</h2><p className="muted task-next"><span>New tasks in</span><Countdown to={ends} onEnd={() => setTimeout(load.reload, 1500)} /></p><div className="list">{tasks.filter((t) => t.set === 'daily').map(Row)}</div>
      <h2>Growth tasks</h2><div className="list">{tasks.filter((t) => t.set === 'growth').sort((a, b) => a.claimed - b.claimed).map(Row)}</div>
      <p className="muted">New daily tasks come every midnight in India. Rewards are free and can’t be sold or changed into money.</p></>}</Loaded></Page>;
}

// ---- Visitors ----
export function Visitors() {
  const { me, refreshMe } = useApp(), load = useLoad('/mine/visitors'), [tab, setTab] = useState('visitors');
  return <Page title="Visitors" back><Tabs value={tab} onChange={(t) => { setTab(t); refreshMe().catch(() => {}); }} items={[['visitors', 'Visitors'], ['viewed', 'Viewed']]} />
    <Loaded load={load}>{(d) => d[tab].length ? <div className="list">{d[tab].map((x) => <UserRow key={x.user.id} user={{ ...x.user, family: null }} sub={<>{x.times > 1 && <><span>{`${x.times} times`}</span>{' · '}</>}<span>{ago(x.at)}</span></>}>{x.fresh && <em className="badge">New</em>}</UserRow>)}</div> : <Empty title={tab === 'visitors' ? 'No visitors yet' : 'You haven’t looked at anyone yet'}><p>{tab === 'visitors' ? 'Visit rooms and say hi, then people look you up.' : 'Profiles you open show up here.'}</p></Empty>}</Loaded>
    <p className="muted">{me.incognito ? 'You’re incognito: people don’t see that you looked at their profile.' : 'People see when you look at their profile. Turn on Incognito in Settings to stay hidden.'}</p></Page>;
}
