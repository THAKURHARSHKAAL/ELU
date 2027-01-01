// The CP page: the week's ranking, the love journey, rewards and past winners.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Coins, Crown, Gift, Heart, Lock, Plus, RefreshCw, Share2 } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Avatar, Go, Loaded, Sheet, UserRow, fmt, useBack, useLoad } from '../ui.jsx';
import { Countdown, Framed } from '../party.jsx';
import { Preview } from '../looks.jsx';
import { Pair } from './Social.jsx';
import { locale } from '../i18n/index.js';
import { play } from '../sfx.js';

const Love = ({ n }) => <span className="amount love"><Heart size={15} fill="currentColor" aria-hidden />{fmt(n)}</span>;
const Both = ({ c }) => <bdi translate="no">{c.a.name} ♥ {c.b.name}</bdi>;
const date = (t) => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const TABS = [['journey', 'Love journey'], ['ranking', 'Ranking'], ['rewards', 'Weekly rewards']];

export function Couples() {
  const { me, setMe, say, refreshMe } = useApp(), load = useLoad('/cp/home'), back = useBack(), [q, setQ] = useSearchParams(), tab = TABS.some((t) => t[0] === q.get('tab')) ? q.get('tab') : 'journey';
  const [sheet, setSheet] = useState(''), [period, setPeriod] = useState('week');
  const answer = (id, yes) => async () => { await post('/cp/answer', { id, yes }); await load.reload(); await refreshMe(); };
  const share = async () => { const text = 'Look at this week’s top couples on ELU', url = location.origin; if (navigator.share) await navigator.share({ text, title: 'ELU' }).catch(() => {}); else { await navigator.clipboard.writeText(`${text} ${url}`); say('Link copied'); } };
  const d = load.data, best = d?.week.top[0];
  return (
    <main className="page love-page">
      <header className="love-top"><button className="icon" onClick={back} aria-label="Back"><ArrowLeft /></button><span /><Go className="icon" onClick={share} aria-label="Share"><Share2 size={21} /></Go><Go className="icon" onClick={load.reload} aria-label="Refresh"><RefreshCw size={21} /></Go></header>
      <section className="love-hero"><img className="castle" src="/art/castle.webp" alt="" draggable="false" /><img className="two" src="/art/couple.webp" alt="" draggable="false" /><h1>CP Ranking</h1>
        <nav><button onClick={() => setSheet('rules')}>Rules</button><button onClick={() => setSheet('history')}>History</button></nav></section>
      <div className="love-time"><small>This week ends in</small>{d && <Countdown key={d.ends} to={d.ends} onEnd={load.reload} />}</div>
      <Loaded load={load}>{({ mine, received, sent, steps, claimed, prizes, days, past }) => { const now = d[period]; return <>
        <section className="top-one"><span className="ribbon">TOP 1</span>{best ? <><Duo c={best} place={1} size={66} /><b><Both c={best} /></b><p><span>{`Day ${best.days}`}</span><Love n={best.points} /></p></> : <><Heart className="beat" size={46} fill="currentColor" aria-hidden="true" /><p>No couple has points yet this week. One gift to your CP and this place is yours.</p></>}</section>
        {received.length > 0 && <><h2>Asked you</h2><div className="list">{received.map((x) => <UserRow key={x.id} user={x.user}><Go className="btn small" onClick={async () => { await answer(x.id, true)(); say('You’re CP now'); }}>Yes</Go><Go className="btn small ghost" onClick={answer(x.id, false)}>No</Go></UserRow>)}</div></>}
        <nav className="love-tabs">{TABS.map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setQ({ tab: id }, { replace: true })}>{l}</button>)}</nav>

        {tab === 'journey' && <>
          {mine ? <section className={`cp-hero ${mine.a.card || mine.b.card || ''}`}><Pair c={mine} size={88} /><b><Both c={mine} /></b><p><span>{`Day ${mine.days} together`}</span> <Love n={mine.points} /></p>
            <Go className="pill" onClick={async () => { if (confirm('End your CP? Your days and points will be lost.')) { await post('/cp/end'); await load.reload(); } }}>End CP</Go></section>
            : <section className="cp-hero"><Heart className="beat" size={54} fill="currentColor" aria-hidden="true" /><b>Find your CP</b><p>Pair up with one special friend. Gifts you send each other bring you to the castle.</p><Link className="btn" to="/search">Find someone to ask</Link></section>}
          {sent.length > 0 && <><h2>Waiting for an answer</h2><div className="list">{sent.map((x) => <UserRow key={x.id} user={x.user}><Go className="btn small ghost" onClick={answer(x.id, false)}>Cancel</Go></UserRow>)}</div></>}
          <ol className="path">{steps.map((s, i) => { const there = mine && mine.points >= s.at, got = claimed.includes(i), from = i ? steps[i - 1].at : 0, part = mine ? Math.min(1, Math.max(0, (mine.points - from) / (s.at - from))) : 0; return <li key={s.at} className={there ? 'there' : ''} style={{ '--part': part }}>
            <span className="stop">{there ? <Check size={20} /> : <Lock size={17} />}</span><div><p><Love n={s.at} /></p><Prize id={s.item} days={s.days} /><span className="amount coins"><Coins size={16} aria-hidden="true" />{fmt(s.coins)}</span>
              {got ? <span className="btn small ghost done">Collected</span> : <Go className="btn small" disabled={!there} onClick={async () => { setMe(await post('/cp/claim', { step: i })); play('win'); say('Yours now. Look in your bag'); await load.reload(); }}>{there ? 'Claim' : 'Locked'}</Go>}</div></li>; })}</ol>
          <p className="muted center">Each of you collects every step once. Coins are free play money for games.</p>
        </>}

        {tab === 'ranking' && <>
          <div className="seg" role="group" aria-label="Period">{[['week', 'Weekly'], ['month', 'Monthly']].map(([id, l]) => <button key={id} aria-pressed={id === period} onClick={() => setPeriod(id)}>{l}</button>)}</div>
          <section className="duo-stage">{[0, 1, 2].map((i) => { const c = now.top[i]; return <div key={i} className={`ds${i + 1}`}>{c ? <><Duo c={c} place={i + 1} size={i ? 46 : 68} /><b><Both c={c} /></b><Love n={c.points} /></> : <><Heart size={i ? 34 : 48} aria-hidden="true" /><b>Open spot</b></>}<span className="ribbon">TOP {i + 1}</span></div>; })}</section>
          {now.top.length > 3 && <ol className="list top-list">{now.top.slice(3).map((c, i) => <li key={c.id}><b className="rank">{i + 4}</b><div className="row cp-row"><Pair c={c} size={42} /><span><b><Both c={c} /></b><small>{`Day ${c.days}`}</small></span><Love n={c.points} /></div></li>)}</ol>}
          <div className="own-place"><b className="rank">{now.mine?.rank ?? '–'}</b>{mine ? <><Pair c={mine} size={38} /><span><b><Both c={mine} /></b></span><Love n={now.mine.points} /></> : <><Avatar user={me} size={42} /><Link to="/search" className="add" aria-label="Find someone to ask"><Plus size={22} /></Link><span><b>No CP yet</b></span></>}</div>
        </>}

        {tab === 'rewards' && <>{prizes.map((p, i) => <section key={p.coins} className={`win-box z${i + 1}`}><h2>Top {i + 1}</h2><div className="win-grid">
            <div><span className="pic"><Coins size={38} aria-hidden="true" /></span><b>{`${fmt(p.coins)} coins`}</b><small>Each of you</small></div><div><span className="pic"><Crown size={38} fill="currentColor" aria-hidden="true" /></span><b>{`VIP ${p.vip}`}</b><small>{`${days} days`}</small></div>
            {p.items.map((x) => <Prize key={x} id={x} days={days} />)}</div></section>)}
          <p className="muted center">Both of you get everything by itself when the week ends. Winners also get the Couple of the week medal.</p></>}

        {sheet === 'rules' && <Sheet title="Rules" onClose={() => setSheet('')}><ol className="rule-list"><li>Every diamond you two spend on gifts to each other is one point.</li><li>The week runs from Monday to Sunday, until midnight in India.</li><li>The three couples with the most points win the weekly rewards.</li><li>The love journey counts all your points since the day you became CP.</li><li>Free gifts and gifts from others don’t count. If you end your CP, your points are gone.</li></ol></Sheet>}
        {sheet === 'history' && <Sheet title="History" onClose={() => setSheet('')}><p className="muted">The top couples of the past 6 weeks</p>{past.length ? <ul className="list past-cp">{past.map((c) => <li key={c.from}><small>{date(c.from)} – {date(c.to)}</small><Duo c={c} place={1} size={44} /><b><Both c={c} /></b></li>)}</ul> : <p className="center">Nobody yet. This week’s winners will be the first.</p>}</Sheet>}
      </>; }}</Loaded>
    </main>
  );
}
const Duo = ({ c, place, size }) => <div className="pair duo"><Link to={`/u/${c.a.id}`} aria-label={c.a.name}><Framed user={c.a} place={place} size={size} /></Link><Heart className="beat" size={size * .46} fill="currentColor" aria-hidden="true" /><Link to={`/u/${c.b.id}`} aria-label={c.b.name}><Framed user={c.b} place={place} size={size} /></Link></div>;
function Prize({ id, days }) {
  const { me, config } = useApp(), x = config.economy.store.find((i) => i.id === id);
  return x ? <div><span className="pic">{x.look || x.kind !== 'vip' ? <Preview item={x} me={me} Avatar={Avatar} size={54} /> : <Gift />}</span>{x.kind !== 'plate' && <b>{x.name}</b>}<small>{days ? `${days} days` : 'For good'}</small></div> : null;
}
