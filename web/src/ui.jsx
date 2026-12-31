import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Crown, Gem, Bean, Coins, X } from 'lucide-react';
import { get, post } from './api.js';
import { useApp } from './store.jsx';
import { character } from './characters.js';
import { photoUrl, uploadPhoto } from './photo.js';
import { Ornament } from './looks.jsx';
import { ToonFace, toon } from './Toons.jsx';
import { locale } from './i18n/index.js';

export const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
export const money = (paise) => (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0 });
export const day = (t) => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
export function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toLocaleDateString(locale());
}
/** An ELU ID as someone types it: only its numbers. */
export const typedId = (v) => v.replace(/\D/g, '').slice(0, 8);
/** An avatar's picture: a photo, one of ELU's people, or an emoji. */
export function Face({ avatar, moving }) {
  if (avatar?.startsWith('p:')) return <img className="face photo" src={photoUrl(avatar.slice(2))} alt="" draggable="false" />;
  if (toon(avatar)) return <ToonFace id={toon(avatar)} moving={moving} />;
  const c = character(avatar);
  return c ? <img className="face" src={`/c/${c.id}${moving && !matchMedia('(prefers-reduced-motion: reduce)').matches ? '-a' : ''}.webp`} alt="" draggable="false" /> : avatar?.startsWith('c:') ? '🙂' : avatar || '🙂';
}
export const Avatar = ({ user, size = 44, live }) => (
  <span className={`avatar ${user?.frame || ''} ${live ? 'live' : ''}`} style={{ '--s': `${size}px`, '--tint': `var(--tint-${(Math.abs(user?.id || 0)) % 5})` }} aria-hidden="true">
    <span><Face avatar={user?.avatar} moving={live || size >= 56} /></span><Ornament frame={user?.frame} />
  </span>
);
/** Opens the phone's photo picker and hands back the uploaded photo's id. */
export function PhotoButton({ onDone, children, className = 'btn ghost', bare }) {
  const { attempt } = useApp(), [busy, setBusy] = useState(false);
  return <label className={`${className} photo-btn`} aria-busy={busy}>{!bare && <Camera size={19} />}{busy ? <span>Uploading…</span> : children}
    <input type="file" accept="image/*" disabled={busy} onChange={async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; setBusy(true); await attempt(async () => onDone(await uploadPhoto(file))); setBusy(false); }} /></label>;
}
/** The paid verified badge. */
export const Tick = ({ size = 16 }) => <svg className="tick" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Verified member"><path fill="currentColor" d="M12 1l2.700 2.100 3.400-.300 1.100 3.200 2.900 1.800-.700 3.300 1.500 3.100-2.500 2.300-.200 3.400-3.300.700L15 23.300 12 21.900 9 23.300l-1.900-2.700-3.300-.700-.200-3.400L1.100 14.200l1.500-3.100-.700-3.300L4.800 6l1.100-3.200 3.400.300z" /><path fill="none" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" d="M7.700 12.400l3 3 5.700-6.200" /></svg>;
/** VIP members' names have their level's colour. */
export const nameColor = (user) => (user?.vip ? `nm nm${user.vip}` : undefined);
export const VipMark = ({ level, size = 13 }) => <i className={`vip-mark v${level}`} role="img" aria-label={`VIP ${level}`}><Crown size={size} fill="currentColor" />{level}</i>;
export const Name = ({ user }) => (
  <span className="name"><b className={nameColor(user)} translate="no">{user.name}</b>{user.verified && <Tick />}{user.vip > 0 && <VipMark level={user.vip} />}{user.level > 1 && <i className="level">Lv {user.level}</i>}{user.family && <i className="fam-chip">{user.family.emoji} <bdi>{user.family.name}</bdi></i>}</span>
);
const MONEY = { diamonds: Gem, beans: Bean, coins: Coins, stock: Gem };
export const Amount = ({ kind, n, size = 16 }) => { const I = MONEY[kind]; return <span className={`amount ${kind}`}><I size={size} aria-label={kind} />{typeof n === 'string' ? n : fmt(n)}</span>; };

export const useBack = () => { const nav = useNavigate(); return () => (window.history.state?.idx > 0 ? nav(-1) : nav('/')); };
export function Page({ title, back, actions, children, className = '' }) {
  const goBack = useBack();
  return (
    <main className={`page ${className}`}>
      {title && <header className="top">
        {back && <button className="icon" onClick={goBack} aria-label="Back"><ArrowLeft /></button>}
        <h1>{title}</h1><div className="actions">{actions}</div>
      </header>}
      {children}
    </main>
  );
}
export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="sheet-body">
        <header><h2>{title}</h2><button className="icon" onClick={() => ref.current.close()} aria-label="Close"><X /></button></header>
        {children}
      </div>
    </dialog>
  );
}
export const Empty = ({ title, children }) => <div className="empty"><span className="empty-face"><Face avatar="t:lemon" moving /></span><b>{title}</b><div>{children}</div></div>;

/** Button that disables itself while its action runs and reports failures. */
export function Go({ onClick, children, className = 'btn', disabled, ...p }) {
  const { attempt } = useApp(), [busy, setBusy] = useState(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return <button type="button" className={className} disabled={disabled || busy} aria-busy={busy} {...p}
    onClick={async (e) => { e.stopPropagation(); setBusy(true); await attempt(onClick); if (alive.current) setBusy(false); }}>{children}</button>;
}
export function useLoad(path, deps = []) {
  const [data, setData] = useState(null), [error, setError] = useState('');
  const latest = useRef(''), shown = useRef('');
  const reload = useCallback(async () => {
    latest.current = path;
    try { const d = await get(path); if (latest.current === path) { shown.current = path; setData(d); setError(''); } } catch (e) { if (latest.current === path) { if (shown.current !== path) setData(null); setError(e.message); } }
  }, [path]);
  useEffect(() => { reload(); }, [reload, ...deps]);
  return { data, error, reload, setData };
}
/** Grey shapes the size of what's coming, so the page doesn't jump. */
const SHAPES = { rows: ['sk-row', 6], rooms: ['sk-row tall', 5], covers: ['sk-cover', 6], world: ['sk-row tall', 4], profile: ['sk-row', 5] };
export function Skeleton({ kind = 'rows' }) {
  const [shape, n] = SHAPES[kind], items = Array.from({ length: n }, (_, i) => <div key={i} className={shape}><i /><span><b /><b /></span></div>);
  return <div className={`sk sk-${kind}`} role="status" aria-label="Loading">{(kind === 'world' || kind === 'profile') && <div className="sk-hero" />}{kind === 'covers' ? <div className="covers">{items}</div> : items}</div>;
}
export function Loaded({ load, children, skeleton }) {
  if (load.error && !load.data) return <Empty title="Couldn’t load this"><p>{load.error}</p><button className="btn" onClick={load.reload}>Try again</button></Empty>;
  if (!load.data) return <Skeleton kind={skeleton} />;
  return children(load.data);
}
export const Tabs = ({ value, onChange, items }) => (
  <div className="tabs">{items.map(([id, label]) => <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{label}</button>)}</div>
);
export const UserRow = ({ user, sub, children }) => (
  <div className="row"><Link to={`/u/${user.id}`} className="row-main"><Avatar user={user} /><span><Name user={user} /><small>{sub ?? (user.profession || user.bio)}</small></span></Link>{children}</div>
);
const REASONS = ['Abuse or hate', 'Pretending to be someone else', 'Sexual content', 'Under 18', 'Scam or fraud', 'Spam', 'Something else'];
export function ReportSheet({ type, id, onClose }) {
  const { say } = useApp(), [reason, setReason] = useState(REASONS[0]), [details, setDetails] = useState('');
  return (
    <Sheet title={`Report this ${type}`} onClose={onClose}>
      <label>Reason<select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label>What happened? (optional)<textarea rows="3" maxLength="500" value={details} onChange={(e) => setDetails(e.target.value)} /></label>
      <Go onClick={async () => { await post('/reports', { type, id, reason, details }); say('Report sent. Our team will check it'); onClose(); }}>Send report</Go>
    </Sheet>
  );
}
