import { useEffect, useState } from 'react';
import { ChevronRight, CircleCheck, ReceiptText, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { post } from '../api.js';
import { payWithRazorpay } from '../pay.js';
import { PLAY_BUILD, buyOnPlay, playPrices } from '../play.js';
import { play } from '../sfx.js';
import { useApp } from '../store.jsx';
import { GiftIcon } from '../gifts.jsx';
import { Preview } from '../looks.jsx';
import { Amount, Avatar, VipMark, Go, Loaded, Page, Sheet, UserRow, ago, fmt, money, useLoad, typedId } from '../ui.jsx';

export const KIND = { purchase: 'Bought', refund: 'Refund', merged: 'Changed to coins', gift_sent: 'Gift sent', gift_received: 'Gift received', gift_self: 'Gift to myself', game_extra: 'Game extra', seller_in: 'From seller', seller_out: 'Sold', store: 'Store', daily: 'Daily reward', welcome: 'Welcome gift', game_win: 'Game won', spin_win: 'Fruit Spin', arcade: 'Solo game', pass: 'ELU Pass', admin: 'ELU team', box_out: 'Lucky box sent', box_in: 'From a lucky box', box_back: 'Lucky box returned', agency: 'Agency earnings', agency_bd: 'BD earnings', invite: 'Invited a friend', task: 'Task reward', family: 'Family', cp_step: 'Love journey', cp_week: 'Couple of the week' };

export function Wallet() {
  const { me, config, refreshMe } = useApp(), e = config.economy, load = useLoad('/wallet', [me.coins, me.stock]);
  const [sheet, setSheet] = useState(''), [pack, setPack] = useState(null), [end, setEnd] = useState(null), [prices, setPrices] = useState(null);
  // Google Play only allows its own billing for digital goods, and shows its own prices.
  const open = PLAY_BUILD ? config.playBilling && prices : config.payments, close = () => { setSheet(''); setPack(null); setEnd(null); };
  useEffect(() => { if (PLAY_BUILD && config.playBilling) playPrices(e.packs).then(setPrices).catch(() => {}); }, []); // eslint-disable-line
  const packs = PLAY_BUILD && prices ? e.packs.filter((p) => prices[p.play]) : e.packs, cost = (p) => prices?.[p.play] || money(p.price);
  const more = (p) => Math.round(100 * ((p.coins / p.price) * (e.packs[0].price / e.packs[0].coins) - 1));
  const buy = async (p) => {
    let paid;
    if (PLAY_BUILD) paid = await buyOnPlay(p, load.data.playAccount);
    else { const r = await post('/pay/checkout', { packId: p.id }); paid = r.done || await payWithRazorpay(r.razorpay); }
    if (paid === null) return;
    const gift = me.firstBuy; if (paid) play('coin');
    setPack(null); setEnd({ pack: p, paid, gift }); await refreshMe(); await load.reload();
  };
  return (
    <Page title="Wallet" back actions={<Link className="btn small ghost" to="/wallet/details">Details</Link>}>
      <section className="purse"><div><small>Your coins</small><strong><Amount kind="coins" n={me.coins} size={30} /></strong><span>For gifts, the store and fun in games</span></div><img src="/art/i_coins.webp" alt="" /></section>
      {me.role === 'seller' && <div className="banner"><span><b>Seller stock: {fmt(me.stock)} coins</b><small>Send to a customer by ELU ID</small></span><button className="btn small" onClick={() => setSheet('sell')}>Sell</button></div>}
      {me.firstBuy && open && <button className="first-buy" onClick={() => setSheet('first')}><span className="first-pic"><GiftIcon gift="candy" size={44} /><VipMark level={1} size={16} /></span><span><b>First purchase gift</b><small>{`VIP 1 for ${e.first.vipDays} days and more, with any pack`}</small></span><span className="btn small">See</span></button>}
      <h2>Buy coins</h2>
      {!PLAY_BUILD && config.payments === 'test' && <p className="notice">Test mode: buying is free and no money moves.</p>}
      {open ? <div className="packs">{packs.map((p, i) => <button key={p.id} className={`pack n${i + 1}`} onClick={() => setPack(p)}>
        {p.tag && <em>{p.tag}</em>}<i className="heap" aria-hidden="true">{Array.from({ length: Math.min(3, 1 + (i >> 1)) }, (_, k) => <img key={k} src="/art/i_coins.webp" alt="" />)}</i>
        <Amount kind="coins" n={p.coins} size={20} /><small>{more(p) > 0 ? `${more(p)}% more coins` : 'To try it out'}</small><b translate="no">{cost(p)}</b></button>)}</div>
        : <p className="notice">{PLAY_BUILD ? 'Google Play isn’t answering right now. Try again a little later.' : 'Payments aren’t set up yet.'}</p>}
      {open && <p className="muted pay-note"><ShieldCheck size={16} />{PLAY_BUILD ? 'You pay through Google Play.' : 'You pay through Razorpay with UPI, a card or your bank. ELU never sees your card.'}</p>}
      <div className="list"><Link className="row" to="/tasks"><span className="row-main"><img src="/art/i_tasks.webp" width="36" alt="" /><span><b>Get free coins</b><small>Daily coins, tasks and games</small></span></span><ChevronRight className="flip" /></Link>
        <button className="row" onClick={() => setSheet('how')}><span className="row-main"><img src="/art/i_books.webp" width="36" alt="" /><span><b>How coins work</b><small>One kind of coin for everything</small></span></span><ChevronRight className="flip" /></button></div>
      <Loaded load={load}>{(d) => <>{d.orders.length > 0 && <><h2>Your purchases</h2><div className="list">{d.orders.map((o) => <div className="row" key={o.id}><span className="row-main"><ReceiptText /><span><b>{`${fmt(o.coins)} coins`}</b><small><span>{o.provider === 'test' ? 'Test, no money' : o.provider === 'play' ? 'Google Play' : money(o.price)}</span> · <span>{ago(o.at)}</span></small></span></span><span className={`tag ${o.status}`}>{o.status === 'paid' ? 'Paid' : 'Refunded'}</span></div>)}</div></>}
        {!PLAY_BUILD && d.sellers.length > 0 && <><h2>Official sellers</h2><p className="muted">Message a seller to pay another way. Only pay people on this list.</p><div className="list">{d.sellers.map((u) => <UserRow key={u.id} user={u} sub={`ELU ID ${u.eluId}`}><Link className="btn small ghost" to={`/chats/${u.id}`}>Message</Link></UserRow>)}</div></>}</>}</Loaded>
      {pack && <Sheet title="Check and pay" onClose={close}><div className="bought"><img src="/art/i_coins.webp" alt="" /><Amount kind="coins" n={pack.coins} size={28} /></div>
        <dl className="bill"><div><dt>Price</dt><dd translate="no">{cost(pack)}</dd></div><div><dt>You have</dt><dd><Amount kind="coins" n={me.coins} /></dd></div><div><dt>After this</dt><dd><Amount kind="coins" n={me.coins + pack.coins} /></dd></div>{me.firstBuy && <div><dt>On top</dt><dd>First purchase gift</dd></div>}</dl>
        <Go onClick={() => buy(pack)}>{!PLAY_BUILD && config.payments === 'test' ? 'Get them for free (test)' : <>Pay <span translate="no">{cost(pack)}</span></>}</Go><p className="muted center">Coins can’t be turned back into money.</p></Sheet>}
      {end && <Sheet title={end.paid ? 'Thank you' : 'Almost there'} onClose={close}><div className="bought landed">{end.paid ? <CircleCheck size={54} /> : <img src="/art/i_coins.webp" alt="" />}<Amount kind="coins" n={`+${fmt(end.pack.coins)}`} size={28} /></div>
        <p className="center">{end.paid ? end.gift ? 'Your coins are here, and your first purchase gift too.' : 'Your coins are here.' : 'Your payment is being checked. The coins come by themselves as soon as it goes through.'}</p><button className="btn" onClick={close}>Done</button></Sheet>}
      {sheet === 'first' && <FirstBuy onClose={close} />}
      {sheet === 'how' && <Sheet title="How coins work" onClose={close}><ol className="rule-list"><li>Buy coins here, or get some for free every day.</li><li>Spend them on gifts, VIP, the store and extras in games.</li><li>{`When someone sends you a gift, ${Math.round(e.giftShare * 100)}% of its coins are yours.`}</li><li>Games are free to enter. Nobody can bet coins.</li><li>Coins stay in ELU. They can’t be turned back into money.</li></ol></Sheet>}
      {sheet === 'sell' && <Sell onClose={close} />}
    </Page>
  );
}
/** Everything in it is listed, and nothing depends on luck. */
function FirstBuy({ onClose }) {
  const { me, config } = useApp(), { first, free, store } = config.economy;
  return <Sheet title="First purchase gift" onClose={onClose}><p>Buy any pack for the first time and you get all of this on top, once.</p>
    <div className="gets"><div className="get"><VipMark level={1} size={30} /><b>VIP 1</b><small>{`${first.vipDays} days`}</small></div>{first.items.map((id) => store.find((x) => x.id === id)).map((x) => <div key={x.id} className={`get k-${x.kind}`}><Preview item={x} me={me} Avatar={Avatar} size={58} /><b>{x.name}</b><small>{`${first.days} days`}</small></div>)}
      {Object.entries(first.gifts).map(([id, n]) => <div key={id} className="get"><GiftIcon gift={id} size={58} /><b>{free.find((g) => g.id === id).name}</b><small>×{n}</small></div>)}</div>
    <button className="btn" onClick={onClose}>Choose a pack</button></Sheet>;
}
function Sell({ onClose }) {
  const { me, refreshMe, say } = useApp(), [f, setF] = useState({ eluId: '', coins: '' }), n = Number(f.coins) || 0;
  return <Sheet title="Sell coins" onClose={onClose}><p>Take the customer’s payment first. Transfers can’t be undone.</p>
    <label>Customer’s ELU ID<input value={f.eluId} onChange={(e) => setF({ ...f, eluId: typedId(e.target.value) })} placeholder="48291057" inputMode="numeric" autoComplete="off" spellCheck="false" /></label>
    <label>Coins<input inputMode="numeric" value={f.coins} onChange={(e) => setF({ ...f, coins: e.target.value.replace(/\D/g, '') })} /><small>{fmt(me.stock)} in stock</small></label>
    <Go disabled={!f.eluId || !n || n > me.stock} onClick={async () => { const r = await post('/wallet/transfer', { eluId: f.eluId, coins: n }); await refreshMe(); onClose(); say(`Sent ${fmt(n)} coins to ${r.name}`); }}>Send {fmt(n)} coins</Go></Sheet>;
}
