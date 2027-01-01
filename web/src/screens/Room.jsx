import { RoomIcon } from '../roomicon.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Brush, Check, ChevronDown, Crown, Expand, Gamepad2, Gift, Hand, Heart, ImagePlus, LayoutGrid, MessageCircle, Mic, MicOff, Pencil, PhoneOff, Plus, Send, Share2, ShieldCheck, Shrink, SkipForward, Smile, Trophy, Users, Volume2, X } from 'lucide-react';
import { Combo, GiftIcon, GiftSheet, GiftShow } from '../gifts.jsx';
import { useApp } from '../store.jsx';
import { get } from '../api.js';
import { roomSwitch } from './Settings.jsx';
import { Amount, Avatar, Empty, Go, Page, ReportSheet, Sheet, SvipMark, Tick, VipMark, fmt, nameColor } from '../ui.jsx';
import { BoxArt, EntryBanner, SeatArt, wallUrl } from '../looks.jsx';
import { MusicSheet, NowPlaying } from '../Extras.jsx';
import { mediaUrl, uploadMedia } from '../media.js';
import { AsksSheet, BansSheet, BoxOpen, BoxSheet, EmojiPic, EmojiSheet, LookSheet, MenuSheet, RocketSheet, SoundSheet, WallSheet, WheelSheet, gridOf, mmss, useNow } from '../room/Tools.jsx';
import { InfoSheet, UserCard } from '../room/Info.jsx';
import { ShareSheet } from '../room/Share.jsx';
import { VideoHall } from '../room/Video.jsx';
import { Big } from './Moments.jsx';
import { ChatList } from './Chats.jsx';
import { NewGame } from './Games.jsx';
import { RoomCountry, RoomPhoto, ThemePick } from './CreateRoom.jsx';

/** Each room starts fresh, also when you go straight from one to the next. */
export const RoomScreen = () => <OneRoom key={useParams().id} />;
function OneRoom() {
  const id = Number(useParams().id), nav = useNavigate();
  const { room, joinRoom, online, say } = useApp();
  const [err, setErr] = useState(''), [pw, setPw] = useState('');
  const here = room?.state.id === id, was = useRef(false), tried = useRef(false);
  const join = async (password) => { try { await joinRoom(id, password); setErr(''); } catch (e) { setErr(e.message); if (password) say(e.message, 'error'); } };
  useEffect(() => { if (!here && !tried.current) { tried.current = true; join(); } });
  useEffect(() => { if (here) was.current = true; else if (was.current) nav('/', { replace: true }); }, [here, nav]);
  if (here) return <Live />;
  if (/PASSWORD|password/.test(err)) return <Page title="Locked room" back><form className="stack" onSubmit={(e) => { e.preventDefault(); join(pw); }}>
    <label>Room password<input value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="off" /></label><button className="btn" disabled={!pw}>Join</button></form></Page>;
  if (err) return <Page title="Room" back><Empty title="You can’t join this room"><p>{err}</p><button className="btn" onClick={() => join()}>Try again</button></Empty></Page>;
  return <div className="loading" role="status" aria-label="Joining" />;
}

const went = []; // rooms 'Next room' already took you to
const VOICE = { connecting: 'Connecting voice…', again: 'Voice dropped. Reconnecting…', lost: 'Voice isn’t connected.' };
function Clock({ endsAt, offset }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.ceil((endsAt - offset - Date.now()) / 1000));
  return <>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</>;
}

/** Boxes, the wheel and the rocket, floating beside the chat. */
function Floats({ r, clock, open }) {
  const now = useNow(r.boxes.length ? 500 : 5000) + clock, { me } = useApp(), k = r.rocket;
  return <div className="floats">
    {r.boxes.map((b) => <button key={b.id} className={`float-box ${now >= b.opensAt ? 'ready' : ''}`} onClick={() => open({ box: b.id })} aria-label={`Lucky box from ${b.from.name}`}><BoxArt open={b.got.includes(me.id)} skin={b.from.box} /><small>{b.got.includes(me.id) ? <Check size={13} /> : now < b.opensAt ? mmss(b.opensAt - now) : 'Open'}</small></button>)}
    {r.wheel && <button className="float-wheel" onClick={() => open({ wheel: true })} aria-label="Super Player"><Crown size={22} fill="currentColor" /><small>{r.wheel.stage === 'open' ? 'Join' : r.wheel.stage === 'spin' ? '…' : 'Winner'}</small></button>}
    <button className="float-rocket" onClick={() => open({ rocket: true })} aria-label="Room rocket" style={{ '--p': `${k.goal ? Math.min(100, (100 * (k.fuel - k.from)) / (k.goal - k.from)) : 100}%` }}><img src="/gifts/rocket.webp" alt="" /><i /></button>
  </div>;
}
const Launch = ({ name }) => <div className="show launch" aria-hidden="true"><span className="beams" /><img src="/gifts/rocket.webp" alt="" /><b>{name} for everyone!</b></div>;

function Live() {
  const nav = useNavigate();
  const { me, config, room, audio, seat, emit, setMic, leaveRoom, toggleMember, unblockAudio, retryVoice, say, attempt, clearChat, setRoom } = useApp();
  const { state: r, chat, gift, entry, clock, pops } = room, host = r.hostId === me.id, admin = r.admins.includes(me.id), boss = host || admin, may = boss || !!seat;
  const [sheet, setSheet] = useState(null), [text, setText] = useState(''), [to, setTo] = useState(null), [combo, setCombo] = useState(null), [typing, setTyping] = useState(false), [tab, setTab] = useState('all'), [tall, setTall] = useState(false), [big, setBig] = useState(null), [busy, setBusy] = useState(false);
  const log = useRef(null), input = useRef(null), close = () => setSheet(null);
  const byId = Object.fromEntries(r.members.map((m) => [m.id, m]));
  const lines = chat.filter((m) => (!m.user || !me.blocked.includes(m.user.id)) && (tab === 'all' || (tab === 'gifts' ? m.gift : !m.system && !m.gift)));
  useEffect(() => { const el = log.current; el.scrollTop = el.scrollHeight; }, [lines.length, tab, tall]);
  const crown = r.crown?.until > Date.now() + clock ? r.crown.userId : 0, [first, cols] = gridOf(r.seats.length), skin = r.video ? 'seat-cinemaseat' : r.skin, wall = r.video ? 'wall-cinema' : r.wall, half = Math.floor((r.seats.length - 1) / 2);
  const mention = (u) => { setText((t) => `${t}@${u.name} `); setTo(u.id); setSheet(null); setTyping(true); setTimeout(() => input.current?.focus(), 80); };
  const send = async (more) => { await emit('room:chat', { ...(to && { to }), ...more }); setTo(null); };
  const photo = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setBusy(true); await attempt(async () => { const m = await uploadMedia(f); await send({ photo: m.id }); }); setBusy(false); };
  const sit = async (i) => { const x = await emit('room:sit', { seat: i }); if (x?.asked) say('You asked for a seat. The host gets to say yes'); };
  const renderSeat = (i) => {
    const x = r.seats[i], u = x && byId[x.userId], speaking = u && !x.muted && audio.speaking.has(u.id), size = i === 0 && first ? 72 : cols > 4 ? 50 : 58, pop = u && pops.find((p) => p.userId === u.id);
    const label = i === 0 ? 'Host' : `Seat ${i}`;
    return <Go key={i} className={`seat ${i === 0 && first ? 'host' : ''} ${skin ? 'skinned' : ''} ${r.pk && i ? (i > half ? 'pink' : 'mint') : ''}`} style={{ '--w': `${size}px` }} aria-label={u ? `${u.name}, ${label}` : `${label}, empty`}
      onClick={async () => { if (u) setSheet({ user: u.id }); else if (i === 0 && !host) say('This seat is for the host'); else await sit(i); }}>
      <span className={`spot ${u?.svip >= 2 ? `glow s${u.svip}` : ''}`}>{skin && <span className={`skin sk-${skin}`}><SeatArt id={skin} /></span>}{u ? <Avatar user={u} size={size} live={speaking} /> : !skin ? <span className="chair">{r.mic === 'ask' && i > 0 ? <Hand size={19} /> : <Plus size={20} />}</span> : null}
        {u && u.id === crown && <i className="crown-on" role="img" aria-label="Super Player">👑</i>}
        {u && <span className={`mic ${x.muted ? 'off' : ''}`}>{x.muted ? <MicOff size={12} /> : <Mic size={12} />}</span>}
        {pop && <span key={pop.key} className={`pop mv-${pop.move} ${pop.results ? 'rolls' : ''}`}><EmojiPic e={pop} result={pop.result} /></span>}</span>
      <small className="seat-name">{u && r.admins.includes(u.id) && <ShieldCheck size={12} aria-label="Room admin" />}{u?.verified && <Tick size={12} />}{u ? <bdi>{u.name}</bdi> : label}</small>
      {u && <small className="s-hearts"><Heart size={10} fill="currentColor" />{fmt(x.hearts)}</small>}
    </Go>;
  };
  const picked = sheet?.user && byId[sheet.user], seated = new Set(r.seats.filter(Boolean).map((x) => x.userId)), total = r.pk ? r.pk.a + r.pk.b : 0;
  const who = (m) => <button className="who" onClick={() => byId[m.user.id] && setSheet({ user: m.user.id })}><span className={nameColor(m.user)} translate="no">{m.user.name}</span>{m.user.svip > 0 && <> <SvipMark level={m.user.svip} size={9} /></>}{m.user.vip > 0 && <> <VipMark level={m.user.vip} size={11} /></>}{m.user.verified && <> <Tick size={14} /></>}</button>;
  return (
    <main className={`live th-${r.theme} ${wall ? 'walled' : ''} ${tall ? 'tall' : ''} ${r.video ? 'cinema' : ''}`} data-voice={audio.state}>
      {wall && <img key={wall} className="wall" src={wallUrl(wall)} alt="" />}
      <header>
        <button className="icon" onClick={() => nav('/')} aria-label="Minimise room"><ChevronDown /></button>
        <button className="room-name" onClick={() => setSheet({ info: true })} aria-label={`About ${r.title}`}><h1 translate="no"><RoomIcon e={r.emoji} /> <span className={byId[r.hostId]?.svip >= 3 ? nameColor(byId[r.hostId]) : undefined}>{r.title}</span></h1><small>#{r.code} · Lv {r.level}</small></button>
        {!host && <Go className={`pill join ${room.member ? 'in' : ''}`} aria-pressed={room.member} onClick={async () => { say(await toggleMember() ? 'Joined. Find this room under Mine' : 'You left this room’s members'); }}>{room.member ? 'Joined' : 'Join'}</Go>}
        <button className="pill" onClick={() => setSheet({ info: 'here' })} aria-label={`${r.members.length} people here`}><Users size={16} />{r.members.length}</button>
        <button className="icon" onClick={() => setSheet({ share: true })} aria-label="Share"><Share2 size={20} /></button>
        <button className="icon leave" onClick={() => { leaveRoom(); nav('/', { replace: true }); }} aria-label="Leave room"><PhoneOff /></button>
      </header>
      <div className="room-row2"><button className="heat-pill" onClick={() => setSheet({ info: true })} aria-label={`Heat ${r.heat}`}><Trophy size={14} fill="currentColor" />{fmt(r.heat)}</button>
        {boss && r.asks.length > 0 && <button className="pill asks" onClick={() => setSheet({ asks: true })}><Hand size={15} />{r.asks.length === 1 ? '1 person asks for a seat' : `${r.asks.length} people ask for a seat`}</button>}
        {roomSwitch() && <Go className="pill next-room" onClick={async () => { const l = (await get('/rooms?sort=hot')).filter((x) => !x.locked && x.id !== r.id && !went.includes(x.id)), x = l[0]; if (!x) { went.length = 0; say('No other open room right now'); return; } went.push(r.id); if (went.length > 20) went.shift(); nav(`/room/${x.id}`, { replace: true }); }}><SkipForward size={14} />Next room</Go>}
        {!r.video && <NowPlaying music={r.music} may={may} onOpen={() => setSheet({ music: true })} />}
        {r.asks.includes(me.id) && <span className="pill">You asked for a seat</span>}</div>
      {!config.voice && <p className="notice">Voice isn’t connected on this server yet. Chat, gifts and games work.</p>}
      {config.voice && VOICE[audio.state] && <div className={`voice-line ${audio.state}`} role="status"><i />{VOICE[audio.state]}{audio.state === 'lost' && <Go className="pill" onClick={retryVoice}>Try again</Go>}</div>}
      {audio.blocked && <button className="notice" onClick={unblockAudio}><Volume2 size={18} />Tap to hear the room</button>}
      {r.video && <VideoHall v={r.video} clock={clock} may={may} />}
      {r.pk && <div className="pk" style={{ '--a': `${total ? 15 + (70 * r.pk.a) / total : 50}%` }}>
        <span><b>{fmt(r.pk.a)}</b></span><i>{r.pk.over ? 'Ended' : <Clock endsAt={r.pk.endsAt} offset={clock} />}</i><span><b>{fmt(r.pk.b)}</b></span></div>}
      <section className={`seats l${r.seats.length}`} style={{ '--n': cols }} aria-label="Seats">{r.seats.map((_, i) => renderSeat(i))}</section>
      <div className="log-tabs"><div role="group" aria-label="Show">{[['all', 'All'], ['chat', 'Chat'], ['gifts', 'Gifts']].map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
        <button className="icon" aria-label={tall ? 'Smaller chat' : 'Bigger chat'} onClick={() => setTall(!tall)}>{tall ? <Shrink size={17} /> : <Expand size={17} />}</button></div>
      <div className="talk"><ol className="log" ref={log} aria-label="Room chat" onClick={() => { if (typing && !text.trim()) { setTyping(false); input.current?.blur(); } }}>
        {tab !== 'gifts' && (r.rules || host) && <li className="rules"><b>Room rules</b> {r.rules ? <bdi>{r.rules}</bdi> : 'No rules yet.'}{host && <button className="icon" aria-label="Edit rules" onClick={() => setSheet({ settings: 'rules' })}><Pencil size={14} /></button>}</li>}
        {lines.map((m) => <li key={m.id} className={`${m.system ? 'sys' : m.gift ? 'gift' : m.game ? '' : m.user.bubble ? `say ${m.user.bubble}` : ''} ${m.to === me.id ? 'to-me' : ''}`}>
          {m.system ? m.text : m.gift ? <><bdi><b>{m.user.name}</b></bdi> <GiftIcon gift={m.gift} size={26} /> {m.gift.name}{m.gift.qty > 1 && <> <b className="times">×{fmt(m.gift.qty)}</b></>} <span className="to-arrow">➜</span> <bdi><b>{m.to.name}</b></bdi>{m.others > 0 && ` +${m.others}`}</>
            : m.game ? <><bdi><b>{m.user.name}</b></bdi> 🎮 {m.game.name} {m.game.stake > 0 && <Amount kind="coins" n={m.game.stake} size={13} />} {m.user.id !== me.id && <Go className="pill go" onClick={async () => { await emit('game:join', { id: m.game.id }); nav('/play'); }}>Join</Go>}</>
              : <>{who(m)} {m.text && <bdi>{m.text}</bdi>}{m.photo && <button className="log-pic" onClick={() => setBig({ id: m.photo })} aria-label="Open photo"><img src={mediaUrl(m.photo)} alt="" /></button>}</>}
        </li>)}
        {tab !== 'all' && !lines.length && <li className="sys">{tab === 'gifts' ? 'No gifts yet. Send the first one.' : 'No messages yet. Say hi.'}</li>}
      </ol><Floats r={r} clock={clock} open={setSheet} />
        <div className="loose" aria-hidden="true">{pops.filter((p) => !seated.has(p.userId)).map((p) => <span key={p.key}><bdi>{p.name}</bdi><b className={`mv-${p.move}`}><EmojiPic e={p} result={p.result} /></b></span>)}</div></div>
      <form className={`bar ${typing ? 'typing' : ''}`} onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) { setText(''); attempt(async () => { try { await send({ text: t }); } catch (x) { setText(t); throw x; } }); } }}>
        <input ref={input} value={text} onFocus={() => setTyping(true)} onChange={(e) => { setText(e.target.value); if (!e.target.value.includes('@')) setTo(null); }} maxLength="300" placeholder={typing ? 'Say something' : 'Say hi'} aria-label="Message" enterKeyHint="send" autoComplete="off" />
        {typing ? <>
          <label className="icon" aria-label="Send a photo" aria-busy={busy}><ImagePlus size={21} /><input type="file" accept="image/*" disabled={busy} onChange={photo} /></label>
          <button type="button" className="icon" aria-label="Clear the chat" onClick={() => (boss ? setSheet({ clear: true }) : (clearChat(), say('Chat cleared on your phone')))}><Brush size={20} /></button>
          {text.trim() ? <button className="icon solid" aria-label="Send"><Send size={20} /></button> : <button type="button" className="icon" aria-label="Close" onClick={() => setTyping(false)}><X size={21} /></button>}</> : <>
          <button type="button" className="icon" onClick={() => setSheet({ emoji: true })} aria-label="Emojis"><Smile /></button>
          {seat && <Go className={`icon ${audio.mic ? 'solid' : ''}`} onClick={() => setMic(!audio.mic)} disabled={!config.voice || (audio.state !== 'on' && !audio.mic)} aria-label={audio.mic ? 'Mute microphone' : 'Turn on microphone'}>{audio.mic ? <Mic /> : <MicOff />}</Go>}
          <button type="button" className="icon giftbtn" onClick={() => { setCombo(null); setSheet({ gift: 0 }); }} aria-label="Send a gift"><Gift /></button>
          <button type="button" className="icon" onClick={() => setSheet({ game: true })} aria-label="Start a game"><Gamepad2 /></button>
          <button type="button" className="icon" onClick={() => setSheet({ menu: true })} aria-label="Room menu"><LayoutGrid /></button>
          <button type="button" className="icon" onClick={() => setSheet({ dms: true })} aria-label={`Messages, ${me.unread} new`}><MessageCircle />{me.unread > 0 && <em>{me.unread > 99 ? '99+' : me.unread}</em>}</button></>}
      </form>
      {gift && <GiftShow key={gift.gift.key} m={gift} />}
      {entry && <EntryBanner key={entry.id} {...entry.entry} />}
      {room.rocket && <Launch name={room.rocket.name} />}

      {picked && <UserCard key={picked.id} u={picked} r={r} host={host} admin={admin} seat={r.seats.find((x) => x?.userId === picked.id)} onGift={() => setSheet({ gift: picked.id })} onMention={() => mention(picked)} onReport={() => setSheet({ report: ['user', picked.id] })} onClose={close} />}
      {sheet?.info && <InfoSheet r={r} tab={sheet.info} host={host} boss={boss} onUser={(id) => setSheet({ user: id })} onShare={() => setSheet({ share: true })} onEdit={() => setSheet({ settings: 'rules' })} onReport={() => setSheet({ report: ['room', r.id] })} onClose={close} />}
      {sheet?.menu && <MenuSheet r={r} boss={boss} host={host} seated={!!seat} open={setSheet} onInvite={() => setSheet({ share: true })} onClose={close} />}
      {sheet?.share && <ShareSheet room={r} onClose={close} />}
      {sheet?.emoji && <EmojiSheet onClose={close} />}
      {sheet?.sounds && <SoundSheet onClose={close} />}
      {sheet?.look && <LookSheet r={r} host={host} onClose={close} />}
      {sheet?.wall && <WallSheet r={r} theme={<ThemePick value={r.theme} onChange={(theme) => attempt(() => emit('room:settings', { title: r.title, theme }))} />} onClose={close} />}
      {sheet?.bans && <BansSheet onClose={close} />}
      {sheet?.asks && <AsksSheet r={r} byId={byId} onClose={close} />}
      {sheet?.box && (sheet.box === true ? <BoxSheet r={r} onClose={close} /> : <BoxOpen key={sheet.box} box={r.boxes.find((b) => b.id === sheet.box)} clock={clock} onClose={close} />)}
      {sheet?.wheel && <WheelSheet r={r} boss={boss} onClose={close} />}
      {sheet?.rocket && <RocketSheet r={r} onClose={close} />}
      {sheet?.gift !== undefined && <GiftSheet to={sheet.gift} onClose={close} onSent={setCombo} />}
      {combo && !sheet && <Combo key={combo.key} combo={combo} onEnd={() => setCombo(null)} />}
      {sheet?.game && <Sheet title="Play with the room" onClose={close}><NewGame inRoom /></Sheet>}
      {sheet?.music && <MusicSheet music={r.music} may={may} onClose={close} />}
      {sheet?.dms && <Sheet title="Messages" onClose={close}><ChatList /></Sheet>}
      {sheet?.clear && <Sheet title="Clear the chat" onClose={close}><button className="btn ghost" onClick={() => { clearChat(); close(); }}>For me</button><Go className="btn danger" onClick={async () => { await emit('room:clear'); close(); }}>For everyone</Go></Sheet>}
      {sheet?.report && <ReportSheet type={sheet.report[0]} id={sheet.report[1]} onClose={close} />}
      {sheet?.settings && <SettingsSheet r={r} at={sheet.settings} onClose={close} />}
      {room.invite && !seat && <Sheet title="Come to a seat" onClose={() => setRoom((x) => x && { ...x, invite: null })}><p>{`${room.invite} invites you to take a seat and talk`}</p><Go onClick={async () => { await sit(-1); setRoom((x) => x && { ...x, invite: null }); }}>Take a seat</Go><button className="btn quiet" onClick={() => setRoom((x) => x && { ...x, invite: null })}>Not now</button></Sheet>}
      {big && <Big m={big} onClose={() => setBig(null)} />}
    </main>
  );
}

function SettingsSheet({ r, at, onClose }) {
  const { emit, say } = useApp(), [title, setTitle] = useState(r.title), [lock, setLock] = useState(r.locked || at === 'lock'), [password, setPw] = useState(''), [photo, setPhoto] = useState(r.photo), [rules, setRules] = useState(r.rules), [country, setCountry] = useState(r.country), [theme, setTheme] = useState(r.theme);
  return (
    <Sheet title="Room settings" onClose={onClose}>
      <label>Name<input value={title} maxLength={Math.max(24, r.title.length)} onChange={(e) => setTitle(e.target.value)} /></label>
      <RoomPhoto value={photo} onChange={setPhoto} />
      <label>Rules<textarea autoFocus={at === 'rules'} rows="2" maxLength="100" value={rules} onChange={(e) => setRules(e.target.value)} /></label>
      <ThemePick value={theme} onChange={setTheme} /><RoomCountry value={country} onChange={setCountry} />
      <label className="check"><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />Lock with a password</label>
      {lock && <label>{r.locked ? 'New password (leave empty to keep)' : 'Password'}<input autoFocus={at === 'lock'} value={password} maxLength="32" onChange={(e) => setPw(e.target.value)} autoComplete="off" /></label>}
      <Go disabled={lock && !r.locked && !password} onClick={async () => { await emit('room:settings', { title, photo, rules, country, theme, ...(!lock ? { password: '' } : password && { password }) }); say('Saved'); onClose(); }}>Save</Go>
      <Go className="btn danger" onClick={async () => { if (confirm('Close this room for everyone?')) await emit('room:close'); }}>Close room</Go>
    </Sheet>
  );
}
