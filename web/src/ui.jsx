import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Crown, Gem, Bean, Coins, X } from 'lucide-react';
import { get, post } from './api.js';
import { useApp } from './store.jsx';

export const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
export const money = (paise) => (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0 });
export function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toLocaleDateString();
}
export const Avatar = ({ user, size = 44, live }) => (
  <span className={`avatar ${user?.frame || ''} ${live ? 'live' : ''}`} style={{ '--s': `${size}px`, '--tint': `var(--tint-${(Math.abs(user?.id || 0)) % 5})` }} aria-hidden="true">
    <span>{user?.avatar || '🙂'}</span>
  </span>
);
export const Name = ({ user }) => (
  <span className="name"><b>{user.name}</b>{user.vip && <Crown size={14} className="vip" aria-label="VIP" />}{user.level > 1 && <i className="level">Lv {user.level}</i>}</span>
);
const MONEY = { diamonds: Gem, beans: Bean, coins: Coins, stock: Gem };
export const Amount = ({ kind, n, size = 16 }) => { const I = MONEY[kind]; return <span className={`amount ${kind}`}><I size={size} aria-label={kind} />{typeof n === 'string' ? n : fmt(n)}</span>; };

export function Page({ title, back, actions, children, className = '' }) {
  const nav = useNavigate();
  return (
    <main className={`page ${className}`}>
      {title && <header className="top">
        {back && <button className="icon" onClick={() => (window.history.state?.idx > 0 ? nav(-1) : nav('/'))} aria-label="Back"><ArrowLeft /></button>}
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
export const Empty = ({ title, children }) => <div className="empty"><img src="/mascot.png" alt="" width="96" /><b>{title}</b><div>{children}</div></div>;

/** Button that disables itself while its action runs and reports failures. */
export function Go({ onClick, children, className = 'btn', disabled, ...p }) {
  const { attempt } = useApp(), [busy, setBusy] = useState(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return <button type="button" className={className} disabled={disabled || busy} aria-busy={busy} {...p}
    onClick={async (e) => { e.stopPropagation(); setBusy(true); await attempt(onClick); if (alive.current) setBusy(false); }}>{children}</button>;
}
export function useLoad(path, deps = []) {
  const [data, setData] = useState(null), [error, setError] = useState('');
  const latest = useRef('');
  const reload = useCallback(async () => {
    latest.current = path;
    try { const d = await get(path); if (latest.current === path) { setData(d); setError(''); } } catch (e) { if (latest.current === path) setError(e.message); }
  }, [path]);
  useEffect(() => { reload(); }, [reload, ...deps]);
  return { data, error, reload, setData };
}
export function Loaded({ load, children }) {
  if (load.error && !load.data) return <Empty title="Couldn’t load this"><p>{load.error}</p><button className="btn" onClick={load.reload}>Try again</button></Empty>;
  if (!load.data) return <div className="loading" role="status" aria-label="Loading" />;
  return children(load.data);
}
export const Tabs = ({ value, onChange, items }) => (
  <div className="tabs">{items.map(([id, label]) => <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{label}</button>)}</div>
);
export const UserRow = ({ user, sub, children }) => (
  <div className="row"><Link to={`/u/${user.id}`} className="row-main"><Avatar user={user} /><span><Name user={user} /><small>{sub ?? user.bio}</small></span></Link>{children}</div>
);
const REASONS = ['Abuse or hate', 'Sexual content', 'Under 18', 'Scam or fraud', 'Spam', 'Something else'];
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
