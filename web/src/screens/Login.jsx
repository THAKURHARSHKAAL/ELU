import { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { TEST_BUILD, api, choose, post, session } from '../api.js';
import { useApp } from '../store.jsx';
import * as auth from '../login.js';
import { Go } from '../ui.jsx';

const G = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1C42.700 36.800 45 31.200 45 24.500z" /><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.700A22 22 0 0 0 24 46z" /><path fill="#FBBC05" d="M11.800 28.300a13 13 0 0 1 0-8.500v-5.700H4.500a22 22 0 0 0 0 19.900z" /><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.500 14.100l7.300 5.700c1.700-5.200 6.500-9 12.200-9z" /></svg>;
const F = () => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M24 12a12 12 0 1 0-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.900v8.400A12 12 0 0 0 24 12z" /></svg>;

export function Login() {
  const { config, refreshMe, say } = useApp();
  const [mode, setMode] = useState(''), [num, setNum] = useState('+91 '), [code, setCode] = useState(''), [sent, setSent] = useState(null), [name, setName] = useState('');
  const fb = config.firebase;
  useEffect(() => { if (fb) auth.plugin(fb).catch(() => {}); }, [fb]); // load early so the login window opens straight from the tap
  const enter = async (r) => { session.set(r.token); await refreshMe(); };
  const run = (fn) => async () => {
    try { const t = await fn(); if (t) await enter(await post('/auth/firebase', { idToken: t })); }
    catch (e) { console.error(e); const m = auth.loginError(e); if (m) say(m, 'error'); }
  };
  const sendCode = run(async () => { const r = await auth.phone(fb, num.replace(/[^\d+]/g, '')); if (r.token) return r.token; setSent(r); });
  return (
    <main className="login">
      {TEST_BUILD && <button className="btn quiet" onClick={() => choose(null)}>Change demo or server</button>}
      <div className="hero"><span className="orb a" /><span className="orb b" /><span className="orb c" /><img src="/mascot.png" alt="" /></div>
      <h1>ELU</h1><p>Voice rooms, games and new friends.</p>
      <div className="stack">
        {mode === 'phone' ? (sent ? <>
          <label>Code from the SMS<input inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
          <Go disabled={code.length !== 6} onClick={run(() => sent.confirm(code))}>Log in</Go>
          <button className="btn ghost" onClick={() => { setSent(null); setCode(''); }}>Change number</button>
        </> : <>
          <label>Phone number with country code<input type="tel" autoComplete="tel" value={num} onChange={(e) => setNum(e.target.value)} placeholder="+91 98765 43210" autoFocus /></label>
          <Go disabled={num.replace(/\D/g, '').length < 8} onClick={sendCode}>Send code</Go>
          <button className="btn ghost" onClick={() => setMode('')}>Other ways to log in</button>
        </>) : <>
          {fb && <>
            <Go className="btn google" onClick={run(() => auth.google(fb))}><G />Continue with Google</Go>
            <Go className="btn facebook" onClick={run(() => auth.facebook(fb))}><F />Continue with Facebook</Go>
            <button className="btn ghost" onClick={() => setMode('phone')}><Phone size={20} />Continue with phone</button>
          </>}
          {config.devMode && <form className="dev" onSubmit={async (e) => { e.preventDefault(); try { await enter(await post('/auth/dev', { name })); } catch (x) { say(x.message, 'error'); } }}>
            <label>Test login (only while building)<input value={name} onChange={(e) => setName(e.target.value)} maxLength="24" placeholder="Any name, or admin" required /></label>
            <button className="btn">Enter</button>
          </form>}
          {!fb && !config.devMode && <p>Login isn’t set up on this server yet.</p>}
        </>}
      </div>
      <small>ELU is for people aged 18 and over.</small>
    </main>
  );
}

export const FACES = ['🙂', '😎', '🥳', '🤠', '👻', '🦊', '🐼', '🐯', '🦁', '🐸', '🐵', '🐧', '🦄', '🐙', '🦋', '🌸', '🌙', '⚡', '🔥', '🎧', '🎮', '👑', '🍉', '🚀'];
export function ProfileForm({ first, onDone }) {
  const { me, setMe, say } = useApp();
  const [f, setF] = useState({ name: me.name || '', avatar: me.avatar, bio: me.bio, country: me.country, birthdate: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      try { setMe(await api('PUT', '/me', { ...f, birthdate: f.birthdate || undefined })); onDone?.(); } catch (x) { say(x.message, 'error'); }
    }}>
      <fieldset className="faces"><legend>Pick your face</legend>{FACES.map((x) => <button type="button" key={x} aria-pressed={x === f.avatar} aria-label={`Avatar ${x}`} onClick={() => setF({ ...f, avatar: x })}>{x}</button>)}</fieldset>
      <label>Name<input value={f.name} onChange={set('name')} maxLength="24" required /></label>
      {first && <label>Date of birth<input type="date" value={f.birthdate} onChange={set('birthdate')} required /><small>You must be 18 or older. Nobody else sees this.</small></label>}
      <label>About you<textarea rows="2" maxLength="160" value={f.bio} onChange={set('bio')} /></label>
      <label>Country<input value={f.country} onChange={set('country')} maxLength="40" autoComplete="country-name" /></label>
      <button className="btn">{first ? 'Start' : 'Save'}</button>
    </form>
  );
}
export const Setup = () => <main className="page setup"><h1>Your profile</h1><ProfileForm first /></main>;
