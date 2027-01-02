// The leaderboards: rooms, gifters, receivers, coins bought, lucky boxes and games.
import { RoomIcon } from '../roomicon.jsx';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CircleHelp } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Loaded, Name, Sheet, Tabs, useBack, useLoad } from '../ui.jsx';
import { Countdown, Framed } from '../party.jsx';
import { photoUrl } from '../photo.js';
import { flag } from '../countries.js';
import { CAT } from './CreateRoom.jsx';

const BOARDS = [
  ['room', 'Room', 'Room leaderboard', 'Gifts received in the room', 'coins'], ['send', 'Send', 'Gifters leaderboard', 'Gifts you send to others', 'coins'], ['receive', 'Receive', 'Receivers leaderboard', 'Gifts you get from others', 'coins'],
  ['recharge', 'Recharge', 'Recharge leaderboard', 'Coins you buy', 'coins'], ['lucky', 'Lucky boxes', 'Lucky box leaderboard', 'Coins you give away in lucky boxes', 'coins'], ['games', 'Games', 'Games leaderboard', 'Games you win against others', 'wins'],
];
const PERIODS = [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']];
const at = (place) => <b className={`rank r${place}`}>{place}</b>;
const Hidden = () => <span className="stars-out" aria-label="Hidden">*****</span>;
const Cover = ({ room, size, place }) => <span className={`room-pic ${place ? `framed-card p${place}` : ''}`} style={{ '--s': `${size}px` }}><span className={`thumb cat-${room.category}`}><i><RoomIcon e={room.emoji} /></i>{room.photo && <img src={photoUrl(room.photo)} alt="" onError={(e) => e.currentTarget.remove()} />}</span>{place && <img className="edge" src={`/art/card${place}.webp`} alt="" draggable="false" />}</span>;
const Flag = ({ c }) => (c ? <i className="flag" translate="no">{flag(c)}</i> : null);

/** Gold in the middle, silver left and bronze right. */
function Podium({ list }) {
  return <section className="stage3">{[1, 0, 2].map((i) => { const x = list[i], big = !i; return x ? <Link key={i} className={`st${i + 1}`} to={x.room ? `/room/${x.room.id}` : `/u/${x.user.id}`}>
    {x.room ? <Cover room={x.room} size={big ? 92 : 72} place={i + 1} /> : <Framed user={x.user} size={big ? 84 : 64} place={i + 1} />}<i className="place" aria-label={`Number ${i + 1}`}>{i + 1}</i><b translate="no">{x.room?.title || x.user.name}</b><span><Flag c={(x.user || x.room.host).country} /><Hidden /></span></Link>
    : <div key={i} className={`st${i + 1} vacant`}><span className="framed" style={{ '--s': `${big ? 84 : 64}px` }}><span className="nobody">?</span><img src={`/art/ring${i + 1}.webp`} alt="" draggable="false" /></span><i className="place">{i + 1}</i><b>Open spot</b></div>; })}</section>;
}

export function Leaderboard() {
  const { me } = useApp(), back = useBack(), [q, setQ] = useSearchParams(), kind = BOARDS.some((b) => b[0] === q.get('kind')) ? q.get('kind') : 'room', [period, setPeriod] = useState('day'), [rules, setRules] = useState(false);
  const load = useLoad(`/top/${kind}/${period}`), [, , title, , cur] = BOARDS.find((b) => b[0] === kind), mine = load.data?.mine;
  return (
    <main className={`page topper k-${kind}`}>
      <header className="top"><button className="icon" onClick={back} aria-label="Back"><ArrowLeft /></button><div className="tab-scroll"><Tabs value={kind} onChange={(k) => { setQ({ kind: k }, { replace: true }); }} items={BOARDS.map(([id, l]) => [id, l])} /></div><button className="icon" onClick={() => setRules(true)} aria-label="Rules"><CircleHelp /></button></header>
      <section className="top-hero"><i className="rays" aria-hidden="true" /><img src="/art/guardian.webp" alt="" draggable="false" /><h1>{title}</h1><p>Glory · Honour · Legend</p></section>
      <div className="seg" role="group" aria-label="Period">{PERIODS.map(([id, l]) => <button key={id} aria-pressed={id === period} onClick={() => setPeriod(id)}>{l}</button>)}</div>
      <p className="ends"><span>Ends in</span>{load.data && <Countdown key={`${kind}${period}${load.data.ends}`} to={load.data.ends} onEnd={load.reload} />}</p>
      <Loaded load={load}>{({ list }) => <>
        <Podium list={list} />
        {list.length > 3 && <ol className="list top-list" start="4">{list.slice(3).map((x, i) => <li key={(x.user || x.room).id}>{at(i + 4)}{x.room
          ? <Link className="row" to={`/room/${x.room.id}`}><span className="row-main"><Cover room={x.room} size={48} /><span><span className="name"><b translate="no">{x.room.title}</b><Flag c={x.room.host.country} /></span><small>{CAT[x.room.category]} · <bdi>{x.room.host.name}</bdi></small></span></span><Hidden /></Link>
          : <Link className="row" to={`/u/${x.user.id}`}><span className="row-main"><Avatar user={x.user} /><span className="whose"><Name user={{ ...x.user, family: null }} /><small><Flag c={x.user.country} />{x.user.profession && ` ${x.user.profession}`}</small></span></span><Hidden /></Link>}</li>)}</ol>}
        {!list.length && <p className="muted center">Nobody is here yet. You could be the first.</p>}
      </>}</Loaded>
      {load.data && <div className="own-place"><b className="rank">{mine?.rank ?? '–'}</b><Avatar user={me} size={42} /><span><b translate="no">{me.name}</b><small>{mine ? 'Only you see your number' : kind === 'room' ? 'Your room isn’t on the list yet' : 'You aren’t on the list yet'}</small></span>{mine && (cur === 'wins' ? <b className="score">{mine.score}</b> : <Amount kind={cur} n={mine.score} />)}</div>}
      {rules && <Sheet title="Rules" onClose={() => setRules(false)}><dl className="rule-dl">{BOARDS.map(([id, l, , what]) => <div key={id}><dt>{l}</dt><dd>{what}</dd></div>)}</dl>
        <p className="muted">Each day, week and month starts at midnight in India, and weeks start on Monday. Nobody sees anyone else’s numbers. Locked rooms, gifts to yourself and free gifts don’t count. People who hide their SVIP level aren’t on the recharge list.</p></Sheet>}
    </main>
  );
}
