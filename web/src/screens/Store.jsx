import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, Crown, Gift, Lock, MessageCircle, Palette, Sparkles, Ticket, Users } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Page, Sheet, Tabs, Tick, day, fmt, useLoad } from '../ui.jsx';
import { Preview } from '../looks.jsx';
import { play } from '../sfx.js';
import { locale } from '../i18n/index.js';

const TABS = [['frame', 'Frames'], ['entry', 'Entries'], ['set', 'Sets'], ['ring', 'Mic rings'], ['bubble', 'Chat bubbles'], ['id', 'Special IDs'], ['page', 'Profile pages'], ['card', 'CP cards'], ['box', 'Box skins'], ['emoji', 'Emojis'], ['wall', 'Wallpapers'], ['theme', 'Room themes'], ['seat', 'Seats']];
const WORN = { frame: 'frame', entry: 'entry', bubble: 'bubble', ring: 'ring', page: 'page', card: 'card', box: 'box', plate: 'plate', id: 'nice' };
const WHAT = { frame: 'A ring around your picture, everywhere on ELU', entry: 'Plays when you walk into a room', bubble: 'The bubble around what you say in rooms', theme: 'A background for your own rooms. Choose it when you create a room, or in Room settings', wall: 'A picture behind your own rooms. Choose it in the room’s menu', seat: 'The seats in your own rooms. Choose them in the room’s menu', ring: 'The light around your picture while you talk', set: 'Several things that go together, for less than one by one', id: 'A short ID in place of your own. Only you have it. When it ends, your old ID is back', page: 'The background of your profile', card: 'The look of your couple’s card', box: 'How your lucky boxes look in rooms', emoji: 'More emojis for rooms', plate: 'A plate under your name' };
const long = (d) => (d ? `${d} days` : 'For good');
export const mine = (me, x) => me.items.find((i) => i.id === x.id) || (x.vip && me.vip >= x.vip ? { id: x.id, vip: true } : (x.svip && me.mySvip >= x.svip) || (x.wealth && me.level >= x.wealth) || (x.charm && me.charm >= x.charm) ? { id: x.id, earned: true } : null);
/** Where something comes from when it isn't sold. */
const From = ({ x }) => (x.vip ? <Link to="/vip">Comes with VIP {x.vip}. See VIP</Link> : x.svip ? <Link to="/svip">Comes with SVIP {x.svip}. See SVIP</Link> : x.wealth ? <Link to="/level">Comes at Wealth level {x.wealth}. See levels</Link> : x.charm ? <Link to="/level?tab=charm">Comes at Charm level {x.charm}. See levels</Link> : <Link to="/pass">Earned in the ELU Pass. See the pass</Link>);

/** Pick how long, for whom, then confirm the full price. */
export function BuySheet({ item: it, onClose, giftFirst }) {
  const item = it.off ? { ...it, plans: undefined } : it;
  const { me, setMe, say } = useApp(), [plan, setPlan] = useState(item.plans?.[0]), [step, setStep] = useState(giftFirst ? 'who' : 'look'), [to, setTo] = useState(null);
  const have = mine(me, item), on = me[WORN[item.kind]] === item.id, short = plan && me.diamonds < plan.price, people = useLoad(`/users/${me.id}/following`);
  const forever = have && !have.vip && !have.until, wearable = !!WORN[item.kind];
  const pay = async () => {
    setMe(await post('/store/buy', { id: item.id, days: plan.days, price: plan.price, ...(to && { toId: to.id }) }));
    play('win'); say(to ? `${to.name} has your gift` : `${item.name} is yours`); onClose();
  };
  if (step === 'who') return <Sheet title="Gift to a friend" onClose={onClose}><Loaded load={people}>{(list) => list.length ? <div className="list">{list.map((u) => <button key={u.id} className="row row-main" onClick={() => { setTo(u); setStep('pay'); }}><Avatar user={u} /><span><b translate="no">{u.name}</b><small>ID {u.eluId}</small></span><ChevronRight size={18} /></button>)}</div> : <Empty title="No one to choose yet"><p>Follow someone first, then you can send them gifts.</p></Empty>}</Loaded></Sheet>;
  return (
    <Sheet title={step === 'pay' ? 'Check and pay' : item.name} onClose={onClose}>
      {item.kind === 'vip' ? <VipBadge level={item.level} /> : <div className={`show-item k-${item.kind}`}><Preview item={item} me={me} Avatar={Avatar} size={116} /></div>}
      {step === 'look' && <>
        {WHAT[item.kind] && <p className="muted">{WHAT[item.kind]}.</p>}
        {have && <p className="have"><Check size={18} />{have.vip ? `Comes with your VIP ${me.vip}` : have.earned ? 'You earned this' : have.until ? `Yours until ${day(have.until)}` : 'Yours for good'}</p>}
        {!item.plans && !have && <p className="notice">{it.off ? 'This isn’t on sale right now' : <From x={item} />}</p>}
        {item.plans && !forever && <fieldset><legend>How long</legend><div className="plans">{item.plans.map((p) => <button key={p.days} aria-pressed={p === plan} onClick={() => setPlan(p)}><b>{long(p.days)}</b><Amount kind="diamonds" n={p.price} size={14} /></button>)}</div></fieldset>}
        {have && wearable && <Go className={`btn ${on ? 'ghost' : ''}`} onClick={async () => { setMe(await post('/store/wear', { id: on ? null : item.id, kind: item.kind })); onClose(); }}>{on ? 'Take off' : 'Wear it'}</Go>}
        {item.plans && <div className="grid2"><button className="btn ghost" onClick={() => setStep('who')}><Gift size={18} />Gift it</button>{!forever && <button className={`btn ${have && wearable ? 'ghost' : ''}`} onClick={() => { setTo(null); setStep('pay'); }}>{have ? 'Add time' : 'Buy'}</button>}</div>}
      </>}
      {step === 'pay' && <>
        <dl className="bill"><div><dt>Item</dt><dd>{item.name}</dd></div>
          <div><dt>Lasts</dt><dd>{item.plans.length > 1 ? <span className="chips">{item.plans.map((p) => <button key={p.days} aria-pressed={p === plan} onClick={() => setPlan(p)}>{long(p.days)}</button>)}</span> : long(plan.days)}</dd></div>
          <div><dt>For</dt><dd>{to ? to.name : 'You'}</dd></div><div><dt>Full price</dt><dd><Amount kind="diamonds" n={plan.price} /></dd></div><div><dt>You have</dt><dd><Amount kind="diamonds" n={me.diamonds} /></dd></div></dl>
        {plan.days > 0 && <p className="muted">One payment. It doesn’t renew by itself.</p>}
        {short ? <Link className="btn" to="/wallet">Get diamonds</Link> : <Go onClick={pay}>Pay {fmt(plan.price)} diamonds</Go>}
      </>}
    </Sheet>
  );
}

export function Store() {
  const { me, config, refreshConfig } = useApp(), [q, setQ] = useSearchParams(), tab = q.get('tab') || 'frame', [pick, setPick] = useState(null);
  const taken = useLoad('/store/ids', [me.nice]), all = config.economy.store, items = all.filter((x) => x.kind === tab && !x.svip && !x.wealth && !x.charm && (!x.off || mine(me, x)) && (tab !== 'id' || mine(me, x) || !taken.data?.includes(x.id)));
  useEffect(() => { refreshConfig().catch(() => {}); }, [refreshConfig]); // prices can change
  return (
    <Page title="Store" back actions={<><Link to="/wallet"><Amount kind="diamonds" n={me.diamonds} /></Link><Link className="btn small ghost" to={`/bag?tab=${tab}`}>Mine</Link></>}>
      <div className="promos">
        <Link className="promo p-vip" to="/vip"><Crown size={30} /><b>{me.vip ? `You’re VIP ${me.vip}` : 'VIP'}</b><small>Crests, colours and grand entries</small></Link>
        <Link className="promo p-pass" to="/pass"><Ticket size={30} /><b>ELU Pass</b><small>Play, chat and collect rewards</small></Link>
      </div>
      <Link className="banner get-tick" to="/verified"><span><b>{me.verified ? 'You’re verified' : 'Get the verified badge'}</b><small>Blue badge and two exclusive avatars</small></span><Tick size={34} /></Link>
      <div className="tab-scroll"><Tabs value={tab} onChange={(t) => setQ({ tab: t }, { replace: true })} items={TABS} /></div>
      {items.length ? <div className={`goods k-${tab}`}>{items.map((x) => {
        const have = mine(me, x), on = me[WORN[x.kind]] === x.id;
        return <button key={x.id} className={`good k-${x.kind}`} onClick={() => setPick(x)}>
          <Preview item={x} me={me} Avatar={Avatar} />{x.kind !== 'id' && <b>{x.name}</b>}
          {on ? <span className="state on"><Check size={14} />Wearing</span> : have ? <span className="state">{have.until ? `Until ${day(have.until)}` : have.vip ? 'With your VIP' : 'Yours'}</span>
            : x.plans ? <span className="cost">{x.plans.length > 1 && 'from '}<Amount kind="diamonds" n={x.plans[0].price} size={14} /></span> : <span className="state">{x.vip ? <><Crown size={13} />VIP {x.vip}</> : <><Ticket size={13} />ELU Pass</>}</span>}
        </button>;
      })}</div> : <Empty title="Nothing here yet"><p>New things come often.</p><button className="btn" onClick={() => setQ({ tab: 'frame' }, { replace: true })}>See frames</button></Empty>}
      {pick && <BuySheet item={pick} onClose={() => setPick(null)} />}
    </Page>
  );
}

const VipBadge = ({ level }) => <div className={`vip-card v${level}`}><Crown size={44} fill="currentColor" /><b>VIP {level}</b></div>;
const PERKS = [
  [1, Crown, 'Crown by your name', 'With your level on it, in rooms, chats and rankings'],
  [1, Palette, 'Coloured name', 'Each level has its own colour'],
  [1, Sparkles, 'VIP crest', 'A frame for your picture. A new one at every level'],
  [2, Users, 'Grand entry', 'Everyone in the room sees you arrive'],
  [2, MessageCircle, 'Gold leaf chat bubble', 'For everything you say in rooms'],
  [3, Palette, 'Every store room theme', 'Aurora, Galaxy and Blossom for your rooms'],
  [2, Palette, 'Deep space and crystal seats', 'A wallpaper and seats for your rooms'],
  [3, Crown, 'Moonlight palace and royal throne', 'The grandest wallpaper and seats'],
  [3, Sparkles, 'Moving crest and Captain’s arrival', 'A frame that moves and a captain’s entry'],
  [4, Sparkles, 'Ruby wings, arrival and bubble', 'A winged frame, a lion’s entry and a ruby chat bubble'],
  [5, Sparkles, 'Diamond crown, arrival and bubble', 'The brightest frame, entry and chat bubble on ELU'],
];
export function Vip() {
  const { me, config } = useApp(), levels = config.economy.store.filter((x) => x.kind === 'vip'), [level, setLevel] = useState(me.vip || 1), [buy, setBuy] = useState(null), strip = useRef(null);
  const x = levels[level - 1], until = me.vipUntils[level - 1], active = until > Date.now();
  useEffect(() => { const el = strip.current; el.scrollTo({ left: el.children[level - 1].offsetLeft - 24 }); }, []); // eslint-disable-line
  const onScroll = () => { const el = strip.current, w = el.children[1].offsetLeft - el.children[0].offsetLeft; setLevel(Math.min(levels.length, Math.max(1, 1 + Math.round(el.scrollLeft / w)))); };
  return (
    <Page title="VIP" back actions={<Amount kind="diamonds" n={me.diamonds} />} className="with-pay">
      <div className="vip-strip" ref={strip} onScroll={onScroll}>{levels.map((v) => { const t = me.vipUntils[v.level - 1]; return <div key={v.id} className={`vip-card wide v${v.level}`}>
        <span><b>VIP {v.level}</b><small>{t > Date.now() ? (me.vip > v.level ? `Waits for VIP ${me.vip}, then runs to ${day(t)}` : `Yours until ${day(t)}`) : 'Not active'}</small></span><Avatar user={{ ...me, frame: `frame-vip${v.level}` }} size={76} /></div>; })}</div>
      <div className="dots" aria-hidden="true">{levels.map((v) => <i key={v.id} className={v.level === level ? 'on' : ''} />)}</div>
      <h2>What VIP {level} gives you</h2>
      <ul className="perks">{PERKS.map(([from, Icon, b, small]) => <li key={b} className={from > level ? 'locked' : ''}><span className={`perk-icon v${level}`}>{from > level ? <Lock size={20} /> : <Icon size={22} />}</span><span><b>{b}</b><small>{from > level ? `From VIP ${from}` : small}</small></span></li>)}</ul>
      <p className="muted">Moving up doesn’t cost you days: time left on a lower level waits and starts again after. VIP never renews by itself.</p>
      <div className="pay-bar"><span><small>From</small><Amount kind="diamonds" n={x.plans[0].price} size={18} /></span><button className="btn ghost" disabled={x.off} onClick={() => setBuy('gift')}><Gift size={18} />Gift</button><button className="btn" disabled={x.off} onClick={() => setBuy('me')}>{active ? 'Renew' : `Get VIP ${level}`}</button></div>
      {buy && <BuySheet item={x} giftFirst={buy === 'gift'} onClose={() => setBuy(null)} />}
    </Page>
  );
}

function Reward({ r, got, locked, store, me, onOpen }) {
  if (!r) return <span className="reward none" />;
  const item = r.item && store.find((x) => x.id === r.item);
  return <button type="button" className={`reward ${got ? 'got' : ''} ${item ? `k-${item.kind}` : ''}`} disabled={!item} onClick={() => onOpen(item)} aria-label={`${item ? `${item.name}, ${long(r.days)}` : `${r.coins} coins`}${got ? ', yours' : ''}`}>
    {item ? <Preview item={item} me={me} Avatar={Avatar} size={44} /> : <Amount kind="coins" n={r.coins} />}{item && <small>{item.name}, {long(r.days).toLowerCase()}</small>}{got ? <i className="mark"><Check size={13} /></i> : locked && <i className="mark lock"><Lock size={12} /></i>}</button>;
}
export function Pass() {
  const { me, config, refreshMe, say } = useApp(), load = useLoad('/pass'), [open, setOpen] = useState(null), [buy, setBuy] = useState(false), store = config.economy.store;
  return (
    <Page title="ELU Pass" back actions={<Amount kind="diamonds" n={me.diamonds} />}>
      <Loaded load={load} skeleton="profile">{(p) => {
        const into = p.level >= p.levels ? p.perLevel : p.points % p.perLevel, month = new Date(`${p.ends}T00:00:00`), rows = Array.from({ length: p.levels }, (_, i) => i + 1).filter((l) => p.free[l] || p.plus[l]);
        return <>
          <section className="pass-hero"><Ticket size={40} /><span><small>{month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })} season</small><b>Level {p.level} of {p.levels}</b></span>
            <div className="meter" role="progressbar" aria-valuenow={into} aria-valuemax={p.perLevel} aria-label="Points to the next level"><i style={{ width: `${(100 * into) / p.perLevel}%` }} /></div>
            <small>{p.level >= p.levels ? 'Every level reached' : `${into} of ${p.perLevel} points to level ${p.level + 1}`}. The season runs to {day(month)}</small></section>
          <h2>Today’s points</h2>
          <div className="list tasks">{p.tasks.map((t) => <div className="row" key={t.id}><span className={`tick-ring ${t.done >= t.times ? 'done' : ''}`}>{t.done >= t.times ? <Check size={16} /> : t.times > 1 ? `${t.done}/${t.times}` : ''}</span><b>{t.name}</b><span className="points">+{t.points}{t.times > 1 && ' each'}</span></div>)}</div>
          <p className="muted">Points come from taking part, never from spending. Rewards arrive by themselves when you reach a level.</p>
          <h2>Rewards</h2>
          {!p.hasPlus && <div className="plus-card"><span><b>Pass Plus</b><small>Opens the second column for this season. Levels you already reached pay out right away.</small></span><button className="btn" onClick={() => setBuy(true)}><Amount kind="diamonds" n={p.price} /></button></div>}
          <div className="track"><div className="track-head"><span /><b>Free</b><b>Plus {p.hasPlus && <Check size={15} />}</b></div>{rows.map((l) => <div key={l} className={l <= p.level ? 'reached' : ''}><i>{l}</i><Reward r={p.free[l]} got={l <= p.level} {...{ store, me }} onOpen={setOpen} /><Reward r={p.plus[l]} got={p.hasPlus && l <= p.level} locked={!p.hasPlus} {...{ store, me }} onOpen={setOpen} /></div>)}</div>
          {buy && <Sheet title="Check and pay" onClose={() => setBuy(false)}><dl className="bill"><div><dt>Item</dt><dd>Pass Plus</dd></div><div><dt>Lasts</dt><dd>Until {day(month)}</dd></div><div><dt>Full price</dt><dd><Amount kind="diamonds" n={p.price} /></dd></div><div><dt>You have</dt><dd><Amount kind="diamonds" n={me.diamonds} /></dd></div></dl>
            <p className="muted">You get the Plus rewards for the levels you reach this season. Levels you don’t reach aren’t paid out. One payment, no renewal.</p>
            {me.diamonds < p.price ? <Link className="btn" to="/wallet">Get diamonds</Link> : <Go onClick={async () => { load.setData(await post('/pass/buy', { price: p.price })); await refreshMe(); play('win'); setBuy(false); say('Pass Plus is on'); }}>Pay {fmt(p.price)} diamonds</Go>}</Sheet>}
          {open && <BuySheet item={open} onClose={() => setOpen(null)} />}
        </>;
      }}</Loaded>
    </Page>
  );
}
