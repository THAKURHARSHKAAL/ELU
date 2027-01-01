// Gifts: their pictures, choosing and sending them, sending again and again, and the show in the room.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Minus, Plus, Users, Armchair } from 'lucide-react';
import { useApp } from './store.jsx';
import { mediaUrl } from './media.js';
import { play } from './sfx.js';
import { Amount, Avatar, Go, Sheet, fmt } from './ui.jsx';

const ART = ['rose', 'chai', 'heart', 'ring', 'cake', 'car', 'castle', 'crown', 'rocket', 'candy', 'balloon', 'clover'];
/** A gift's picture. Its emoji stands in if there is none. gift can be an id, or what a chat message holds. */
export function GiftIcon({ gift, size = 40 }) {
  const { config } = useApp(), id = gift?.id || gift, g = config.economy.gifts.find((x) => x.id === id) || config.economy.free.find((x) => x.id === id), [bad, setBad] = useState(false);
  const src = g?.picture ? mediaUrl(g.picture) : ART.includes(id) ? `/gifts/${id}.webp` : null;
  return <span className={`gift-pic ${g?.picture ? 'snap' : ''}`} style={{ '--g': `${size}px` }}>{src && !bad ? <img src={src} alt="" draggable="false" onError={() => setBad(true)} /> : g?.icon || gift?.icon || '🎁'}</span>;
}
export const GiftGrid = ({ value, onPick }) => {
  const { config } = useApp();
  return <div className="gifts">{config.economy.gifts.filter((x) => !x.off).map((x) => <button key={x.id} aria-pressed={onPick ? x.id === value : undefined} onClick={() => onPick?.(x)}><GiftIcon gift={x.id} size={64} /><b>{x.name}</b><Amount kind="diamonds" n={x.price} size={13} /></button>)}</div>;
};

let last = { gift: null, qty: 1 }; // what they sent last, ready for next time
export function GiftSheet({ to, onClose, onSent }) {
  const { me, config, room, emit } = useApp(), r = room.state, max = config.economy.maxGiftQty, [bag, setBag] = useState(false), gifts = config.economy.gifts.filter((x) => !x.off), mine = config.economy.free.filter((x) => me.bag[x.id]);
  const seated = r.seats.filter(Boolean).map((x) => x.userId), here = r.members.map((m) => m.id);
  const people = [...r.members].sort((a, b) => (b.id === me.id) - (a.id === me.id) || seated.includes(b.id) - seated.includes(a.id));
  const others = people.filter((m) => m.id !== me.id), onSeats = others.filter((m) => seated.includes(m.id)).map((m) => m.id);
  const [picked, setPicked] = useState(() => (to ? [to] : others[0] ? [others[0].id] : [me.id])), [paid, setPaid] = useState(() => gifts.find((x) => x.id === last.gift) || gifts[0]), [freePick, setFree] = useState(null), [qty, setQty] = useState(String(last.qty)), [chosen, setChosen] = useState(!!to);
  // Free gifts go to other people only.
  const g = bag ? mine.find((x) => x.id === freePick) || mine[0] : paid, ids = picked.filter((x) => here.includes(x) && (!bag || x !== me.id)), n = Number(qty) || 0, cost = bag ? 0 : g.price * n * ids.length, short = cost > me.diamonds, few = bag && g && n * ids.length > me.bag[g.id];
  const same = (list) => list.length > 0 && list.length === ids.length && list.every((x) => ids.includes(x));
  // Someone is picked to begin with. The first tap replaces them, so nobody pays for two by accident.
  const pick = (list) => { setPicked(list); setChosen(true); }, toggle = (id) => pick(!chosen ? [id] : ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]), step = (d) => setQty(String(Math.min(max, Math.max(1, n + d))));
  const send = async () => {
    await emit('room:gift', { toIds: ids, giftId: g.id, qty: n, ...(bag && { free: true }) });
    if (bag) { onClose(); return; }
    last = { gift: g.id, qty: n }; onSent({ gift: g, toIds: ids, qty: n, total: n, key: Date.now() }); onClose();
  };
  return (
    <Sheet title="Send a gift" onClose={onClose}>
      <fieldset><legend>Who gets it?</legend>
        <div className="to">
          {others.length > 1 && <button className="many" aria-pressed={same(others.map((m) => m.id))} onClick={() => pick(others.map((m) => m.id))}><i><Users /></i><small>Everyone</small></button>}
          {onSeats.length > 0 && others.length > 1 && <button className="many" aria-pressed={same(onSeats)} onClick={() => pick(onSeats)}><i><Armchair /></i><small>On seats</small></button>}
          {people.filter((p) => !bag || p.id !== me.id).map((p) => <button key={p.id} aria-pressed={ids.includes(p.id)} onClick={() => toggle(p.id)}><Avatar user={p} size={44} />{ids.includes(p.id) && <em><Check size={13} strokeWidth={4} /></em>}{p.id === me.id ? <small>Myself</small> : <small translate="no">{p.name}</small>}</button>)}
        </div></fieldset>
      <div className="big-tabs gift-tabs"><button aria-pressed={!bag} onClick={() => setBag(false)}>Gifts</button><button aria-pressed={bag} onClick={() => { setBag(true); setQty('1'); }}>Bag</button></div>
      {!bag ? <GiftGrid value={g.id} onPick={setPaid} /> : mine.length ? <div className="gifts">{mine.map((x) => <button key={x.id} aria-pressed={x.id === g.id} onClick={() => setFree(x.id)}><GiftIcon gift={x.id} size={64} /><b>{x.name}</b><small>×{fmt(me.bag[x.id])}</small></button>)}</div> : <p className="muted center">Your bag is empty. Finish tasks under Me to get free gifts.</p>}
      <div className="qty"><span>Quantity</span>
        <button className="icon" aria-label="Less" onClick={() => step(-1)}><Minus /></button>
        <input inputMode="numeric" aria-label="Quantity" value={qty} onFocus={(e) => e.target.select()} onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 3))} onBlur={() => { if (!n) setQty('1'); }} />
        <button className="icon" aria-label="More" onClick={() => step(1)}><Plus /></button></div>
      <div className="chips center">{[1, 5, 10, 99, 520].map((x) => <button key={x} aria-pressed={x === n} onClick={() => setQty(String(x))}>×{x}</button>)}</div>
      {bag && <p className="muted center">Free gifts show in the room, but bring no beans or levels.</p>}
      {ids.length === 1 && ids[0] === me.id && <p className="muted center">A gift to yourself shows in the room, but doesn’t count for rankings or PK.</p>}
      <div className="split">{bag ? <span>{g && <>In your bag: {fmt(me.bag[g.id])}</>}</span> : <span>You have <Amount kind="diamonds" n={me.diamonds} /></span>}
        {bag ? <Go disabled={!ids.length || !n || !g || few} onClick={send}>{few ? 'Not that many' : 'Send for free'}</Go> : short ? <Link className="btn" to="/wallet">Get diamonds</Link> : <Go disabled={!ids.length || !n} onClick={send}>Send for {fmt(cost)}</Go>}</div>
    </Sheet>
  );
}

const WAIT = 5000;
/** After a gift: keep tapping to send the same thing again. Quick taps go out together. */
export function Combo({ combo, onEnd }) {
  const { me, emit, say } = useApp(), [total, setTotal] = useState(combo.total), [beat, setBeat] = useState(0), waiting = useRef(0), flush = useRef(0), end = useRef(0), over = useRef(onEnd), money = useRef(me.diamonds), sending = useRef(false);
  over.current = onEnd;
  if (!waiting.current && !sending.current) money.current = me.diamonds;
  const price = combo.gift.price * combo.qty * combo.toIds.length;
  const rest = () => { clearTimeout(end.current); end.current = setTimeout(() => over.current(), WAIT); };
  const go = async () => {
    clearTimeout(flush.current); flush.current = 0;
    if (sending.current) { flush.current = setTimeout(go, 150); return; }
    const qty = waiting.current; waiting.current = 0;
    if (!qty) return;
    sending.current = true;
    try { await emit('room:gift', { toIds: combo.toIds, giftId: combo.gift.id, qty }); }
    catch (e) { say(e.message, 'error'); over.current(); }
    finally { sending.current = false; }
  };
  // Taps that haven't left the phone yet still go out when this disappears.
  useEffect(() => { rest(); return () => { clearTimeout(end.current); clearTimeout(flush.current); if (waiting.current) go(); }; }, []); // eslint-disable-line
  const tap = () => {
    if (price > money.current) { say('Not enough diamonds', 'error'); return; }
    if (waiting.current + combo.qty > 999) go();
    if (waiting.current + combo.qty > 999) return;
    money.current -= price; waiting.current += combo.qty; setTotal((t) => t + combo.qty); setBeat((b) => b + 1); play('combo', Math.min(6, beat)); navigator.vibrate?.(12); rest();
    if (!flush.current) flush.current = setTimeout(go, 260);
  };
  return <div className="combo"><b key={beat} className="combo-n">×{fmt(total)}</b>
    <button data-sfx="none" onClick={tap} aria-label={`Send ${combo.gift.name} again`}><svg key={beat} viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" /></svg><GiftIcon gift={combo.gift.id} size={54} /><small>Tap again</small></button>
    <small className="combo-cost"><Amount kind="diamonds" n={price} size={12} /></small></div>;
}

const GRAND = 500;
/** The gift, large, over the room. Costly ones darken the room and get light beams. */
export function GiftShow({ m }) {
  const { config } = useApp(), g = config.economy.gifts.find((x) => x.id === m.gift.id), worth = (g?.price || 0) * m.gift.qty, grand = (g?.price || 0) >= GRAND || worth >= 2000;
  return <div className={`show g-${m.gift.id} ${grand ? 'grand' : ''} ${m.leaving ? 'leaving' : ''}`} aria-hidden="true">
    {grand && <i className="beams" />}<i className="glow" />
    <span className="bits">{Array.from({ length: grand ? 26 : 14 }, (_, i) => <i key={i} style={{ '--x': `${(i * 61) % 100}%`, '--d': `${((i * 0.37) % 2.2).toFixed(2)}s`, '--c': `var(--p${i % 4})`, '--z': 0.6 + (i % 5) * 0.2 }}>{i % 3 === 0 && m.gift.id === 'rose' ? '🌹' : ''}</i>)}</span>
    <span className="show-gift"><GiftIcon gift={m.gift} size={250} /></span>
    <b className="show-tag"><Avatar user={m.user} size={34} /><span><bdi>{m.user.name}</bdi> ➜ <bdi>{m.to.name}</bdi>{m.others > 0 && ` +${m.others}`}</span><em key={m.gift.qty}>×{fmt(m.gift.qty)}</em></b>
  </div>;
}
