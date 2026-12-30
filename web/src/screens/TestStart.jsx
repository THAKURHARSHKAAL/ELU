import { useState } from 'react';
import { choose } from '../api.js';

/** First screen of the test APK. */
export function TestStart() {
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
    <main className="login">
      <div className="hero"><span className="orb a" /><span className="orb b" /><span className="orb c" /><img src="/c/hosts.webp" alt="" /></div>
      <h1>ELU</h1><p>Test version</p>
      <div className="stack">
        <button className="btn" onClick={() => choose('demo')}>Try the demo on this phone</button>
        <small>Works without internet. Only you, some demo friends and game bots. Your mic works, but there’s nobody to hear it. You can open the admin panel from the Me tab. Resets when the app closes.</small>
        <form className="dev" onSubmit={connect}>
          <label>Or connect to your ELU server<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="192.168.1.5:3000" inputMode="url" autoCapitalize="none" autoCorrect="off" required /></label>
          {err && <p role="alert">{err}</p>}
          <button className="btn ghost" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
        </form>
      </div>
    </main>
  );
}
