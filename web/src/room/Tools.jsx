// The room's menu and everything it opens: emojis, sounds, seats, wallpapers, lucky boxes, the wheel and the people lists.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Armchair, Check, Clapperboard, Crown, Gift, Hand, ImagePlus, KeyRound, Music2, Settings, ShieldCheck, ShieldX, Sparkles, Swords, UserPlus, Volume2, VolumeX, Wallpaper, Heart, AudioLines } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Name, Sheet, fmt } from '../ui.jsx';
import { SeatArt, wallUrl } from '../looks.jsx';
import { mediaUrl, uploadMedia } from '../media.js';
import { mine } from '../screens/Store.jsx';
import { play } from '../sfx.js';
import { EMOJIS, SOUNDS } from '../../../server/src/reactions.js';

const Tile = ({ icon: Icon, label, color, on, off, onClick }) => <Go className="mtile" aria-pressed={on} disabled={off} onClick={onClick}><i style={{ '--c': color }}><Icon size={25} /></i>{label}</Go>;
export function MenuSheet({ r, boss, host, seated, open, onClose, onInvite }) {
  const { config, emit, audio, setDeaf, fx, setFx } = useApp(), talk = boss || seated, go = (x) => () => open(x);
  return <Sheet title="Room menu" onClose={onClose}>
    <h3>Atmosphere</h3>
    <div className="tiles">
      <Tile icon={Gift} color="#ff9a2e" label="Lucky box" onClick={go({ box: true })} />
      <Tile icon={Swords} color="#e5486f" label="PK battle" off={!boss} on={!!r.pk} onClick={async () => { await emit('room:pk', { start: !r.pk }); onClose(); }} />
      <Tile icon={Clapperboard} color="#d3203f" label="Video" off={!talk && !r.video} on={!!r.video} onClick={async () => { if (!r.video) await emit('room:video', { do: 'open' }); onClose(); }} />
      <Tile icon={Crown} color="#c98a00" label="Super Player" off={!boss && !r.wheel} onClick={async () => { if (!r.wheel) await emit('room:wheel', { do: 'open' }); open({ wheel: true }); }} />
      <Tile icon={Music2} color="#2a9fd6" label="Music" onClick={go({ music: true })} />
      <Tile icon={AudioLines} color="#7a4fd0" label="Sound effects" off={!talk} onClick={go({ sounds: true })} />
      <Tile icon={Armchair} color="#2fa58c" label="Room style" off={!boss} onClick={go({ look: true })} />
      <Tile icon={Wallpaper} color="#4a6be0" label="Wallpaper" off={!host} onClick={go({ wall: true })} />
    </div>
    <h3>Manage</h3>
    <div className="tiles">
      <Tile icon={Hand} color="#57829a" label={r.mic === 'ask' ? 'Ask for a seat' : 'Free seats'} off={!boss} on={r.mic === 'ask'} onClick={() => emit('room:look', { mic: r.mic === 'ask' ? '' : 'ask' })} />
      {config.voice && <Tile icon={audio.deaf ? VolumeX : Volume2} color="#57829a" label={audio.deaf ? 'Sound off' : 'Sound on'} on={!audio.deaf} onClick={() => setDeaf(!audio.deaf)} />}
      <Tile icon={Sparkles} color="#57829a" label={fx ? 'Effects on' : 'Effects off'} on={fx} onClick={() => setFx(!fx)} />
      <Tile icon={UserPlus} color="#57829a" label="Invite" onClick={onInvite} />
      {host && <Tile icon={KeyRound} color="#57829a" label={r.locked ? 'Locked' : 'Room lock'} on={r.locked} onClick={go({ settings: 'lock' })} />}
      {boss && <Tile icon={ShieldCheck} color="#57829a" label="Admins" onClick={go({ info: 'admins' })} />}
      {boss && <Tile icon={ShieldX} color="#57829a" label="Block list" onClick={go({ bans: true })} />}
      {boss && <Tile icon={Heart} color="#57829a" label="Reset hearts" onClick={async () => { if (confirm('Set every seat’s hearts back to zero?')) await emit('room:hearts'); }} />}
      {host && <Tile icon={Settings} color="#57829a" label="Settings" onClick={go({ settings: true })} />}
    </div>
    {!boss && <p className="muted">{seated ? 'The grey ones are for the host and room admins.' : 'The grey ones are for the host, room admins and people on seats.'}</p>}
  </Sheet>;
}

const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
export const EmojiPic = ({ e, result }) => (e.id === 'dice' && result >= 0 && result !== null ? <span className="e-die">{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[result].includes(i) ? 'on' : ''} />)}</span> : e.pic.startsWith('/') ? <img src={e.pic} alt="" /> : <span>{result !== null && result !== undefined ? e.results[result] : e.pic}</span>);
export function EmojiSheet({ onClose }) {
  const { emit } = useApp();
  return <Sheet title="Emojis" onClose={onClose}><div className="emojis">{EMOJIS.map((e) => <Go key={e.id} className="emo" data-sfx="none" aria-label={e.id} onClick={async () => { await emit('room:emoji', { id: e.id }); onClose(); }}><EmojiPic e={e} />{e.results && <Sparkles size={13} />}</Go>)}</div>
    <p className="muted">It jumps up over your seat. Dice, hand, coin and number land on something random.</p></Sheet>;
}
export function SoundSheet({ onClose }) {
  const { emit, fx, say } = useApp();
  return <Sheet title="Sound effects" onClose={onClose}><p>Everyone in the room hears it.</p><div className="music-grid">{SOUNDS.map((x, i) => <Go key={x.id} data-sfx="none" className={`mu-s${i % 5}`} onClick={async () => { await emit('room:sound', { id: x.id }); if (!fx) say('Effects are off on your phone, so you don’t hear it'); }}><i>{x.icon}</i><b>{x.name}</b></Go>)}</div></Sheet>;
}

const LAYOUTS = [5, 6, 9, 10, 11, 12, 15];
/** Which seats go on the first row alone, and how many fit in the others. */
export const gridOf = (n) => ({ 5: [1, 4], 6: [1, 5], 9: [1, 4], 10: [0, 5], 11: [1, 5], 12: [0, 4], 15: [0, 5] })[n] || [1, 4];
const Mini = ({ n }) => { const [top, cols] = gridOf(n); return <span className="mini-seats" style={{ '--n': cols }} aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i === 0 && top ? 'first' : ''} />)}</span>; };
export function LookSheet({ r, host, onClose }) {
  const { me, emit, config } = useApp(), nav = useNavigate(), skins = config.economy.store.filter((x) => x.kind === 'seat' && (!x.off || mine(me, x)));
  return <Sheet title="Room style" onClose={onClose}>
    <h3>How many seats</h3>
    <div className="layouts">{LAYOUTS.map((n) => <Go key={n} aria-pressed={r.seats.length === n} onClick={() => emit('room:look', { seats: n })}><Mini n={n} /><b>{n} seats</b></Go>)}</div>
    {host && <><h3>Seat style</h3>
      <div className="walls seats-pick"><Go aria-pressed={!r.skin} onClick={() => emit('room:look', { skin: '' })}><span className="seat-preview" style={{ '--w': '66px' }}><i className="chair" /></span><b>Simple</b><small>Free</small></Go>
        {skins.map((x) => { const have = mine(me, x); return <Go key={x.id} aria-pressed={r.skin === x.id} onClick={() => (have ? emit('room:look', { skin: x.id }) : nav('/store?tab=seat'))}><span className={`seat-preview sk-${x.id}`} style={{ '--w': '66px' }}><SeatArt id={x.id} /></span><b>{x.name}</b>
          <small>{r.skin === x.id ? 'In use' : have ? 'Use' : x.plans ? <Amount kind="diamonds" n={x.plans[0].price} size={12} /> : `VIP ${x.vip}`}</small></Go>; })}</div></>}
  </Sheet>;
}
export function WallSheet({ r, theme, onClose }) {
  const { me, emit, config, say } = useApp(), nav = useNavigate(), [tab, setTab] = useState('shop'), [big, setBig] = useState(null), [busy, setBusy] = useState(false);
  const list = config.economy.store.filter((x) => x.kind === 'wall' && (tab === 'mine' ? mine(me, x) : !x.off || mine(me, x))), own = r.wall.startsWith('m:');
  const { attempt } = useApp(), use = async (wall) => { await emit('room:look', { wall }); setBig(null); say('Wallpaper changed'); };
  const upload = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setBusy(true); await attempt(async () => { const m = await uploadMedia(f); await use(`m:${m.id}`); }); setBusy(false); };
  return <Sheet title="Wallpaper" onClose={onClose}>
    <div className="big-tabs">{[['shop', 'Shop'], ['mine', 'Mine'], ['color', 'Colours']].map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
    {tab === 'color' ? <>{r.wall && <p className="notice">A wallpaper covers the colours. Take it off to see them.</p>}{theme}{r.wall && <Go className="btn ghost" onClick={() => use('')}>Take the wallpaper off</Go>}</> : <div className="walls">
      {tab === 'mine' && <label className="wall-add" aria-busy={busy}>{own ? <img src={mediaUrl(r.wall.slice(2))} alt="" /> : <ImagePlus size={28} />}<b>{busy ? 'Uploading…' : own ? 'Change my photo' : 'My own photo'}</b><small>{own ? 'In use' : 'Free'}</small><input type="file" accept="image/*" disabled={busy} onChange={upload} /></label>}
      {list.map((x) => { const have = mine(me, x); return <button key={x.id} aria-pressed={r.wall === x.id} onClick={() => setBig(x)}><img src={wallUrl(x.id)} alt="" loading="lazy" /><b>{x.name}</b><small>{r.wall === x.id ? 'In use' : have ? (have.until ? <>{Math.ceil((have.until - Date.now()) / 864e5)} days left</> : have.vip ? 'With your VIP' : 'Yours') : x.plans ? <Amount kind="diamonds" n={x.plans[0].price} size={12} /> : `VIP ${x.vip}`}</small></button>; })}
    </div>}
    {big && <WallView x={big} r={r} have={mine(me, big)} use={use} shop={() => nav('/store?tab=wall')} onClose={() => setBig(null)} />}
  </Sheet>;
}
const WallView = ({ x, r, have, use, shop, onClose }) => <div className="wall-view" role="dialog" aria-label={x.name}><img src={wallUrl(x.id)} alt="" /><button className="icon" aria-label="Close" onClick={onClose}>✕</button><span className="fake-seats" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>
  <div><b>{x.name}</b>{r.wall === x.id ? <Go className="btn ghost" onClick={() => use('')}>Take it off</Go> : have ? <Go onClick={() => use(x.id)}>Use</Go> : <button className="btn" onClick={shop}>Get it in the store</button>}</div></div>;

/** People the host blocked from this room. */
export function BansSheet({ onClose }) {
  const { emit } = useApp(), [list, setList] = useState(null), load = () => emit('room:bans').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []); // eslint-disable-line
  return <Sheet title="Block list" onClose={onClose}>{list?.length ? <div className="list">{list.map((u) => <div className="row" key={u.id}><span className="row-main"><Avatar user={u} size={42} /><span><Name user={{ ...u, family: null }} /><small>ID {u.eluId}</small></span></span><Go className="btn small ghost" onClick={async () => { await emit('room:ban', { userId: u.id, on: false }); await load(); }}>Unblock</Go></div>)}</div>
    : list && <Empty title="No one is blocked"><p>Tap a person in the room, then Block from this room. They can’t come back until you unblock them.</p></Empty>}</Sheet>;
}
/** People waiting for a seat. */
export function AsksSheet({ r, byId, onClose }) {
  const { emit } = useApp(), list = r.asks.map((x) => byId[x]).filter(Boolean);
  return <Sheet title="Waiting for a seat" onClose={onClose}>{list.length ? <div className="list">{list.map((u) => <div className="row" key={u.id}><span className="row-main"><Avatar user={u} size={42} /><Name user={{ ...u, family: null }} /></span><Go className="btn small ghost" onClick={() => emit('room:answer', { userId: u.id, yes: false })}>No</Go><Go className="btn small" onClick={() => emit('room:answer', { userId: u.id, yes: true })}>Seat</Go></div>)}</div> : <Empty title="Nobody is waiting"><p>When someone asks for a seat, you see it here.</p></Empty>}</Sheet>;
}

// ---- Lucky box ----
export function useNow(ms = 500) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]); return Date.now(); }
export const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const BoxArt = ({ open }) => <svg className={`box-art ${open ? 'open' : ''}`} viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="92" rx="34" ry="6" fill="#000" opacity=".25" /><g><rect x="16" y="46" width="68" height="44" rx="9" fill="#e23a55" /><rect x="16" y="46" width="68" height="12" fill="#a81c38" opacity=".5" /><rect x="42" y="46" width="16" height="44" fill="#ffd34f" /></g><g className="lid"><rect x="11" y="30" width="78" height="21" rx="8" fill="#ff5a73" /><rect x="42" y="30" width="16" height="21" fill="#ffe27a" /><path d="M50 30C34 32 22 24 28 14s20 2 22 16c2-14 16-26 22-16s-6 18-22 16" fill="none" stroke="#ffd34f" strokeWidth="7" strokeLinejoin="round" /></g></svg>;
export function BoxSheet({ r, onClose }) {
  const { me, emit, config, say } = useApp(), e = config.economy.box, [f, setF] = useState({ total: 100, parts: 5, wait: 0, world: false }), put = (k, v) => setF({ ...f, [k]: v });
  const Pick = ({ k, list, show }) => <div className="chips">{list.map((v) => <button key={v} aria-pressed={f[k] === v} onClick={() => put(k, v)}>{show(v)}</button>)}</div>;
  return <Sheet title="Lucky box" onClose={onClose}>
    <div className="box-top"><BoxArt /><p>Give diamonds to the room. The first people to open the box share them by luck. They don’t pay anything.</p></div>
    <div className="big-tabs"><button aria-pressed={!f.world} onClick={() => put('world', false)}>This room</button><button aria-pressed={f.world} disabled={r.locked} onClick={() => setF({ ...f, world: true, total: Math.max(f.total, e.worldFrom) })}>Everyone on ELU</button></div>
    {f.world && <p className="muted">People in other rooms see it and can come over. From {fmt(e.worldFrom)} diamonds.</p>}
    <fieldset><legend>Diamonds</legend><Pick k="total" list={e.amounts.filter((x) => !f.world || x >= e.worldFrom)} show={(v) => <Amount kind="diamonds" n={v} size={15} />} /></fieldset>
    <fieldset><legend>How many people</legend><Pick k="parts" list={e.parts} show={(v) => v} /></fieldset>
    <fieldset><legend>Opens</legend><Pick k="wait" list={e.waits} show={(v) => (v ? `In ${v / 60} min` : 'Now')} /></fieldset>
    <p className="muted">What nobody takes in 2 minutes comes back to you.</p>
    <div className="split"><span>You have <Amount kind="diamonds" n={me.diamonds} /></span>{me.diamonds < f.total ? <Link className="btn" to="/wallet">Get diamonds</Link> : <Go onClick={async () => { await emit('room:box', f); play('gift'); say('Your lucky box is in the room'); onClose(); }}>Send for {fmt(f.total)}</Go>}</div>
  </Sheet>;
}
/** One box: waiting, ready to open, or who got what. */
export function BoxOpen({ box, clock, onClose }) {
  const { me, emit } = useApp(), now = useNow(250) + clock, [res, setRes] = useState(null), wait = box ? box.opensAt - now : 0;
  return <Sheet title="Lucky box" onClose={onClose}><div className={`box-open ${res ? 'done' : ''}`}><BoxArt open={!!res} />
    {res ? <><h2>{res.mine ? `You got ${fmt(res.mine)} diamonds` : 'Too late this time'}</h2><div className="list">{[...res.results].sort((a, b) => b.n - a.n).map((x) => <div className="row" key={x.user.id}><span className="row-main"><Avatar user={x.user} size={36} /><Name user={{ ...x.user, family: null }} /></span><Amount kind="diamonds" n={x.n} /></div>)}</div></>
      : !box ? <h2>This lucky box is empty now</h2>
        : <><p><bdi>{box.from.name}</bdi> <Amount kind="diamonds" n={box.total} /></p><small>{box.left} of {box.parts} parts left</small>{box.from.id === me.id ? <p className="notice">This box is for the others in the room</p> : wait > 0 ? <button className="btn" disabled>Opens in {mmss(wait)}</button> : <Go className="btn open-it" data-sfx="none" onClick={async () => { const x = await emit('room:box:take', { id: box.id }); setRes(x); play(x.mine ? 'coin' : 'no'); }}>Open</Go>}</>}
  </div></Sheet>;
}

// ---- Super Player ----
const COLORS = ['#ee4761', '#ffb52e', '#2fa58c', '#4a6be0', '#7a4fd0', '#e5679c', '#2a9fd6', '#4fae45', '#ff8a3d', '#c05ad6', '#1f9c9c', '#d3a31c'];
export function WheelSheet({ r, boss, onClose }) {
  const { me, emit } = useApp(), w = r.wheel, n = w?.players.length || 0, [turn, setTurn] = useState(0), inIt = w?.players.some((p) => p.id === me.id), stage = w?.stage;
  useEffect(() => { if (stage === 'spin') { setTurn(360 * 6 - (w.winner + 0.5) * (360 / n)); play('reel'); const t = [1, 2, 3].map((i) => setTimeout(() => play('reel'), i * 900)); return () => t.forEach(clearTimeout); } if (stage === 'done') play('win'); if (stage === 'open') setTurn(0); }, [stage]); // eslint-disable-line
  if (!w) return <Sheet title="Super Player" onClose={onClose}><Empty title="The wheel isn’t open now"><p>The host or an admin can open it.</p></Empty></Sheet>;
  const seg = 360 / Math.max(1, n), who = stage === 'done' && w.players[w.winner];
  return <Sheet title="Super Player" onClose={onClose}>
    <p className="center">{who ? <><Crown size={18} fill="currentColor" /> <b>{`${who.name} is the Super Player!`}</b></> : 'Free for everyone. The winner wears the crown here for 10 minutes.'}</p>
    <div className="wheel-box"><i className="pin" /><div className="wheel" style={{ rotate: `${turn}deg`, transition: stage === 'spin' ? 'rotate 4.8s cubic-bezier(.12,.7,.1,1)' : stage === 'done' ? 'none' : undefined, background: n ? `conic-gradient(${w.players.map((_, i) => `${COLORS[i]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',')})` : '#57829a' }}>
      {w.players.map((p, i) => <span key={p.id} style={{ rotate: `${(i + 0.5) * seg}deg` }}><Avatar user={p} size={n > 8 ? 34 : 44} /></span>)}</div><b className="hub">{n}</b></div>
    {stage === 'open' && <div className="grid2"><Go disabled={inIt} onClick={() => emit('room:wheel', { do: 'join' })}>{inIt ? <><Check size={18} />You’re on it</> : 'Join for free'}</Go>{boss && <Go className="btn ghost" data-sfx="none" disabled={n < 2} onClick={() => emit('room:wheel', { do: 'spin' })}>Spin</Go>}</div>}
    {boss && stage !== 'spin' && <div className="grid2">{stage === 'done' && <Go onClick={() => emit('room:wheel', { do: 'open' })}>Play again</Go>}<Go className="btn quiet" onClick={async () => { await emit('room:wheel', { do: 'close' }); onClose(); }}>Close the wheel</Go></div>}
  </Sheet>;
}
/** What the rocket still needs, and what everyone gets. */
export const RocketSheet = ({ r, onClose }) => <Sheet title="Room rocket" onClose={onClose}><div className="rocket-top"><img src="/gifts/rocket.webp" alt="" />
  {r.rocket.goal ? <><h2>Rocket {r.rocket.level}</h2><div className="meter"><i style={{ width: `${Math.min(100, (100 * (r.rocket.fuel - r.rocket.from)) / (r.rocket.goal - r.rocket.from))}%` }} /></div><p><Amount kind="diamonds" n={r.rocket.fuel} /> / <Amount kind="diamonds" n={r.rocket.goal} /></p><p>Gifts in this room fill the rocket. When it flies, everyone here gets {r.rocket.item} for a day.</p></> : <h2>All three rockets flew today</h2>}<small>It starts again every day at midnight in India.</small></div></Sheet>;
