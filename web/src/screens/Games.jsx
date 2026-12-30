import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { SOLO } from '../games/Arcade.jsx';
import { Amount, Go, Loaded, Page, Sheet, useLoad, fmt } from '../ui.jsx';

const Domino = () => <svg width="1em" height="1em" viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(24 24 24)"><rect x="13" y="3" width="22" height="43" rx="5" fill="#b9c9cc" /><rect x="13" y="2" width="22" height="41" rx="5" fill="#fffdf5" /><path d="M16 22.500h16" stroke="#c3d0d1" strokeWidth="1.600" />{[[19, 8, '#e5679c'], [24, 12.5, '#e5679c'], [29, 17, '#e5679c'], [19, 28, '#0f6fa8'], [29, 28, '#0f6fa8'], [24, 32.5, '#0f6fa8'], [19, 37, '#0f6fa8'], [29, 37, '#0f6fa8']].map(([x, y, c]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.300" fill={c} />)}</g></svg>;
export const GAMES = {
  ludo: { name: 'Ludo', icon: '🎲', text: 'First to bring 2 tokens home wins', max: 4 },
  domino: { name: 'Dominoes', icon: <Domino />, text: 'Match the ends, empty your hand first', max: 4 },
  cards: { name: 'Color Clash', icon: '🃏', text: 'Match colour or symbol, last card wins', max: 4 },
};
export function NewGame({ type, inRoom = false }) {
  const { me, config, emit, setGame } = useApp(), nav = useNavigate();
  const [f, setF] = useState({ type: type || 'ludo', size: 2, stake: 0 });
  const go = (practice) => async () => { setGame(null); await emit('game:create', { ...f, practice, inRoom }); nav('/play'); };
  return <>
    {!type && <div className="chips">{Object.entries(GAMES).map(([id, g]) => <button key={id} aria-pressed={f.type === id} onClick={() => setF({ ...f, type: id })}>{g.name}</button>)}</div>}
    <p>{GAMES[f.type].text}.</p>
    <fieldset><legend>Players</legend><div className="chips">{[2, 3, 4].map((n) => <button key={n} aria-pressed={f.size === n} onClick={() => setF({ ...f, size: n })}>{n}</button>)}</div></fieldset>
    <fieldset><legend>Each player puts in</legend><div className="chips">{config.economy.stakes.map((n) => <button key={n} disabled={n > me.coins} aria-pressed={f.stake === n} onClick={() => setF({ ...f, stake: n })}>{n ? <Amount kind="coins" n={n} /> : 'Free'}</button>)}</div></fieldset>
    <Go onClick={go(false)}>Open table</Go>
    <Go className="btn ghost" onClick={go(true)}>Practise with bots</Go>
  </>;
}
export function Games() {
  const { me, refreshMe, emit, gamesTick, say } = useApp(), nav = useNavigate();
  const [pick, setPick] = useState(null), tables = useLoad('/games', [gamesTick]);
  return (
    <Page title="Games" actions={<Amount kind="coins" n={me.coins} />}>
      {me.dailyReady && <div className="banner"><span><b>Your daily coins are ready</b><small>Coins are free and only for games</small></span><Go onClick={async () => { await post('/me/daily'); await refreshMe(); say('Coins added'); }}>Claim</Go></div>}
      <div className="solo-row">{Object.entries(SOLO).map(([id, g]) => <Link key={id} className={`solo a-${id}`} to={`/games/${id}`}><img src={g.art} alt="" /><span><b>{g.name}</b><small>{{ slash: 'Swipe, slice, combo', match: 'Swap and pop' }[id]}</small></span></Link>)}</div>
      <h2>Play with friends</h2>
      <div className="game-grid">
        {Object.entries(GAMES).map(([id, g]) => <button key={id} className={`game-card g-${id}`} onClick={() => setPick(id)}><span>{g.icon}</span><b>{g.name}</b><small>{g.text}</small></button>)}
        <Link className="game-card g-spin" to="/games/spin"><span>🎰</span><b>Lucky Spin</b><small>Three in a row pays the most</small></Link>
      </div>
      <h2>Open tables</h2>
      <Loaded load={tables}>{(list) => list.length ? <div className="list">{list.map((t) => (
        <div className="row" key={t.id}><span className="row-main"><i className="big">{GAMES[t.type].icon}</i><span><b>{GAMES[t.type].name}</b><small>{t.players[0].name}, {t.players.length} of {t.size} players</small></span></span>
          <Go className="btn small" onClick={async () => { await emit('game:join', { id: t.id }); nav('/play'); }}>{t.stake ? <>Join <Amount kind="coins" n={t.stake} /></> : 'Join free'}</Go></div>))}</div>
        : <p className="muted">No one is waiting right now. Open a table above and friends can join.</p>}</Loaded>
      {pick && <Sheet title={GAMES[pick].name} onClose={() => setPick(null)}><NewGame type={pick} /></Sheet>}
    </Page>
  );
}
export function Spin() {
  const { me, setMe, config } = useApp(), { symbols, triple, pair, bets } = config.spin;
  const [bet, setBet] = useState(bets[0]), [reels, setReels] = useState(['🍒', '⭐', '7️⃣']), [rolling, setRolling] = useState(false), [msg, setMsg] = useState('Pick a bet and spin');
  return (
    <Page title="Lucky Spin" back actions={<Amount kind="coins" n={me.coins} />}>
      <div className={`slots ${rolling ? 'rolling' : ''}`}>{reels.map((s, i) => <div key={i}>{rolling ? <span className="strip">{[...symbols, ...symbols].map((x, k) => <i key={k}>{x}</i>)}</span> : <i>{s}</i>}</div>)}</div>
      <p className="slot-msg" role="status">{msg}</p>
      <div className="chips center">{bets.map((b) => <button key={b} aria-pressed={b === bet} disabled={rolling} onClick={() => setBet(b)}>{fmt(b)}</button>)}</div>
      <Go disabled={me.coins < bet} onClick={async () => {
        setRolling(true); setMsg('…');
        try {
          const [r] = await Promise.all([post('/games/spin', { bet }), new Promise((ok) => setTimeout(ok, 900))]);
          setReels(r.reels); setMsg(r.win ? `You won ${fmt(r.win)} coins` : 'No match this time'); setMe((m) => ({ ...m, coins: r.coins }));
        } catch (e) { setMsg(''); throw e; } finally { setRolling(false); }
      }}>{me.coins < bet ? 'Not enough coins' : 'Spin'}</Go>
      <table><thead><tr><th>Match</th><th>Two</th><th>Three</th></tr></thead><tbody>{symbols.map((s, i) => <tr key={s}><td>{s}</td><td>×{pair[i]}</td><td>×{triple[i]}</td></tr>)}</tbody></table>
      <p className="muted">Coins are free play money. They can’t be bought, sent or cashed out.</p>
    </Page>
  );
}
