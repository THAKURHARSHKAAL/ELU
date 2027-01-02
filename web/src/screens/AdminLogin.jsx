import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { DEMO, post, session } from '../api.js';
import { useApp } from '../store.jsx';
import * as auth from '../login.js';
import { Go } from '../ui.jsx';
import { GoogleLogo } from './Login.jsx';

// Only for the test app, which has no server: its data never leaves the phone.
const TEST = { a: 'admin@elu.test', p: 'elu-admin' };
/** The team's own way in. It opens the admin side only, and turns everyone else away. */
export function AdminLogin() {
  const { config, refreshMe, say } = useApp(), nav = useNavigate(), fb = config.firebase, dev = DEMO || (!fb && config.devMode);
  const [f, setF] = useState(dev ? TEST : { a: '', p: '' }), [error, setError] = useState('');
  const put = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setError(''); };
  useEffect(() => { if (fb) auth.plugin(fb).catch(() => {}); }, [fb]);
  const enter = async (r) => { session.set(r.token, true); await refreshMe(); nav('/panel', { replace: true }); };
  const run = (fn) => async () => {
    setError('');
    try {
      if (dev) { if (f.a.trim().toLowerCase() !== TEST.a || f.p !== TEST.p) return setError('Wrong email or password'); return await enter(await post('/auth/dev', { name: 'admin', admin: true })); }
      if (!fb) return setError('Login isn’t set up on this server yet.');
      const t = await fn();
      if (t) await enter(await post('/auth/firebase', { idToken: t, admin: true }));
    } catch (e) { console.warn(e); auth.signOut(); session.set(null); const m = auth.loginError(e); if (m) setError(m); }
  };
  const email = run(() => auth.email(fb, f.a.trim(), f.p));
  return <main className="welcome admin-in">
    <ShieldCheck className="admin-mark" size={58} aria-hidden="true" />
    <h1>Admin login</h1><p>For the ELU team only.</p>
    <div className="stack glass">
      <label>Email<input type="email" autoComplete="username" autoCapitalize="none" value={f.a} onChange={put('a')} /></label>
      <label>Password<input type="password" autoComplete="current-password" value={f.p} onChange={put('p')} /></label>
      {error && <p className="admin-no" role="alert">{error}</p>}
      <Go disabled={!f.a || f.p.length < 6} onClick={email}>Log in as admin</Go>
      {!dev && <><Go className="btn google" onClick={run(() => auth.google(fb))}><GoogleLogo />Continue with Google</Go>
        <Go className="btn quiet" disabled={!f.a} onClick={async () => { try { await auth.resetPassword(fb, f.a.trim()); say('If this email has an account, a reset link is on its way'); } catch (e) { setError(auth.loginError(e) || ''); } }}>Forgot password</Go></>}
      {dev && <p>Test version: the test admin is already filled in. Tap Log in as admin.</p>}
    </div>
    <button className="help" onClick={() => nav('/', { replace: true })}>Back to the normal login</button>
  </main>;
}
