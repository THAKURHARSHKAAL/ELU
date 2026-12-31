import { useState } from 'react';
import { choose } from '../api.js';
import { Friends, Mascot3D } from '../Mascot3D.jsx';
import { LangPill, MusicPill, useLang, useTune } from '../Extras.jsx';

/** First screen of the test APK. */
export function TestStart() {
  useLang(); useTune('home');
  const [url, setUrl] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const connect = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const base = (/^https?:\/\//.test(url.trim()) ? url.trim() : `http://${url.trim()}`).replace(/\/+$/, '');
    try {
      const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(8000) });
      if (!(await r.json()).ok) throw new Error();
      choose(base);
    } catch { setErr('No ELU server answered there. Check the address, and that the phone is on the same Wi-Fi'); setBusy(false); }
  };
  return (
    <main className="welcome">
      <div className="corner"><LangPill /><MusicPill /></div>
      <h1>ELU</h1><p>Test version</p>
      <div className="stage"><Friends /><Mascot3D /></div>
      <div className="stack glass">
        <button className="btn" onClick={() => choose('demo')}>Try the demo on this phone</button>
        <small>Works without internet. Demo friends and game bots play along. Nobody can hear your mic. Everything resets when the app closes.</small>
        <form className="dev" onSubmit={connect}>
          <label>Or connect to your ELU server<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="192.168.1.5:3000" inputMode="url" autoCapitalize="none" autoCorrect="off" required /></label>
          {err && <p role="alert">{err}</p>}
          <button className="btn ghost" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
        </form>
      </div>
    </main>
  );
}
