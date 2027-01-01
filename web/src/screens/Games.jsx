import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { SOLO } from '../games/Arcade.jsx';
import { play } from '../sfx.js';
import { Cover, Drift, Reel } from '../games/Look.jsx';
import { Hud } from '../games/Arcade.jsx';
import { Amount, Avatar, Go, Loaded, Page, Sheet, useBack, useLoad, fmt } from '../ui.jsx';

export const GAMES = {
  ludo: { name: 'Fruit Ludo', text: 'First to bring 2 fruits home wins', max: 4 },
  domino: { name: 'Fruit Dominoes', text: 'Match the ends, empty your hand first', max: 4 },
  cards: { name: 'Fruit Clash', text: 'Match fruit or symbol, last card wins', max: 4 },
  carrom: { name: 'Fruit Carrom', text: 'Pocket your six and the gold one', max: 2 },
  pool: { name: 'Fruit Pool', text: 'Seven fruits, then the golden one', max: 2 },
  climb: { name: 'Fruit Climb', text: 'Snakes and ladders to 100', max: 4 },
};
const SHORT = { slash: 'Swipe, slice, combo', match: 'Swap and pop', spin: 'Three alike pays the most' };
export function NewGame({ type, inRoom = false }) {
  const { me, config, emit, setGame } = useApp(), nav = useNavigate();
  const [f, setF] = useState({ type: type || 'ludo', size: 2, stake: 0 }), max = GAMES[f.type].max;
  const go = (practice) => async () => { setGame(null); await emit('game:create', { ...f, practice, inRoom }); nav('/play'); };
  return <>
    {!type && <div className="chips">{Object.entries(GAMES).map(([id, g]) => <button key={id} aria-pressed={f.type === id} onClick={() => setF({ ...f, type: id, size: Math.min(f.size, g.max) })}>{g.name}</button>)}</div>}
    <div className="pick-cover juicy"><Cover id={f.type} /></div><p>{GAMES[f.type].text}</p>
    <fieldset><legend>Players</legend><div className="chips">{[2, 3, 4].filter((n) => n <= max).map((n) => <button key={n} aria-pressed={f.size === n} onClick={() => setF({ ...f, size: n })}>{n}</button>)}</div></fieldset>
    <fieldset><legend>Each player puts in</legend><div className="chips">{config.economy.stakes.map((n) => <button key={n} disabled={n > me.coins} aria-pressed={f.stake === n} onClick={() => setF({ ...f, stake: n })}>{n ? <Amount kind="coins" n={n} /> : 'Free'}</button>)}</div></fieldset>
    <Go onClick={go(false)}>Open table</Go>
    <Go className="btn ghost" onClick={go(true)}>Practise with bots</Go>
  </>;
}
export function Games() {
  const { me, refreshMe, emit, gamesTick, say } = useApp(), nav = useNavigate();
  const [pick, setPick] = useState(null), tables = useLoad('/games', [gamesTick]), [only, setOnly] = useState('');
  return (
    <Page title="Games" actions={<Link className="coin-pill" to="/tasks" aria-label="Get more free coins"><Avatar user={me} size={30} /><Amount kind="coins" n={me.coins} /><i><Plus size={15} strokeWidth={3} /></i></Link>}>
      {me.dailyReady && <div className="banner"><img src="/art/i_coins.webp" alt="" /><span><b>Your daily coins are ready</b><small>{`${me.dailyCoins} free coins for games today`}</small></span><Go onClick={async () => { await post('/me/daily'); await refreshMe(); play('coin'); say('Coins added'); }}>Claim</Go></div>}
      {me.gameOfDay && <div className="today-game"><img src="/art/i_dice.webp" alt="" /><span><small>Game of the day</small><b>{me.gameOfDay.name}</b><small>{`Finish it for ${me.gameOfDay.coins} extra coins`}</small></span><Go className="btn small" onClick={() => (GAMES[me.gameOfDay.id] ? setPick(me.gameOfDay.id) : nav(me.gameOfDay.to))}>Play</Go></div>}
      <header className="series"><div><h2>Fruit Party</h2><p>One series, nine games</p></div><Drift /></header>
      <div className="game-grid two">{['ludo', 'carrom'].map((id) => <button key={id} className="game-card juicy" onClick={() => setPick(id)}><Cover id={id} /><b>{GAMES[id].name}</b><small>{GAMES[id].text}</small></button>)}</div>
      <div className="game-grid three">{Object.entries(GAMES).filter(([id]) => id !== 'ludo' && id !== 'carrom').map(([id, x]) => <button key={id} className="game-card juicy" onClick={() => setPick(id)}><Cover id={id} /><b>{x.name}</b></button>)}
        {Object.entries({ ...SOLO, spin: { name: 'Fruit Spin' } }).map(([id, x]) => <Link key={id} className="game-card juicy" to={`/games/${id}`}><Cover id={id} /><b>{x.name}</b><small>{SHORT[id]}</small></Link>)}</div>
      <div className="split"><h2>Game rooms</h2><button className="btn small" onClick={() => setPick(only || 'ludo')}>Start a game</button></div>
      <div className="chips tab-chips">{[['', 'All'], ...Object.entries(GAMES).map(([id, x]) => [id, x.name])].map(([id, l]) => <button key={id} aria-pressed={only === id} onClick={() => setOnly(id)}>{l}</button>)}</div>
      <Loaded load={tables}>{(all) => { const list = all.filter((t) => !only || t.type === only); return list.length ? <div className="list">{list.map((t) => (
        <div className="row" key={t.id}><span className="row-main"><span className="mini-cover juicy"><Cover id={t.type} /></span><span><b>{GAMES[t.type].name}</b><small>{t.players[0].name}, {t.players.length} of {t.size} players</small></span></span>
          <Go className="btn small" onClick={async () => { await emit('game:join', { id: t.id }); nav('/play'); }}>{t.stake ? <>Join <Amount kind="coins" n={t.stake} /></> : 'Join free'}</Go></div>))}</div>
        : <p className="muted">No one is waiting right now. Start a game and friends can join.</p>; }}</Loaded>
      {pick && <Sheet title={GAMES[pick].name} onClose={() => setPick(null)}><NewGame type={pick} /></Sheet>}
    </Page>
  );
}
export function Spin() {
  const { me, setMe, config } = useApp(), { symbols, triple, pair, bets } = config.spin;
  const [bet, setBet] = useState(bets[0]), [reels, setReels] = useState(['🍒', '⭐', '7️⃣']), [rolling, setRolling] = useState(false), [won, setWon] = useState(false), [msg, setMsg] = useState('Pick a bet and spin');
  const back = useBack();
  return (
    <main className="arena scroll"><Drift />
      <Hud onQuit={back} label="Back"><b className="hud-title">Fruit Spin</b><span className="hud-coins"><Amount kind="coins" n={me.coins} /></span></Hud>
      <div className="arena-body spin-body">
        <div className={`slots ${rolling ? 'rolling' : ''} ${won ? 'won' : ''}`}><div className="lights">{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
          <div className="windows">{reels.map((s, i) => <div key={i}>{rolling ? <span className="strip" style={{ '--i': i }}>{[...symbols, ...symbols].map((x, k) => <i key={k}><Reel s={x} /></i>)}</span> : <i><Reel s={s} /></i>}</div>)}</div></div>
        <p className="slot-msg" role="status">{msg}</p>
        <div className="chips center">{bets.map((b) => <button key={b} aria-pressed={b === bet} disabled={rolling} onClick={() => setBet(b)}>{fmt(b)}</button>)}</div>
        <Go className="btn play-btn" data-sfx="none" disabled={me.coins < bet} onClick={async () => {
          setRolling(true); setWon(false); setMsg('…'); play('reel');
          try {
            const [r] = await Promise.all([post('/games/spin', { bet }), new Promise((ok) => setTimeout(ok, 900))]);
            setReels(r.reels); setWon(r.win > 0); play(r.win ? 'win' : 'no'); setMsg(r.win ? `You won ${fmt(r.win)} coins` : 'No match this time'); setMe((m) => ({ ...m, coins: r.coins }));
          } catch (e) { setMsg(''); throw e; } finally { setRolling(false); }
        }}>{me.coins < bet ? 'Not enough coins' : 'Spin'}</Go>
        <table><thead><tr><th>Match</th><th>Two</th><th>Three</th></tr></thead><tbody>{symbols.map((s, i) => <tr key={s}><td><Reel s={s} /></td><td>×{pair[i]}</td><td>×{triple[i]}</td></tr>)}</tbody></table>
        <p className="muted">Coins are free play money. They can’t be bought, sent or cashed out.</p>
      </div>
    </main>
  );
}
