import { RoomIcon } from '../roomicon.jsx';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ImagePlus, Lock } from 'lucide-react';
import { post } from '../api.js';
import { COUNTRIES, flag } from '../countries.js';
import { photoUrl } from '../photo.js';
import { useApp } from '../store.jsx';
import { Go, PhotoButton, Sheet } from '../ui.jsx';
import { mine } from './Store.jsx';

export const CAT = { chat: 'Chat', music: 'Music', games: 'Games', karaoke: 'Karaoke', friends: 'Friends', pk: 'PK battle' };
const ICONS = ['☕', '🎵', '🎮', '🎤', '💬', '🌙', '🔥', '🌈', '🏏', '⚽', '📚', '🎬'];
const THEMES = { ocean: 'Ocean', dusk: 'Dusk', forest: 'Forest', ember: 'Ember', night: 'Night', berry: 'Berry' };

export function ThemePick({ value, onChange }) {
  const { me, config } = useApp(), nav = useNavigate(), extra = config.economy.store.filter((x) => x.kind === 'theme').map((x) => [x.id.slice(6), x.name, !mine(me, x)]);
  return <fieldset><legend>Theme</legend><div className="themes">{[...Object.entries(THEMES), ...extra].map(([id, l, locked]) => <button type="button" key={id} className={`th-${id}`} aria-pressed={id === value} aria-label={locked ? `${l}, in the store` : l} onClick={() => (locked ? nav('/store?tab=theme') : onChange(id))}>{locked && <Lock size={14} />}{l}</button>)}</div></fieldset>;
}
export const RoomCountry = ({ value, onChange }) => <label>Country<select value={value} onChange={(e) => onChange(e.target.value)}><option value="">My country</option>{COUNTRIES.map(([c]) => <option key={c} value={c}>{flag(c)} {c}</option>)}</select></label>;
/** Choose, change or remove a room's cover photo. */
export const RoomPhoto = ({ value, onChange }) => <div className="room-photo">{value && <img src={photoUrl(value)} alt="Room cover" />}<PhotoButton onDone={onChange}>{value ? 'Change cover' : 'Add a cover photo'}</PhotoButton>{value && <button type="button" className="btn quiet small" onClick={() => onChange('')}>Remove</button>}</div>;

export function CreateRoom({ onClose, country = '' }) {
  const nav = useNavigate(), { me } = useApp();
  const [f, setF] = useState({ title: `${me.name.slice(0, 17)}’s room`, rules: '', category: 'chat', emoji: '☕', country, theme: 'ocean', password: '', photo: '' });
  const put = (k) => (v) => setF((o) => ({ ...o, [k]: v })), type = (k) => (e) => put(k)(e.target.value);
  return (
    <Sheet title="Create my room" onClose={onClose}>
      <div className="new-room">
        <PhotoButton className={`cover-slot cat-${f.category}`} bare onDone={put('photo')}>{f.photo ? <img src={photoUrl(f.photo)} alt="Room cover. Tap to change" /> : <><i><RoomIcon e={f.emoji} /></i><small><ImagePlus size={15} />Add cover</small></>}</PhotoButton>
        <label>Name<input value={f.title} maxLength="24" onChange={type('title')} /><small className="count">{f.title.length}/24</small></label>
      </div>
      <label>Rules (optional)<textarea rows="2" maxLength="100" value={f.rules} onChange={type('rules')} placeholder="Be kind. Ask before you take a seat." /><small className="count">{f.rules.length}/100</small></label>
      <details className="more"><summary>More options</summary><div className="stack">
        <fieldset className="faces"><legend>Icon</legend>{ICONS.map((x) => <button type="button" key={x} aria-pressed={x === f.emoji} aria-label={`Icon ${x}`} onClick={() => put('emoji')(x)}><RoomIcon e={x} /></button>)}</fieldset>
        <ThemePick value={f.theme} onChange={put('theme')} />
        <div className="grid2"><label>Type<select value={f.category} onChange={type('category')}>{Object.entries(CAT).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label><RoomCountry value={f.country} onChange={put('country')} /></div>
        <label>Password (optional)<input value={f.password} maxLength="32" onChange={type('password')} placeholder="Leave empty for an open room" autoComplete="off" /></label>
      </div></details>
      <Go disabled={!f.title.trim()} onClick={async () => { const r = await post('/rooms', { ...f, password: f.password || undefined }); nav(`/room/${r.id}`); }}>Create</Go>
    </Sheet>
  );
}
