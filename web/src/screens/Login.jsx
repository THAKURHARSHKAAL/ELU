import { useEffect, useRef, useState } from 'react';
import { FlaskConical, Mail, Smartphone, Ticket, UserRound, VenetianMask } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DEMO, PANEL, api, post, session } from '../api.js';
import { useApp } from '../store.jsx';
import * as auth from '../login.js';
import { Avatar, Face, Go, PhotoButton, Tick, typedId } from '../ui.jsx';
import { Dob } from '../Dob.jsx';
import { Legal } from '../legal.jsx';
import { PEOPLE, character } from '../characters.js';
import { Person } from '../Person.jsx';
import { COUNTRIES, POPULAR, flag } from '../countries.js';
import { Friends, Mascot3D } from '../Mascot3D.jsx';
import { LangPick, LangPill, MusicPill } from '../Extras.jsx';
import { getLang, langChosen, langsOf, setLang, tr } from '../i18n/index.js';
import { play } from '../sfx.js';

export const GoogleLogo = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1C42.700 36.800 45 31.200 45 24.500z" /><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.700A22 22 0 0 0 24 46z" /><path fill="#FBBC05" d="M11.800 28.300a13 13 0 0 1 0-8.500v-5.700H4.500a22 22 0 0 0 0 19.900z" /><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.500 14.100l7.300 5.700c1.700-5.200 6.500-9 12.200-9z" /></svg>;
const F = () => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M24 12a12 12 0 1 0-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.900v8.400A12 12 0 0 0 24 12z" /></svg>;

export function Login() {
  const { config, refreshMe, say } = useApp();
  const [mode, setMode] = useState(''), [dial, setDial] = useState('+91 India'), [num, setNum] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(null), [name, setName] = useState(''), [mail, setMail] = useState({ a: '', p: '' }), [page, setPage] = useState('');
  const fb = config.firebase, full = `${dial.split(' ')[0]}${num.replace(/\D/g, '').replace(/^0+/, '')}`;
  useEffect(() => { if (fb) auth.plugin(fb).catch(() => {}); }, [fb]); // load early so the login window opens straight from the tap
  const enter = async (r) => { session.set(r.token); play('login'); await refreshMe(); };
  // The test app has no server or Firebase. It makes an account that stays on this phone, and says so.
  const local = async (who) => { await enter(await post('/auth/dev', { name: who.slice(0, 24) })); say('Test account. It stays on this phone'); };
  const run = (fn, who) => async () => {
    if (DEMO) return who ? local(who) : say('This works once ELU has its server');
    if (!fb) return say('This login starts working once ELU’s Firebase settings are added', 'error');
    try { const t = await fn(); if (t) await enter(await post('/auth/firebase', { idToken: t })); }
    catch (e) { console.error(e); const m = auth.loginError(e); if (m) say(m, 'error'); }
  };
  const sendCode = DEMO ? () => setSent({ test: true }) : run(async () => { const r = await auth.phone(fb, full); if (r.token) return r.token; setSent(r); });
  const back = <button className="btn quiet" onClick={() => { setMode(''); setSent(null); setCode(''); }}>Other ways to log in</button>;
  const soon = <p>Login isn’t set up on this server yet.</p>;
  return (
    <main className="welcome">
      <div className="corner"><LangPill /><MusicPill /></div>
      <h1>ELU</h1><p>Voice rooms, games and new friends.</p>
      <div className="stage"><Friends /><Mascot3D /></div>
      <div className="stack glass">
        {mode === 'phone' ? (sent ? <>
          <label>{sent.test ? `Code for ${full}` : `Code sent to ${full}`}<input className="otp" inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
          {sent.test && <p>Test version: no SMS is sent. Type any 6 numbers.</p>}
          <Go disabled={code.length !== 6} onClick={run(() => sent.confirm(code), full)}>Log in</Go>
          <button className="btn quiet" onClick={() => { setSent(null); setCode(''); }}>Change number</button>
        </> : <>
          <fieldset><legend>Mobile number</legend><div className="phone">
            <select aria-label="Country code" value={dial} onChange={(e) => setDial(e.target.value)}>{COUNTRIES.map(([c, , d]) => <option key={c} value={`${d} ${c}`}>{flag(c)} {d}</option>)}</select>
            <input type="tel" aria-label="Mobile number" autoComplete="tel-national" value={num} onChange={(e) => setNum(e.target.value)} placeholder="98765 43210" autoFocus />
          </div></fieldset>
          <Go disabled={full.length < 8} onClick={sendCode}>Send code</Go>{back}
        </>) : mode === 'email' ? <>
          <label>Email<input type="email" autoComplete="email" autoCapitalize="none" value={mail.a} onChange={(e) => setMail({ ...mail, a: e.target.value })} autoFocus /></label>
          <label>Password<input type="password" autoComplete="current-password" value={mail.p} onChange={(e) => setMail({ ...mail, p: e.target.value })} /></label>
          <Go disabled={!mail.a || mail.p.length < 6} onClick={run(() => auth.email(fb, mail.a.trim(), mail.p), mail.a.trim())}>Log in</Go>
          <Go className="btn ghost" disabled={!mail.a || mail.p.length < 6} onClick={run(() => auth.email(fb, mail.a.trim(), mail.p, true), mail.a.trim())}>Create account</Go>
          <div className="split"><Go className="btn quiet" disabled={!mail.a} onClick={run(async () => { await auth.resetPassword(fb, mail.a.trim()); say('If this email has an account, a reset link is on its way'); })}>Forgot password</Go><button className="btn quiet" onClick={() => setMode('')}>Back</button></div>
        </> : mode === 'dev' ? <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await enter(await post('/auth/dev', { name })); } catch (x) { say(x.message, 'error'); } }}>
          <label>Test login (only while building)<input value={name} onChange={(e) => setName(e.target.value)} maxLength="24" placeholder="Any name, or admin" autoFocus required /></label>
          <button className="btn">Enter</button>{back}
        </form> : !fb && !config.devMode ? soon : <>
          <Go className="btn google" onClick={run(() => auth.google(fb), 'google')}><GoogleLogo />Continue with Google</Go>
          <Go className="btn facebook" onClick={run(() => auth.facebook(fb), 'facebook')}><F />Continue with Facebook</Go>
          <div className="or"><span>or</span></div>
          <div className="rounds">
            <button onClick={() => setMode('phone')}><i><Smartphone /></i>Mobile</button>
            <button onClick={() => setMode('email')}><i><Mail /></i>Email</button>
            <Go className="" onClick={run(() => auth.x(fb), 'x')}><i><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.200 2.300h3.300l-7.200 8.200L22.800 21.800h-6.600l-5.200-6.800-6 6.800H1.700l7.700-8.800L1.200 2.300H8l4.700 6.200zm-1.200 17.500h1.800L7 4.100H5z" /></svg></i>X</Go>
            {config.devMode && !DEMO && <button onClick={() => setMode('dev')}><i><FlaskConical /></i>Test</button>}
          </div>
        </>}
      </div>
      {DEMO && <small className="login-note">Test version: no server is connected yet, so accounts stay on this phone.</small>}
      <button className="help" onClick={() => setPage('help')}>Having problems?</button>
      <small>By continuing you confirm you are 18 or older and agree to the <button onClick={() => setPage('terms')}>Terms of Service</button> and <button onClick={() => setPage('privacy')}>Privacy Policy</button>.</small>
      {PANEL && <Link className="help admin-door" to="/panel">Admin login</Link>}
      {page && <Legal page={page} onClose={() => setPage('')} />}
    </main>
  );
}

const FACES = ['🙂', '😎', '🥳', '🤠', '👻', '🐯', '🦁', '🐵', '🐧', '🦄', '🐙', '🦋', '🌸', '🌙', '⚡', '🔥', '🎧', '👑'];
function PickFace({ value, onPick }) {
  const { me, config } = useApp(), mine = character(value);
  return (
    <fieldset className="pick"><legend>Your photo or avatar</legend>
      <div className="pick-stage">{mine ? <Person avatar={value} /> : value.startsWith('p:') ? <Avatar user={{ avatar: value }} size={170} /> : <span>{value}</span>}<b>{mine ? `${mine.name}, the ${mine.what}` : value.startsWith('p:') ? 'Your photo' : 'Emoji'}</b></div>
      <PhotoButton onDone={(id) => onPick(`p:${id}`)}>Use my photo</PhotoButton>
      <div className="pick-grid">{PEOPLE.map((c) => {
        const id = `c:${c.id}`, locked = config.premiumAvatars.includes(id) && !me.verified && me.avatar !== id;
        return <button type="button" key={id} aria-pressed={id === value} disabled={locked} aria-label={`${c.name}, ${c.what}${locked ? ', verified members only' : ''}`} onClick={() => onPick(id)}><Face avatar={id} />{locked && <Tick size={20} />}</button>;
      })}</div>
      {!me.verified && <small>Avatars with a badge are for verified members.</small>}
      <details><summary>Use an emoji instead</summary><div className="faces">{FACES.map((x) => <button type="button" key={x} aria-pressed={x === value} aria-label={`Avatar ${x}`} onClick={() => onPick(x)}>{x}</button>)}</div></details>
    </fieldset>
  );
}
const GENDERS = [['male', 'Male', <Face key="m" avatar="c:kabir" />], ['female', 'Female', <Face key="f" avatar="c:meera" />], ['', 'Secret', <VenetianMask key="s" size={34} />]];
const Gender = ({ value, onPick }) => <fieldset className="gender"><legend>Gender</legend><div>{GENDERS.map(([id, l, pic]) => <button type="button" key={l} aria-pressed={id === value} onClick={() => onPick(id)}><i>{pic}</i>{l}</button>)}</div></fieldset>;

export function ProfileForm({ onDone }) {
  const { me, setMe, say, config } = useApp();
  const [f, setF] = useState({ name: me.name || '', avatar: me.avatar, bio: me.bio, country: me.country, gender: me.gender, handle: me.handle || '', profession: me.profession, link: me.link, cover: me.cover });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      try { setMe(await api('PUT', '/me', f)); onDone?.(); } catch (x) { say(x.message, 'error'); }
    }}>
      <PickFace value={f.avatar} onPick={(avatar) => setF((o) => ({ ...o, avatar }))} />
      <label>Name<input value={f.name} onChange={set('name')} maxLength="24" required /></label>
        <label>Username<input value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '') })} maxLength="20" placeholder="your.name" autoCapitalize="none" autoCorrect="off" /><small>Friends can find you with @{f.handle || 'your.name'}</small></label>
        <label>Profession<select value={f.profession} onChange={set('profession')}><option value="">None, personal account</option>{config.professions.map((p) => <option key={p}>{p}</option>)}</select><small>Choosing one turns on a professional account with weekly numbers.</small></label>
        <Gender value={f.gender} onPick={(gender) => setF({ ...f, gender })} />
      <label>About you<textarea rows="3" maxLength="160" value={f.bio} onChange={set('bio')} /></label>
        <label>Link<input value={f.link} onChange={set('link')} maxLength="200" inputMode="url" placeholder="example.com/me" autoCapitalize="none" autoCorrect="off" /></label>
        <fieldset><legend>Cover</legend><div className="cover-pick">{config.covers.map((c) => <button type="button" key={c} className={`cv-${c}`} aria-pressed={c === f.cover} aria-label={`${c} cover`} onClick={() => setF({ ...f, cover: c })} />)}</div></fieldset>
      <label>Country<select value={f.country} onChange={set('country')}><option value="">Choose</option>{[...new Set([f.country, ...COUNTRIES.map((c) => c[0])])].filter(Boolean).map((c) => <option key={c} value={c}>{flag(c)} {c}</option>)}</select></label>
      <button className="btn">Save</button>
    </form>
  );
}
/** Two steps after the first login: country, then the rest. */
// Changing the language draws every screen again, so the sign-up answers are kept here.
let draft = {};
export function Setup() {
  const { me, setMe, say } = useApp(); if (draft.id !== me.id) draft = { id: me.id };
  const [step, setStep] = useState(draft.step || 1), shown = useRef(draft.step), [find, setFind] = useState(''), picked = useRef(langChosen());
  const [f, setF] = useState(draft.f || { name: me.name || '', avatar: /^[pc]:/.test(me.avatar) ? me.avatar : 'c:meera', country: me.country, gender: '', birthdate: '', inviteCode: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (names) => <div className="lands">{names.map((c) => <button type="button" key={c} aria-pressed={c === f.country} onClick={() => { setF({ ...f, country: c }); if (!picked.current) { const [l] = langsOf(c); setLang(l, false); } }}><i>{flag(c)}</i>{c}</button>)}</div>;
  const q = find.trim().toLowerCase(), all = COUNTRIES.map((c) => c[0]);
  draft.f = f; draft.step = step;
  useEffect(() => { if (shown.current !== step) scrollTo(0, 0); shown.current = step; }, [step]);
  return (
    <main className="welcome signup">
      <ol className="steps" aria-label={`Step ${step} of 2`}><li className="on">1</li><li className={step === 2 ? 'on' : ''}>2</li></ol>
      {step === 1 ? <div className="glass stack">
        <h2>Where are you from?</h2>
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search countries" aria-label="Search countries" />
        {q ? pick(all.filter((c) => c.toLowerCase().includes(q) || tr(c).toLowerCase().includes(q))) : <><h3>Popular</h3>{pick(POPULAR)}<h3>All countries</h3>{pick(all.filter((c) => !POPULAR.includes(c)))}</>}
        <div className="stick">{f.country && <div className="lang-here"><LangPick key={f.country} country={f.country} /></div>}<button className="btn" disabled={!f.country} onClick={() => { setLang(getLang()); setStep(2); }}>{f.country ? `Next, ${f.country}` : 'Choose your country'}</button></div>
      </div> : <form className="glass stack" onSubmit={async (e) => { e.preventDefault(); if (!f.birthdate) { say('Enter your date of birth', 'error'); e.target.querySelector('.dob input').focus(); return; } try { setMe(await api('PUT', '/me', { ...f, inviteCode: f.inviteCode || undefined })); } catch (x) { say(x.message, 'error'); } }}>
        <h2>Tell us about you</h2>
        <PickFace value={f.avatar} onPick={(avatar) => setF((o) => ({ ...o, avatar }))} />
        <Gender value={f.gender} onPick={(gender) => setF({ ...f, gender })} />
        <label>Name<span className="with"><UserRound size={20} /><input value={f.name} onChange={set('name')} maxLength="24" autoComplete="nickname" required /></span></label>
        <Dob value={f.birthdate} onChange={(birthdate) => setF((o) => ({ ...o, birthdate }))} />
        <label>Invitation code (optional)<span className="with"><Ticket size={20} /><input value={f.inviteCode} onChange={(e) => setF({ ...f, inviteCode: typedId(e.target.value) })} placeholder="48291057" inputMode="numeric" autoComplete="off" spellCheck="false" /></span><small>Your friend’s ELU ID. You both get free coins.</small></label>
        <button className="btn">Enter ELU</button><button type="button" className="btn quiet" onClick={() => setStep(1)}>Back</button>
      </form>}
    </main>
  );
}
