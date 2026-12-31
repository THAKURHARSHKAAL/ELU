import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { play } from '../sfx.js';
import { setNight } from '../theme.js';
import { Cover, Drift, Fruit, SEAT_FRUIT } from './Look.jsx';
import { Hud } from './Arcade.jsx';
import { Amount, Avatar, Empty, Go, Page, fmt } from '../ui.jsx';
import { GAMES } from '../screens/Games.jsx';
import { Ludo } from './Ludo.jsx';
import { Domino } from './Domino.jsx';
import { Cards } from './Cards.jsx';

const BOARD = { ludo: Ludo, domino: Domino, cards: Cards };
function Timer({ endsAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  return <b className="secs">{Math.max(0, Math.ceil((endsAt - now) / 1000))}s</b>;
}
export function Play() {
  const { me, game: g, emit, setGame, room, attempt } = useApp(), nav = useNavigate();
  const out = () => { setGame(null); nav(room ? `/room/${room.state.id}` : '/games', { replace: true }); };
  const status = g?.status, myTurn = status === 'playing' && g.game.seats[g.game.turn].id === me.id;
  useEffect(() => { setNight(true); return () => setNight(false); }, []);
  useEffect(() => { if (myTurn) play('turn'); }, [myTurn]);
  useEffect(() => { if (status === 'done') play(g.result?.winners.includes(me.id) ? 'win' : 'lose'); }, [status]); // eslint-disable-line
  if (!g) return <Page title="Game" back><Empty title="No game running"><p>Open a table or join one.</p><button className="btn" onClick={() => nav('/games', { replace: true })}>See games</button></Empty></Page>;
  const leave = async () => {
    if (g.status === 'playing' && !confirm(g.stake ? `Leave and lose your ${g.stake} coins?` : 'Leave this game?')) return;
    await emit('game:leave', { id: g.id }); out();
  };
  const info = Object.fromEntries(g.players.map((p) => [p.id, p]));
  const table = (body, extra) => <main className="arena scroll" data-sfx="none"><Drift /><Hud onQuit={() => attempt(leave)} label="Leave"><b className="hud-title">{GAMES[g.type].name}</b>{g.stake > 0 && <span className="hud-coins"><Amount kind="coins" n={g.stake} /></span>}</Hud><div className="arena-body">{body}</div>{extra}</main>;
  if (g.status === 'waiting') return table(<div className="waiting"><Cover id={g.type} /><h2>Waiting for players</h2><p>{g.players.length} of {g.size} are here. The game starts when the table is full.</p>
    <div className="to">{g.players.map((p) => <span key={p.id}><Avatar user={p} size={52} /><small translate="no">{p.name}</small></span>)}</div></div>);
  const s = g.game, turnId = s.seats[s.turn].id, mine = turnId === me.id && g.status === 'playing', Board = BOARD[g.type];
  const act = (action) => attempt(() => emit('game:act', { id: g.id, action }));
  const won = g.result?.winners.includes(me.id);
  return table(<>
    <div className="players">{s.seats.map((x) => <div key={x.id} className={`${x.id === turnId && g.status === 'playing' ? 'turn' : ''} ${x.out ? 'gone' : ''} ${x.color !== undefined ? `c${x.color}` : ''}`}>
      <Avatar user={info[x.id]} size={42} />{x.color !== undefined && <Fruit kind={SEAT_FRUIT[x.color]} part={x.color ? 'whole' : 'cut'} className="seat-fruit" />}<small>{x.id === me.id ? 'You' : <bdi>{info[x.id].name}</bdi>}</small>
      {x.count !== undefined && <em aria-label={`${x.count} left`}>{x.count}</em>}{x.id === turnId && g.status === 'playing' && !info[x.id].bot && <Timer endsAt={g.endsAt} />}</div>)}</div>
    <Board s={s} me={me} mine={mine} act={act} info={info} />
  </>, g.status === 'done' && <div className="result" role="status"><div><Avatar user={info[g.result?.winners[0]] || me} size={104} />
    <h2>{won ? (g.result.winners.length > 1 ? 'It’s a draw' : 'You won') : `${g.result.winners.map((w) => info[w].name).join(', ')} won`}</h2>
    {won && g.result.share > 0 && <p><Amount kind="coins" n={`+${fmt(g.result.share)}`} /></p>}<button className="btn" onClick={out}>Done</button></div></div>);
}
