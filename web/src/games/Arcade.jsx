// The page around a solo game: how to play, the week's best, the game itself, and the result.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, Trophy, X } from 'lucide-react';
import { post } from '../api.js';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Go, Loaded, Name, Page, fmt, useLoad } from '../ui.jsx';
import { play } from '../sfx.js';
import { setNight } from '../theme.js';
import { Slash } from './Slash.jsx';
import { Match } from './Match.jsx';
import { Cover, Drift } from './Look.jsx';

export const SOLO = {
  slash: { name: 'Fruit Slash', Board: Slash, how: ['Swipe through fruit before it falls', 'Three or more in one swipe is a combo', 'Star fruit is worth 50. Three storm clouds end the run'] },
  match: { name: 'Fruit Match', Board: Match, how: ['Swap two neighbours to line up three', 'Four in a line leaves a star fruit that clears its row and column', 'You have 24 moves. Chains score more'] },
};
export function Arcade({ type }) {
  const { me, setMe, config, refreshMe, say } = useApp(), g = SOLO[type], board = useLoad(`/arcade/${type}`), nav = useNavigate();
  const [run, setRun] = useState(null), [end, setEnd] = useState(null), [failed, setFailed] = useState(null);
  const playing = !!run;
  useEffect(() => { if (!playing) return; setNight(true); return () => setNight(false); }, [playing]);
  const extra = config.economy.boosts[type], boost = async (id) => { const r = await post('/arcade/boost', { id }); setMe(r.me); return r.boosts; };
  const start = async (heart) => {
    if (heart === true && me.diamonds < extra.price) throw new Error('Not enough diamonds');
    setEnd(null); setFailed(null);
    const r = await post('/arcade/start', { type });
    setRun({ ...r, boosts: heart === true ? await boost(r.id) : 0 });
  };
  const save = async (moves) => {
    setFailed(null);
    try { const r = await post('/arcade/finish', { id: run.id, moves }); setEnd(r); play('win'); board.reload(); if (r.coins) refreshMe().catch(() => {}); }
    catch (e) { say(e.message, 'error'); if (e.status) setRun(null); else setFailed(moves); }
  };
  if (run) return (
    <main className="arena" data-sfx="none">{type === 'match' && <Drift />}
      <g.Board key={run.id} seed={run.seed} best={board.data?.best || 0} extra={type === 'slash' ? run.boosts : 0} more={type === 'match' ? { left: extra.max - run.boosts, price: extra.price, buy: async () => { const boosts = await boost(run.id); setRun((x) => ({ ...x, boosts })); } } : undefined} onDone={save} onQuit={() => { if (confirm('Stop this game? The score won’t be saved.')) setRun(null); }} />
      {failed && <div className="result"><div><h2>Not saved yet</h2><p className="center">Check your internet, then try again.</p><Go onClick={() => save(failed)}>Save my score</Go><button className="btn quiet" onClick={() => setRun(null)}>Leave without saving</button></div></div>}
      {end && <div className="result" role="status"><div>
        <Cover id={type} /><h2>{end.record ? 'New best' : type === 'slash' && end.hearts === 0 ? 'Stormed out' : 'Nicely done'}</h2>
        <b className="final">{fmt(end.score)}</b><p className="center">{type === 'slash' ? `${end.fruit} fruit, best combo ${end.combo}` : end.record ? 'Your best run so far' : `Your best is ${fmt(end.best)}`}</p>
        {end.coins > 0 ? <Amount kind="coins" n={`+${end.coins}`} /> : end.full && <small>You have today’s free coins from solo games. Play on for the ranking.</small>}
        <Go onClick={() => start()}>Play again</Go><button className="btn quiet" onClick={() => { setRun(null); setEnd(null); }}>Done</button></div></div>}
    </main>
  );
  return (
    <Page title={g.name} back actions={<Amount kind="coins" n={me.coins} />}>
      <section className="solo-hero juicy"><Cover id={type} /><Go className="btn play-btn" onClick={() => start()}>Play</Go>{type === 'slash' && <Go className="btn extra-btn" onClick={() => start(true)}><Heart size={18} fill="currentColor" />Play with 4 hearts <Amount kind="diamonds" n={extra.price} /></Go>}{board.data?.best > 0 && <small><Trophy size={14} /> Your best {fmt(board.data.best)}</small>}</section>
      <ol className="how">{g.how.map((x, i) => <li key={x}><b>{i + 1}</b>{x}</li>)}</ol>
      <h2>Best of the last 7 days</h2>
      <Loaded load={board}>{(d) => <>{d.top.length ? <ol className="ranks">{d.top.map((x, i) => <li key={x.user.id}><span className={`rank r${i + 1}`}>{i + 1}</span><button className="row row-main" onClick={() => nav(`/u/${x.user.id}`)}><Avatar user={x.user} /><span><Name user={{ ...x.user, family: null }} /></span><b className="score">{fmt(x.score)}</b></button></li>)}</ol> : <p className="muted">No scores yet. Yours could be first.</p>}
        <p className="muted">Solo games are free and pay up to {d.daily} coins a day ({d.today} so far today).</p><p className="muted">Diamonds only buy more play. You can’t win diamonds, and extras don’t earn more coins.</p></>}</Loaded>
    </Page>
  );
}
export const Hud = ({ onQuit, label = 'Stop the game', children }) => <header className="hud"><button className="icon" onClick={onQuit} aria-label={label}>{label === 'Back' ? <ArrowLeft /> : <X />}</button>{children}</header>;
