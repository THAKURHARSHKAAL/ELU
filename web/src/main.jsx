import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Fragment, Suspense, lazy, useEffect, useState } from 'react';
import { Gamepad2, Mic, MicOff, PhoneOff } from 'lucide-react';
import { winter } from './party.jsx';
import { RoomIcon } from './roomicon.jsx';
import { PAPERS, Paper } from './legal.jsx';
import '@fontsource-variable/inter';
import './style.css';
import './extras.css';
import './royal.css';
import './launch.css';
import { AppProvider, useApp } from './store.jsx';
import { Empty, Go, Sheet } from './ui.jsx';
import { Login, Setup } from './screens/Login.jsx';
import { AdminLogin } from './screens/AdminLogin.jsx';
import { PANEL, session } from './api.js';
import { Home } from './screens/Home.jsx';
import { RoomScreen } from './screens/Room.jsx';
import { Games, Spin } from './screens/Games.jsx';
import { watchPlay } from './play.js';
import { Play } from './games/Play.jsx';
import { Moments } from './screens/Moments.jsx';
import { Chats, Chat, Alerts } from './screens/Chats.jsx';
import { EditProfile, Me, MyProfile, Profile, Verified } from './screens/Profile.jsx';
import { Badges, Bag, Level, Svip, Tasks, Visitors } from './screens/Mine.jsx';
import { Details, Feedback, Invite, Settings } from './screens/Settings.jsx';
import { Wallet } from './screens/Wallet.jsx';
import { Pass, Store, Vip } from './screens/Store.jsx';
import { Arcade } from './games/Arcade.jsx';
import { Families, Family } from './screens/Social.jsx';
import { Leaderboard } from './screens/Top.jsx';
import { Couples } from './screens/Couple.jsx';
import { Opening } from './screens/Opening.jsx';
import { Search } from './screens/Search.jsx';
import { Agency, Control } from './screens/Agency.jsx';
import { setNight } from './theme.js';
import { Soundtrack, useLang } from './Extras.jsx';
import { BoxArt, StoreLooks } from './looks.jsx';
import { startLang } from './i18n/index.js';
import './sfx.js';

const Panel = PANEL ? lazy(() => import('./panel/Panel.jsx')) : null;
const NAV = [['/', 'Rooms', winter() ? 'nav_room' : 'nav_room2'], ['/games', 'Games', 'nav_game'], ['/moments', 'Moments', 'nav_moments'], ['/chats', 'Messages', 'nav_chats'], ['/me', 'Me', winter() ? 'nav_me' : 'nav_me2']];

function Dock() {
  const { me, room, game, audio, seat, setMic, leaveRoom } = useApp(), { pathname } = useLocation();
  if (/^\/(room|play)/.test(pathname)) return null;
  const myTurn = game?.status === 'playing' && game.game.seats[game.game.turn].id === me.id;
  return (
    <div className="dock">
      {game && game.status !== 'done' && <Link to="/play" className="mini"><Gamepad2 size={20} /><b>{game.status === 'waiting' ? 'Waiting for players' : myTurn ? 'Your turn' : 'Game in progress'}</b><span>Open</span></Link>}
      {room && <div className="mini">
        <Link to={`/room/${room.state.id}`}><i><RoomIcon e={room.state.emoji} /></i><b translate="no">{room.state.title}</b></Link>
        {seat && <Go className="icon" disabled={audio.state !== 'on' && !audio.mic} onClick={() => setMic(!audio.mic)} aria-label={audio.mic ? 'Mute' : 'Unmute'}>{audio.mic ? <Mic /> : <MicOff />}</Go>}
        <button className="icon" onClick={leaveRoom} aria-label="Leave room"><PhoneOff /></button>
      </div>}
      <nav aria-label="Main">{NAV.map(([to, label, art]) => (
        <NavLink key={to} to={to} end={to === '/'}><img src={`/art/${art}.webp`} alt="" draggable="false" /><span>{label}</span>{to === '/chats' && me.unread > 0 && <em>{me.unread > 99 ? '99+' : me.unread}</em>}{to === '/me' && (me.alerts > 0 || me.visitors > 0 || me.ready > 0) && <em className="dot" aria-label="New notifications" />}</NavLink>
      ))}</nav>
    </div>
  );
}
/** Before the phone asks for the microphone the first time, say why. */
function MicSheet() {
  const { askMic, setAskMic, setMic, config } = useApp();
  if (!askMic) return null;
  return <Sheet title="Turn on your microphone" onClose={() => setAskMic(false)}>
    <div className="mic-why"><i><Mic size={34} /></i><p>ELU uses your microphone so people in the room can hear you. It’s only on while you’re in a seat and the mic button is lit. ELU doesn’t record rooms.</p></div>
    {config.voice === 'demo' && <p className="notice">This is the demo on your phone. Your mic opens and your ring lights up, but nobody else can hear you.</p>}
    <Go onClick={async () => { localStorage.setItem('elu-mic', '1'); setAskMic(false); await setMic(true); }}>Continue</Go>
    <button className="btn quiet" onClick={() => setAskMic(false)}>Not now</button>
  </Sheet>;
}
/** A lucky box for everyone, in another room. */
function BoxOffer() {
  const { offer, setOffer } = useApp(), nav = useNavigate();
  if (!offer) return null;
  return <div className="box-offer" role="status"><BoxArt /><span><b>{`${offer.name} put ${offer.total} coins in a lucky box`}</b><small translate="no">{offer.title}</small></span><button className="btn small" onClick={() => { setOffer(null); nav(`/room/${offer.roomId}`); }}>Go</button><button className="icon" aria-label="Close" onClick={() => setOffer(null)}>✕</button></div>;
}
// Popovers sit above open sheets.
const showOnTop = (el) => { el?.showPopover?.(); };
function BackButton() {
  const nav = useNavigate();
  useEffect(() => {
    let h;
    import('@capacitor/core').then(async ({ Capacitor }) => {
      if (!Capacitor.isNativePlatform()) return;
      const { App } = await import('@capacitor/app');
      h = await App.addListener('backButton', ({ canGoBack }) => (canGoBack ? nav(-1) : App.minimizeApp()));
    });
    return () => h?.remove();
  }, [nav]);
  return null;
}
function Shell() {
  const { config, me, fatal, boot, toast, online, refreshMe } = useApp(), { pathname } = useLocation(), lang = useLang(), admin = !!me && session.admin();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname, me?.onboarded]);
  // The 3D opening plays after login and when the app starts on the home page.
  const [opened, setOpened] = useState(pathname !== '/');
  useEffect(() => { if (me === null) setOpened(false); }, [me]);
  useEffect(() => { setNight(!admin && (!me?.onboarded || !opened || pathname.startsWith('/room/'))); }, [admin, me?.onboarded, opened, pathname]);
  // A new day in India: new tasks and daily coins, without closing the app.
  useEffect(() => {
    if (!me?.today) return;
    const t = setInterval(() => { if (!document.hidden && new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) !== me.today) refreshMe().catch(() => {}); }, 20_000);
    return () => clearInterval(t);
  }, [me?.today, refreshMe]);
  const buyer = !admin && me?.onboarded && me.id;
  useEffect(() => buyer ? watchPlay(() => refreshMe().catch(() => {})) : undefined, [buyer, refreshMe]);
  let body;
  if (PAPERS[pathname]) return <Fragment key={lang}><Paper page={PAPERS[pathname]} contact={config?.contact} /></Fragment>;
  if (fatal) body = <main className="page"><Empty title="Can’t reach ELU"><p>{fatal}</p><button className="btn" onClick={boot}>Try again</button></Empty></main>;
  else if (!config || me === undefined) body = <div className="splash"><img className="crew" src="/crew/crew.webp" alt="ELU" width="260" /></div>;
  else if (!me) body = PANEL && /^\/panel(\/|$)/.test(pathname) ? <AdminLogin /> : <Login />;
  // Someone who came in through the admin login gets the admin side and nothing else; everyone else never sees it.
  else if (admin) body = <Suspense fallback={null}><Routes><Route path="/panel/*" element={<Panel />} /><Route path="*" element={<Navigate to="/panel" replace />} /></Routes></Suspense>;
  else if (!me.onboarded) body = <Setup />;
  else body = (
    <div className="shell">
      <Routes>
        <Route path="/" element={<Home />} /><Route path="/room/:id" element={<RoomScreen />} />
        <Route path="/games" element={<Games />} /><Route path="/games/spin" element={<Spin />} /><Route path="/games/slash" element={<Arcade key="slash" type="slash" />} /><Route path="/games/match" element={<Arcade key="match" type="match" />} /><Route path="/play" element={<Play />} />
        <Route path="/moments" element={<Moments />} /><Route path="/chats" element={<Chats />} /><Route path="/chats/:id" element={<Chat />} />
        <Route path="/alerts" element={<Alerts />} /><Route path="/search" element={<Search />} />
        <Route path="/me" element={<Me />} /><Route path="/me/profile" element={<MyProfile />} /><Route path="/me/edit" element={<EditProfile />} /><Route path="/u/:id" element={<Profile />} />
        <Route path="/wallet" element={<Wallet />} /><Route path="/wallet/details" element={<Details />} /><Route path="/level" element={<Level />} /><Route path="/svip" element={<Svip />} /><Route path="/badges" element={<Badges />} /><Route path="/bag" element={<Bag />} /><Route path="/tasks" element={<Tasks />} /><Route path="/visitors" element={<Visitors />} /><Route path="/feedback" element={<Feedback />} /><Route path="/invite" element={<Invite />} /><Route path="/control" element={<Control />} /><Route path="/store" element={<Store />} /><Route path="/vip" element={<Vip />} /><Route path="/pass" element={<Pass />} /><Route path="/cp" element={<Couples />} /><Route path="/families" element={<Families />} /><Route path="/family/:id" element={<Family />} /><Route path="/verified" element={<Verified />} /><Route path="/top" element={<Leaderboard />} />
        <Route path="/agency" element={<Agency />} /><Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Dock /><MicSheet /><BoxOffer />
      {!online && <div className="offline" role="status">Reconnecting…</div>}
    </div>
  );
  return <Fragment key={lang}>{config && <StoreLooks items={config.economy.store} />}<BackButton />{!admin && <Soundtrack path={pathname} />}{body}{me?.onboarded && !admin && !fatal && !opened && <Opening name={me.name} onDone={() => setOpened(true)} />}<div aria-live="polite">{toast && <div key={toast.id} popover="manual" ref={showOnTop} className={`toast ${toast.tone}`}>{toast.text}</div>}</div></Fragment>;
}
await startLang();
createRoot(document.getElementById('root')).render(<BrowserRouter><AppProvider><Shell /></AppProvider></BrowserRouter>);
