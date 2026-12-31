import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, Flag, Flame, Gamepad2, Gift, Mic, MicOff, Plus, PhoneOff, Send, Settings, Share2, ShieldCheck, Sparkles, Swords, Users, Volume2, VolumeX } from 'lucide-react';
import { SERVER, post } from '../api.js';
import { Combo, GiftIcon, GiftSheet, GiftShow } from '../gifts.jsx';
import { useApp } from '../store.jsx';
import { Amount, Avatar, Empty, Go, Name, Page, ReportSheet, Sheet, Tick, UserRow, VipMark, fmt, nameColor } from '../ui.jsx';
import { EntryBanner } from '../looks.jsx';
import { MusicSheet, NowPlaying } from '../Extras.jsx';
import { NewGame } from './Games.jsx';
import { RoomCountry, RoomPhoto, ThemePick } from './CreateRoom.jsx';

export function RoomScreen() {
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

const VOICE = { connecting: 'Connecting voice…', again: 'Voice dropped. Reconnecting…', lost: 'Voice isn’t connected.' };
function Clock({ endsAt, offset }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.ceil((endsAt - offset - Date.now()) / 1000));
  return <>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</>;
}

function Live() {
  const nav = useNavigate();
  const { me, config, room, audio, seat, emit, setMic, leaveRoom, toggleMember, unblockAudio, setDeaf, retryVoice, say, attempt } = useApp();
  const { state: r, chat, gift, entry } = room, host = r.hostId === me.id, admin = r.admins.includes(me.id), boss = host || admin;
  const [sheet, setSheet] = useState(null), [text, setText] = useState(''), [combo, setCombo] = useState(null);
  const log = useRef(null), pkOffset = useRef({});
  if (r.pk && pkOffset.current.end !== r.pk.endsAt) pkOffset.current = { end: r.pk.endsAt, off: r.now - Date.now() };
  useEffect(() => { const el = log.current; el.scrollTop = el.scrollHeight; }, [chat.length]);
  const byId = Object.fromEntries(r.members.map((m) => [m.id, m]));
  const share = async () => {
    const data = { title: r.title, text: `Join “${r.title}” on ELU. Room ID ${r.code}`, url: `${SERVER || location.origin}/room/${r.id}` };
    if (navigator.share) await navigator.share(data).catch(() => {});
    else { await navigator.clipboard.writeText(`${data.text} ${data.url}`); say('Invite copied'); }
  };
  const renderSeat = (i) => {
    const x = r.seats[i], u = x && byId[x.userId], speaking = u && !x.muted && audio.speaking.has(u.id);
    const label = i === 0 ? 'Host' : `Seat ${i}`;
    return <Go key={i} className={`seat ${i === 0 ? 'host' : ''} ${r.pk ? (i > 4 ? 'pink' : i ? 'mint' : '') : ''}`} aria-label={u ? `${u.name}, ${label}` : `${label}, empty`}
      onClick={async () => { if (u) setSheet({ user: u.id }); else if (i === 0 && !host) say('This seat is for the host'); else await emit('room:sit', { seat: i }); }}>
      {u ? <Avatar user={u} size={i === 0 ? 76 : 58} live={speaking} /> : <span className="chair"><Plus size={20} /></span>}
      {u && r.admins.includes(u.id) && <span className="badge-admin" role="img" aria-label="Room admin"><ShieldCheck size={13} /></span>}
      {u && <span className={`mic ${x.muted ? 'off' : ''}`}>{x.muted ? <MicOff size={12} /> : <Mic size={12} />}</span>}
      <small>{u?.verified && <Tick size={13} />} {u ? <bdi>{u.name}</bdi> : label}</small>
    </Go>;
  };
  const picked = sheet?.user && byId[sheet.user], pickedSeat = picked && r.seats.find((x) => x?.userId === picked.id);
  const close = () => setSheet(null);
  // Admins look after guests. Only the host can act on an admin.
  const mayAct = picked && picked.id !== me.id && picked.id !== r.hostId && (host || (admin && !r.admins.includes(picked.id)));
  const total = r.pk ? r.pk.a + r.pk.b : 0;
  return (
    <main className={`live th-${r.theme}`} data-voice={audio.state}>
      <header>
        <button className="icon" onClick={() => nav('/')} aria-label="Minimise room"><ChevronDown /></button>
        <div><h1 translate="no">{r.emoji} {r.title}</h1><small>Lv {r.level} <span className="heat"><Flame size={13} fill="currentColor" />{fmt(r.heat)}</span></small></div>
        {!host && <Go className={`pill join ${room.member ? 'in' : ''}`} aria-pressed={room.member} onClick={async () => { say(await toggleMember() ? 'Joined. Find this room under Mine' : 'You left this room’s members'); }}>{room.member ? 'Joined' : 'Join'}</Go>}
        <button className="pill" onClick={() => setSheet({ members: true })} aria-label={`${r.members.length} people here`}><Users size={16} />{r.members.length}</button>
        <button className="icon" onClick={() => setSheet(host ? { settings: true } : admin ? { tools: true } : { report: ['room', r.id] })} aria-label={host ? 'Room settings' : admin ? 'Admin tools' : 'Report room'}>{host ? <Settings /> : admin ? <ShieldCheck /> : <Flag />}</button>
        <button className="icon leave" onClick={() => { leaveRoom(); nav('/', { replace: true }); }} aria-label="Leave room"><PhoneOff /></button>
      </header>
      <NowPlaying music={r.music} may={boss || !!seat} onOpen={() => setSheet({ music: true })} />
      {!config.voice && <p className="notice">Voice isn’t connected on this server yet. Chat, gifts and games work.</p>}
      {config.voice && VOICE[audio.state] && <div className={`voice-line ${audio.state}`} role="status"><i />{VOICE[audio.state]}{audio.state === 'lost' && <Go className="pill" onClick={retryVoice}>Try again</Go>}</div>}
      {audio.blocked && <button className="notice" onClick={unblockAudio}><Volume2 size={18} />Tap to hear the room</button>}
      {r.pk && <div className="pk" style={{ '--a': `${total ? 15 + (70 * r.pk.a) / total : 50}%` }}>
        <span><b>{fmt(r.pk.a)}</b></span><i>{r.pk.over ? 'Ended' : <Clock endsAt={r.pk.endsAt} offset={pkOffset.current.off} />}</i><span><b>{fmt(r.pk.b)}</b></span></div>}
      <section className="seats" aria-label="Seats">{r.seats.map((_, i) => renderSeat(i))}</section>
      <ol className="log" ref={log} aria-label="Room chat">
        {r.rules && <li className="rules"><b>Room rules</b> <bdi>{r.rules}</bdi></li>}
        {chat.filter((m) => !m.user || !me.blocked.includes(m.user.id)).map((m) => <li key={m.id} className={m.system ? 'sys' : m.gift ? 'gift' : m.game ? '' : m.user.bubble ? `say ${m.user.bubble}` : ''}>
          {m.system ? m.text : m.gift ? <><bdi><b>{m.user.name}</b></bdi> <GiftIcon gift={m.gift} size={26} /> {m.gift.name}{m.gift.qty > 1 && <> <b className="times">×{fmt(m.gift.qty)}</b></>} <span className="to-arrow">➜</span> <bdi><b>{m.to.name}</b></bdi>{m.others > 0 && ` +${m.others}`}</>
            : m.game ? <><bdi><b>{m.user.name}</b></bdi> 🎮 {m.game.name} {m.game.stake > 0 && <Amount kind="coins" n={m.game.stake} size={13} />} {m.user.id !== me.id && <Go className="pill go" onClick={async () => { await emit('game:join', { id: m.game.id }); nav('/play'); }}>Join</Go>}</>
              : <><button className="who" onClick={() => byId[m.user.id] && setSheet({ user: m.user.id })}><span className={nameColor(m.user)} translate="no">{m.user.name}</span>{m.user.vip > 0 && <> <VipMark level={m.user.vip} size={11} /></>}{m.user.verified && <> <Tick size={14} /></>}</button> <bdi>{m.text}</bdi></>}
        </li>)}
      </ol>
      <form className="bar" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) { setText(''); attempt(() => emit('room:chat', { text: t })); } }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength="300" placeholder="Say something" aria-label="Message" enterKeyHint="send" />
        {text.trim() ? <button className="icon solid" aria-label="Send"><Send size={20} /></button> : <>
          {seat && <Go className={`icon ${audio.mic ? 'solid' : ''}`} onClick={() => setMic(!audio.mic)} disabled={!config.voice || (audio.state !== 'on' && !audio.mic)} aria-label={audio.mic ? 'Mute microphone' : 'Turn on microphone'}>{audio.mic ? <Mic /> : <MicOff />}</Go>}
          {config.voice && <button type="button" className="icon" aria-pressed={audio.deaf} onClick={() => { setDeaf(!audio.deaf); say(audio.deaf ? 'Room sound on' : 'Room sound off for you'); }} aria-label={audio.deaf ? 'Turn room sound on' : 'Turn room sound off'}>{audio.deaf ? <VolumeX /> : <Volume2 />}</button>}
          <button type="button" className="icon" onClick={() => setSheet({ game: true })} aria-label="Start a game"><Gamepad2 /></button>
          <button type="button" className="icon giftbtn" onClick={() => { setCombo(null); setSheet({ gift: 0 }); }} aria-label="Send a gift"><Gift /></button></>}
      </form>
      {gift && <GiftShow key={gift.gift.key} m={gift} />}
      {entry && <EntryBanner key={entry.id} {...entry.entry} />}

      {picked && <Sheet title={picked.name} onClose={close}>
        <UserRow user={picked} sub={`ELU ID ${picked.eluId}`} />
        <div className="grid2">
          {picked.id !== me.id && <button className="btn" onClick={() => setSheet({ gift: picked.id })}>Send gift</button>}
          {picked.id !== me.id && <Link className="btn ghost" to={`/chats/${picked.id}`}>Message</Link>}
          {picked.id === me.id && pickedSeat && <Go onClick={async () => { await emit('room:stand'); close(); }}>Leave seat</Go>}
          {picked.id === me.id && <button className="btn ghost" onClick={() => setSheet({ gift: me.id })}>Gift myself</button>}
          {host && picked.id !== me.id && <Go className="btn ghost" onClick={async () => { await emit('room:admin', { userId: picked.id, on: !r.admins.includes(picked.id) }); close(); }}><ShieldCheck size={18} />{r.admins.includes(picked.id) ? 'Remove as admin' : 'Make room admin'}</Go>}
          {mayAct && <>
            {pickedSeat && <Go className="btn ghost" onClick={async () => { await emit('room:hostMute', { userId: picked.id, muted: !pickedSeat.hostMuted }); close(); }}>{pickedSeat.hostMuted ? 'Allow mic' : 'Mute mic'}</Go>}
            {pickedSeat && <Go className="btn ghost" onClick={async () => { await emit('room:stand', { userId: picked.id }); close(); }}>Remove from seat</Go>}
            <Go className="btn danger" onClick={async () => { await emit('room:kick', { userId: picked.id }); close(); }}>Remove from room</Go></>}
          {picked.id !== me.id && <button className="btn ghost" onClick={() => setSheet({ report: ['user', picked.id] })}>Report</button>}
        </div>
      </Sheet>}
      {sheet?.members && <Sheet title={`${r.members.length} here`} onClose={close}><p className="muted">Room ID {r.code}, level {r.level}</p><div className="grid2"><Go onClick={share}><Share2 size={18} />Invite friends</Go><Go className="btn ghost" onClick={async () => { await post('/moments', { text: '', roomId: r.id }); say('Shared in Moments'); close(); }}><Sparkles size={18} />Share in Moments</Go></div><div className="list">{[...r.members].sort((a, b) => b.vip - a.vip).map((m) => <button key={m.id} className="row row-main" onClick={() => setSheet({ user: m.id })}><Avatar user={m} /><span><Name user={m} /><small>{m.id === r.hostId ? 'Host' : r.admins.includes(m.id) ? 'Room admin' : `ID ${m.eluId}`}</small></span></button>)}</div></Sheet>}
      {sheet?.gift !== undefined && <GiftSheet to={sheet.gift} onClose={close} onSent={setCombo} />}
      {combo && !sheet && <Combo key={combo.key} combo={combo} onEnd={() => setCombo(null)} />}
      {sheet?.tools && <AdminTools r={r} onMusic={() => setSheet({ music: true })} onReport={() => setSheet({ report: ['room', r.id] })} onClose={close} />}
      {sheet?.game && <Sheet title="Play with the room" onClose={close}><NewGame inRoom /></Sheet>}
      {sheet?.music && <MusicSheet music={r.music} may={boss || !!seat} onClose={close} />}
      {sheet?.report && <ReportSheet type={sheet.report[0]} id={sheet.report[1]} onClose={close} />}
      {sheet?.settings && <SettingsSheet r={r} onClose={close} />}
    </main>
  );
}

/** What a room admin can do beyond looking after guests. */
function AdminTools({ r, onMusic, onReport, onClose }) {
  const { emit } = useApp();
  return <Sheet title="Admin tools" onClose={onClose}>
    <p>You’re an admin here. Tap a person to mute their mic, take them off a seat or remove them from the room.</p>
    <Go className="btn ghost" onClick={async () => { await emit('room:pk', { start: !r.pk }); onClose(); }}><Swords size={18} />{r.pk ? 'End PK battle' : 'Start PK battle, 3 min'}</Go>
    <button className="btn ghost" onClick={onMusic}>Room music</button>
    <button className="btn quiet" onClick={onReport}>Report room</button>
  </Sheet>;
}
/** The host's list of admins, also those who aren't here now. */
function Admins({ now }) {
  const { emit } = useApp(), [list, setList] = useState(null), key = now.join();
  useEffect(() => { let on = true; emit('room:admins').then((l) => { if (on) setList(l); }).catch(() => {}); return () => { on = false; }; }, [emit, key]);
  return <fieldset className="admins"><legend>Room admins</legend>
    {list?.length ? list.map((u) => <div className="row" key={u.id}><span className="row-main"><Avatar user={u} size={38} /><Name user={{ ...u, family: null }} /></span><Go className="btn small ghost" onClick={() => emit('room:admin', { userId: u.id, on: false })}>Remove</Go></div>)
      : <p className="muted">No admins yet. Tap a person in your room, then Make room admin. They can mute, remove people and start PK for you.</p>}</fieldset>;
}
function SettingsSheet({ r, onClose }) {
  const { emit, say } = useApp(), [title, setTitle] = useState(r.title), [lock, setLock] = useState(r.locked), [password, setPw] = useState(''), [photo, setPhoto] = useState(r.photo), [rules, setRules] = useState(r.rules), [country, setCountry] = useState(r.country), [theme, setTheme] = useState(r.theme);
  return (
    <Sheet title="Room settings" onClose={onClose}>
      <label>Name<input value={title} maxLength={Math.max(24, r.title.length)} onChange={(e) => setTitle(e.target.value)} /></label>
      <RoomPhoto value={photo} onChange={setPhoto} />
      <label>Rules<textarea rows="2" maxLength="100" value={rules} onChange={(e) => setRules(e.target.value)} /></label>
      <ThemePick value={theme} onChange={setTheme} /><RoomCountry value={country} onChange={setCountry} />
      <label className="check"><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />Lock with a password</label>
      {lock && <label>{r.locked ? 'New password (leave empty to keep)' : 'Password'}<input value={password} maxLength="32" onChange={(e) => setPw(e.target.value)} autoComplete="off" /></label>}
      <Go disabled={lock && !r.locked && !password} onClick={async () => { await emit('room:settings', { title, photo, rules, country, theme, ...(!lock ? { password: '' } : password && { password }) }); say('Saved'); onClose(); }}>Save</Go>
      <Admins now={r.admins} />
      <Go className="btn ghost" onClick={async () => { await emit('room:pk', { start: !r.pk }); onClose(); }}><Swords size={18} />{r.pk ? 'End PK battle' : 'Start PK battle, 3 min'}</Go>
      <Go className="btn danger" onClick={async () => { if (confirm('Close this room for everyone?')) await emit('room:close'); }}>Close room</Go>
    </Sheet>
  );
}
