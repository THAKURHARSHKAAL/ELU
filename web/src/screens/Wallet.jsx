import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown } from 'lucide-react';
import { post } from '../api.js';
import { payWithRazorpay } from '../pay.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Loaded, Page, Sheet, Tabs, Tick, UserRow, ago, fmt, money, useLoad } from '../ui.jsx';

const KIND = { purchase: 'Bought', refund: 'Refund', gift_sent: 'Gift sent', gift_received: 'Gift received', exchange: 'Exchange', withdraw: 'Withdrawal', withdraw_refund: 'Withdrawal returned', seller_in: 'From seller', seller_out: 'Sold', store: 'Store', daily: 'Daily reward', welcome: 'Welcome gift', game_stake: 'Game entry', game_win: 'Game won', game_refund: 'Game cancelled', spin: 'Lucky Spin', spin_win: 'Lucky Spin win', admin: 'ELU team' };

// Google Play only allows its own billing for digital goods, so the Play build hides other ways to pay.
const PLAY_BUILD = import.meta.env.VITE_PLAY_BUILD === '1';
export function Wallet() {
  const { me, config, refreshMe, say } = useApp(), e = config.economy, load = useLoad('/wallet', [me.diamonds, me.beans, me.stock]);
  const [tab, setTab] = useState('get'), [sheet, setSheet] = useState('');
  const done = async (msg) => { setSheet(''); await refreshMe(); await load.reload(); say(msg); };
  return (
    <Page title="Wallet" back>
      <section className="purse">
        <div><small>Diamonds</small><strong><Amount kind="diamonds" n={me.diamonds} size={28} /></strong><span>For gifts and the store</span></div>
        <div><small>Beans</small><strong><Amount kind="beans" n={me.beans} size={20} /></strong><span>Earned from gifts</span></div>
        <div><small>Coins</small><strong><Amount kind="coins" n={me.coins} size={20} /></strong><span>Free, for games</span></div>
      </section>
      {me.role === 'seller' && <div className="banner"><span><b>Seller stock: {fmt(me.stock)} diamonds</b><small>Send to a customer by ELU ID</small></span><button className="btn small" onClick={() => setSheet('sell')}>Sell</button></div>}
      <Tabs value={tab} onChange={setTab} items={[['get', 'Buy'], ['earn', 'Cash out'], ['log', 'History']]} />
      {tab === 'get' && (PLAY_BUILD ? <p className="notice">Buying isn’t available in this version of the app yet.</p> : <>
        {config.payments === 'test' && <p className="notice">Test mode: buying is free and no money moves.</p>}
        {config.payments ? <div className="packs">{e.packs.map((p) => <Go key={p.id} className="pack" onClick={async () => { 
          const r = await post('/pay/checkout', { packId: p.id });
          const paid = r.done || await payWithRazorpay(r.razorpay);
          if (paid !== null) await done(paid ? `${fmt(p.diamonds)} diamonds added` : 'Payment is being checked. Your diamonds will arrive soon');
         }}>
          {p.tag && <em>{p.tag}</em>}<Amount kind="diamonds" n={p.diamonds} size={20} /><b>{money(p.price)}</b></Go>)}</div> : <p className="notice">Card payments aren’t set up yet.</p>}
        <Loaded load={load}>{(d) => d.sellers.length ? <><h2>Official sellers</h2><p className="muted">Message a seller to pay another way. Only pay people on this list.</p><div className="list">{d.sellers.map((u) => <UserRow key={u.id} user={u} sub={`ELU ID ${u.eluId}`}><Link className="btn small ghost" to={`/chats/${u.id}`}>Message</Link></UserRow>)}</div></> : null}</Loaded></>)}
      {tab === 'earn' && <div className="stack">
        <p>Your beans are worth <b>{money(Math.floor(me.beans * e.paisePerBean))}</b>. You can cash out from {fmt(e.minWithdrawBeans)} beans ({money(e.minWithdrawBeans * e.paisePerBean)}).</p>
        <div className="grid2"><button className="btn" disabled={me.beans < e.minWithdrawBeans} onClick={() => setSheet('out')}>Withdraw money</button><button className="btn ghost" disabled={me.beans < e.beansPerDiamond} onClick={() => setSheet('swap')}>Swap to diamonds</button></div>
        <Loaded load={load}>{(d) => d.withdrawals.length ? <div className="list">{d.withdrawals.map((w) => <div className="row" key={w.id}><span className="row-main"><span><b>{money(w.paise)} by {w.method}</b><small>{ago(w.at)}</small></span></span><span className={`tag ${w.status}`}>{{ pending: 'In review', paid: 'Paid', rejected: 'Rejected' }[w.status]}</span></div>)}</div> : null}</Loaded></div>}
      {tab === 'log' && <Loaded load={load}>{(d) => <div className="list">{d.ledger.map((x) => <div className="row" key={x.id}><span className="row-main"><span><b>{KIND[x.kind] || x.kind}</b><small>{x.note}, {ago(x.at)}</small></span></span><Amount kind={x.currency} n={`${x.delta > 0 ? '+' : '−'}${fmt(Math.abs(x.delta))}`} /></div>)}</div>}</Loaded>}
      {sheet === 'out' && <Withdraw onClose={() => setSheet('')} done={done} />}
      {sheet === 'swap' && <Swap onClose={() => setSheet('')} done={done} />}
      {sheet === 'sell' && <Sell onClose={() => setSheet('')} done={done} />}
    </Page>
  );
}
function Withdraw({ onClose, done }) {
  const { me, config } = useApp(), e = config.economy, [f, setF] = useState({ beans: String(me.beans), method: 'UPI', account: '' });
  const n = Math.floor(Number(f.beans) || 0);
  return <Sheet title="Withdraw money" onClose={onClose}>
    <label>Beans<input inputMode="numeric" value={f.beans} onChange={(x) => setF({ ...f, beans: x.target.value.replace(/\D/g, '') })} /><small>You get {money(Math.floor(n * e.paisePerBean))}</small></label>
    <label>Pay me by<select value={f.method} onChange={(x) => setF({ ...f, method: x.target.value })}>{['UPI', 'Bank transfer'].map((m) => <option key={m}>{m}</option>)}</select></label>
    <label>{{ UPI: 'UPI ID', 'Bank transfer': 'Account name, number and IFSC code' }[f.method]}<input value={f.account} maxLength="120" onChange={(x) => setF({ ...f, account: x.target.value })} /></label>
    <Go disabled={n < e.minWithdrawBeans || n > me.beans || !f.account.trim()} onClick={async () => { await post('/wallet/withdraw', { ...f, beans: n }); await done('Request sent. We’ll review it'); }}>Request {money(Math.floor(n * e.paisePerBean))}</Go></Sheet>;
}
function Swap({ onClose, done }) {
  const { me, config } = useApp(), rate = config.economy.beansPerDiamond, [v, setV] = useState(String(me.beans)), n = Math.floor((Number(v) || 0) / rate);
  return <Sheet title="Swap beans" onClose={onClose}><label>Beans<input inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} /><small>{rate} beans make 1 diamond</small></label>
    <Go disabled={!n || n * rate > me.beans} onClick={async () => { await post('/wallet/exchange', { beans: n * rate }); await done(`${fmt(n)} diamonds added`); }}>Get {fmt(n)} diamonds</Go></Sheet>;
}
function Sell({ onClose, done }) {
  const { me } = useApp(), [f, setF] = useState({ eluId: '', diamonds: '' }), n = Number(f.diamonds) || 0;
  return <Sheet title="Sell diamonds" onClose={onClose}><p>Take the customer’s payment first. Transfers can’t be undone.</p>
    <label>Customer’s ELU ID<input inputMode="numeric" value={f.eluId} onChange={(e) => setF({ ...f, eluId: e.target.value.replace(/\D/g, '') })} /></label>
    <label>Diamonds<input inputMode="numeric" value={f.diamonds} onChange={(e) => setF({ ...f, diamonds: e.target.value.replace(/\D/g, '') })} /><small>{fmt(me.stock)} in stock</small></label>
    <Go disabled={!f.eluId || !n || n > me.stock} onClick={async () => { const r = await post('/wallet/transfer', { eluId: f.eluId, diamonds: n }); await done(`Sent ${fmt(n)} diamonds to ${r.name}`); }}>Send {fmt(n)} diamonds</Go></Sheet>;
}
export function Store() {
  const { me, setMe, config, say } = useApp();
  return (
    <Page title="Store" back actions={<Amount kind="diamonds" n={me.diamonds} />}><Link className="banner get-tick" to="/verified"><span><b>{me.verified ? 'You’re verified' : 'Get the verified badge'}</b><small>Blue badge and two exclusive characters</small></span><Tick size={34} /></Link><div className="store">{config.economy.store.filter((x) => x.kind !== 'verified').map((x) => {
      const own = me.items.includes(x.id), on = me.frame === x.id;
      return <div key={x.id}>{x.kind === 'vip' ? <span className="vip-badge"><Crown size={40} /></span> : <Avatar user={{ ...me, frame: x.id }} size={72} />}<b>{x.name}</b>
        {x.kind === 'vip' && <small>{me.vip ? `Until ${new Date(me.vipUntil).toLocaleDateString()}` : 'Crown next to your name'}</small>}
        {own ? <Go className="btn small ghost" onClick={async () => setMe(await post('/store/wear', { id: on ? null : x.id }))}>{on ? 'Take off' : 'Wear'}</Go>
          : <Go className="btn small" disabled={me.diamonds < x.price} onClick={async () => { setMe(await post('/store/buy', { id: x.id })); say(`${x.name} is yours`); }}><Amount kind="diamonds" n={x.price} /></Go>}</div>;
    })}</div></Page>
  );
}
export function Leaderboard() {
  const [kind, setKind] = useState('senders'), load = useLoad(`/leaderboard/${kind}`), cur = { senders: 'diamonds', receivers: 'beans', games: 'coins' }[kind];
  return <Page title="This week’s top" back><Tabs value={kind} onChange={setKind} items={[['senders', 'Gifters'], ['receivers', 'Hosts'], ['games', 'Players']]} />
    <Loaded load={load}>{(l) => l.length ? <ol className="list ranks">{l.map((x, i) => <li key={x.user.id}><b className={`rank r${i + 1}`}>{i + 1}</b><UserRow user={x.user}><Amount kind={cur} n={x.score} /></UserRow></li>)}</ol> : <Empty title="No scores yet"><p>The last 7 days count.</p></Empty>}</Loaded></Page>;
}
