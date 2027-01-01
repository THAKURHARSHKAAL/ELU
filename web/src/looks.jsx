// How things from the store look: frame ornaments, entry banners, chat bubbles and room themes. All drawn for ELU.
import { CalendarCheck, Check, Crown as CrownIcon, Gem, Gift, Heart, HeartHandshake, House, Mic, PartyPopper, PenLine, Sparkles, Trophy, UserPlus, Users } from 'lucide-react';
import { Face } from './ui.jsx';
import { BADGES } from '../../server/src/medals.js';
import { mediaUrl } from './media.js';
import { EMOJIS } from '../../server/src/reactions.js';

// ---- Things added in the admin panel: two colours and an emoji, turned into styles ----
const ICONS = new Map(), PICTURES = new Map(), SHAPE = new Map();
/** A room's wallpaper: ELU's own, one from the admin panel, or the host's picture ('m:' and its id). */
export const wallUrl = (id) => (!id ? '' : id.startsWith('m:') ? mediaUrl(id.slice(2)) : PICTURES.has(id) ? mediaUrl(PICTURES.get(id)) : `/walls/${id.slice(5)}.webp`);
/** A seat's picture. Ones from the admin panel are their emoji on a glowing ring. */
export const SeatArt = ({ id }) => (ICONS.has(id) ? <i className="seat-icon">{ICONS.get(id)}</i> : <img className="seat-art" src={`/seats/${id.slice(5)}.webp`} alt="" draggable="false" />);
const dark = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 < 140; };
export function cssOf({ id, kind, look: l }) {
  if (!l || ![l.a, l.b].every((c) => /^#[0-9a-f]{6}$/i.test(c)) || !/^[\w-]+$/.test(id)) return '';
  if (kind === 'frame') return `.${id} { --f: conic-gradient(${l.a}, ${l.b}, ${l.a}, ${l.b}, ${l.a}); }`;
  if (kind === 'entry') return `.${id} { --e: linear-gradient(100deg, ${l.a}, ${l.b}); }`;
  if (kind === 'wall') return '';
  if (kind === 'ring') return `.${id} { --ring: ${l.a}; --ring2: ${l.b}; }`;
  if (kind === 'page') return `.ig-cover.${id}, .page-preview.${id} { --cv: radial-gradient(90% 70% at 50% 100%, ${l.b}, #0000), linear-gradient(160deg, ${l.a}, ${l.b}); }`;
  if (kind === 'card') return `.cp-card.${id}, .cp-hero.${id}, .card-preview.${id} { background: radial-gradient(circle at 90% 0, rgb(255 255 255 / .35), #0000 45%), linear-gradient(125deg, ${l.a}, ${l.b}); color: ${dark(l.a) || dark(l.b) ? '#fff' : '#22202e'}; }`;
  if (kind === 'box') return `.${id} { --b1: ${l.a}; --b2: ${l.b}; }`;
  if (kind === 'plate') return `.plate.${id} { background: linear-gradient(100deg, ${l.a}, ${l.b}); color: ${dark(l.a) || dark(l.b) ? '#fff' : '#22202e'}; }`;
  if (kind === 'seat') return `.sk-${id} { --sk: ${l.a}; --sk2: ${l.b}; }`;
  if (kind === 'bubble') return `.say.${id}, .log .say.${id} { background: linear-gradient(120deg, ${l.a}, ${l.b}); color: ${dark(l.a) && dark(l.b) ? '#fff' : '#152330'}; box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .55); }`;
  return `.th-${id.slice(6)} { --t1: ${l.a}; --t2: ${l.b}; } main.live.th-${id.slice(6)}, .room-preview.th-${id.slice(6)} { background: radial-gradient(90% 40% at 50% 8%, ${l.b}, #0000), linear-gradient(${l.a}, ${l.b} 60%, ${l.a}); }`;
}
export function StoreLooks({ items }) {
  const own = items.filter((x) => x.look);
  for (const x of own) { if (x.picture) PICTURES.set(x.id, x.picture); else if (x.look.icon) ICONS.set(x.id, x.look.icon); if (x.look.orn) SHAPE.set(x.id, x.look); }
  return own.length ? <style>{own.map(cssOf).join('\n')}</style> : null;
}

const Crown = ({ a, b, gem }) => <g><path d="M31-4l8 9L50-10 61 5l8-9-3 20H34z" fill={a} stroke={b} strokeWidth="1.8" strokeLinejoin="round" /><path d="M34 12h32v5H34z" fill={b} /><circle cx="50" cy="7" r="3.4" fill={gem} /><circle cx="50" cy="-11" r="2.6" fill={gem} /><circle cx="31" cy="-5" r="2.2" fill={a} /><circle cx="69" cy="-5" r="2.2" fill={a} /></g>;
const Flower = ({ x, y, s = 1, c, m = '#fff2b8' }) => <g transform={`translate(${x} ${y}) scale(${s})`}>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cy="-7" rx="4.6" ry="7" fill={c} transform={`rotate(${r})`} />)}<circle r="3.6" fill={m} /></g>;
const Star = ({ x, y, s = 1, c = '#fff6cf', d = 0 }) => <path className="twinkle" style={{ animationDelay: `${d}s` }} d={`M${x} ${y - 9 * s}q${1.6 * s} ${7.4 * s} ${9 * s} ${9 * s}q${-7.4 * s} ${1.6 * s} ${-9 * s} ${9 * s}q${-1.6 * s} ${-7.4 * s} ${-9 * s} ${-9 * s}q${7.4 * s} ${-1.6 * s} ${9 * s} ${-9 * s}`} fill={c} stroke="#7b6be0" strokeWidth=".8" />;
const Leaf = ({ x, y, r, c }) => <path d="M0 0q7-9 16-6-3 9-16 6" fill={c} transform={`translate(${x} ${y}) rotate(${r})`} />;
const Flame = ({ x, y, s, r = 0, d = 0 }) => <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><g className="flicker" style={{ animationDelay: `${d}s` }}><path d="M0 6C-8 2-7-6-1-15c0 5 3 5 4 1 5 6 5 17-3 20" fill="#ff7a2e" /><path d="M0 5c-4-2-4-6-1-10 3 3 5 7 1 10" fill="#ffd95e" /></g></g>;
const Curl = ({ x, y, s = 1, f = 1, c }) => <path transform={`translate(${x} ${y}) scale(${s * f} ${s})`} d="M-14 8C-12-4 0-10 8-4c5 4 1 10-3 8 2-6-6-5-7 1 0 3 1 3 2 3z" fill={c} stroke="#e8fbff" strokeWidth="1.2" />;

const ORNAMENT = {
  'frame-petal': <><Leaf x={8} y={82} r={20} c="#3f9e6c" /><Leaf x={18} y={96} r={-10} c="#57b983" /><Flower x={12} y={86} s={1.15} c="#ff9ec4" /><Flower x={28} y={98} s={0.8} c="#ffc3da" /><Leaf x={82} y={16} r={200} c="#57b983" /><Flower x={89} y={14} s={1} c="#ffb0cf" /></>,
  'frame-wave': <><Curl x={16} y={92} c="#2a9fd6" /><Curl x={36} y={99} s={0.8} c="#5cc6ea" /><Curl x={88} y={84} s={0.95} f={-1} c="#1f86c4" /><circle cx="93" cy="20" r="4" fill="#d9f6ff" stroke="#5cc6ea" strokeWidth="1.4" /><circle cx="84" cy="9" r="2.4" fill="#d9f6ff" stroke="#5cc6ea" /></>,
  'frame-ember': <><Flame x={50} y={0} s={1.25} /><Flame x={32} y={5} s={0.95} r={-18} d={0.2} /><Flame x={68} y={5} s={0.95} r={18} d={0.35} /></>,
  'frame-star': <><Star x={88} y={14} s={1.25} /><Star x={10} y={76} s={1} d={0.5} /><Star x={18} y={16} s={0.65} d={0.9} c="#ffe08a" /><Star x={92} y={74} s={0.6} d={1.2} c="#ffe08a" /></>,
  'frame-vip1': <Crown a="#e9f0f5" b="#8296a5" gem="#5bc9e8" />,
  'frame-vip2': <><Leaf x={2} y={70} r={60} c="#e5ac26" /><Leaf x={7} y={83} r={35} c="#f2c651" /><Leaf x={98} y={70} r={100} c="#e5ac26" /><Leaf x={93} y={84} r={125} c="#f2c651" /><Crown a="#ffe08a" b="#b97d0a" gem="#e5486f" /></>,
  'frame-vip3': <><path d="M20 12C8 2-4 6-10 14c8-2 12 0 14 4-5-1-8 0-10 3 8 0 14 4 22-2z" fill="#d9c8ff" stroke="#8f74ee" strokeWidth="1.4" /><path d="M80 12c12-10 24-6 30 2-8-2-12 0-14 4 5-1 8 0 10 3-8 0-14 4-22-2z" fill="#d9c8ff" stroke="#8f74ee" strokeWidth="1.4" /><Crown a="#cdb6ff" b="#6a4ddb" gem="#8ee9d8" /><Star x={94} y={80} s={0.8} d={0.6} /></>,
  'frame-pass': <g><path d="M34 88l-9 15 10-2 5 8 7-15zM66 88l9 15-10-2-5 8-7-15z" fill="#e5679c" /><path d="M50 80a12 12 0 1 1-8 21l-6 2 2-6a12 12 0 0 1 12-17" fill="#ffd672" stroke="#b97d0a" strokeWidth="1.6" /><path d="M50 85.500l2 4.300 4.700.500-3.500 3.200 1 4.600-4.200-2.300-4.200 2.300 1-4.600-3.500-3.200 4.700-.500z" fill="#fff" /></g>,
};
/** Ornaments that take a frame's own two colours. */
const SHAPES = {
  laurel: (a, b) => <>{[0, 1, 2, 3, 4].map((i) => { const t = (130 + i * 21) * Math.PI / 180, x = 50 + 54 * Math.cos(t), y = 50 + 54 * Math.sin(t) * -1 + 0; return <g key={i}><ellipse cx={x} cy={100 - y} rx="4" ry="9" fill={i % 2 ? a : b} stroke={b} strokeWidth=".8" transform={`rotate(${-26 + i * 21} ${x} ${100 - y})`} /><ellipse cx={100 - x} cy={100 - y} rx="4" ry="9" fill={i % 2 ? a : b} stroke={b} strokeWidth=".8" transform={`rotate(${26 - i * 21} ${100 - x} ${100 - y})`} /></g>; })}<path d="M50 92l3.400 6.800 7.600 1.100-5.500 5.300 1.300 7.500-6.800-3.500-6.800 3.500 1.300-7.500-5.500-5.300 7.600-1.100z" fill={a} stroke={b} strokeWidth="1.400" /></>,
  wings: (a, b) => <>{[1, -1].map((f) => <g key={f} transform={`translate(${f === 1 ? 0 : 100} 0) scale(${f} 1)`}>{[0, 1, 2, 3].map((i) => <path key={i} d={`M9 ${64 - i * 9}C-6 ${64 - i * 11} ${-22 + i * 2} ${50 - i * 15} ${-24 + i * 4} ${36 - i * 15}C${-10 + i * 2} ${44 - i * 11} 4 ${46 - i * 9} 11 ${52 - i * 9}z`} fill={i % 2 ? b : a} stroke={b} strokeWidth="1" />)}</g>)}<path d="M50 92l9 9-9 12-9-12z" fill={a} stroke={b} strokeWidth="1.600" /></>,
  hearts: (a, b) => <>{[[84, 10, 1.3, 0], [98, 30, 0.8, 0.4], [8, 84, 1.1, 0.7], [22, 98, 0.7, 0.2]].map(([x, y, s, d]) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><path className="twinkle" style={{ animationDelay: `${d}s` }} d="M0 8C-12 0-9-9-3-9c2 0 3 2 3 3 0-1 1-3 3-3 6 0 9 9-3 17z" fill={x % 4 ? a : b} stroke="#fff" strokeWidth="1" /></g>)}</>,
  stars: (a, b) => <>{[[50, -4, 1.2, 0], [28, 3, 0.8, 0.3], [72, 3, 0.8, 0.6], [10, 86, 0.9, 0.9], [90, 86, 0.9, 0.5]].map(([x, y, s, d]) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><path className="twinkle" style={{ animationDelay: `${d}s` }} d="M0-10l2.900 6.400 7 .700-5.200 4.700 1.500 6.900L0 5.200l-6.200 3.500 1.500-6.900-5.200-4.700 7-.700z" fill={a} stroke={b} strokeWidth="1.400" /></g>)}</>,
  royal: (a, b) => <>{SHAPES.wings(a, b)}<Crown a={a} b={b} gem="#fff" /></>,
};
const shaped = (frame) => { const l = SHAPE.get(frame); return l && SHAPES[l.orn]?.(l.a, l.b); };
export const Ornament = ({ frame }) => { const i = ICONS.get(frame), own = ORNAMENT[frame] || shaped(frame); return own || i ? <svg className="orn" viewBox="0 0 100 100" aria-hidden="true" translate="no">{own || <><text x="-2" y="100" fontSize="30">{i}</text><text x="74" y="22" fontSize="24">{i}</text></>}</svg> : null; };

const HERO = { 'entry-comet': 'leo', 'entry-petals': 'claire', 'entry-popo': 'arjun', 'entry-draco': 'zoya', 'entry-regal': 'rayan', 'entry-nova': 'nova', 'entry-disco': 'jay' };
/** The strip that slides across a room when someone with an entry effect walks in. */
export const EntryBanner = ({ id, line, user, still }) => (
  <div className={`entry ${id} ${still ? 'still' : ''}`} role={still ? undefined : 'status'}>
    <span className="bits" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i * 0.23) % 1.6}s`, '--z': 0.6 + (i % 4) * 0.25 }} />)}</span>
    {ICONS.get(id) ? <i className="entry-icon">{ICONS.get(id)}</i> : <Face avatar={HERO[id] ? `c:${HERO[id]}` : user.avatar} />}<span><b translate="no">{user.name}</b><small>{line}</small></span>
  </div>
);
/** A small picture of a store item. */
export function Preview({ item, me, Avatar, size = 74 }) {
  if (item.kind === 'frame') return <Avatar user={{ ...me, frame: item.id }} size={size} />;
  if (item.kind === 'entry') return <EntryBanner id={item.id} line={item.line} user={me} still />;
  if (item.kind === 'bubble') return <div className="talk-preview"><span className={`say ${item.id}`}>Good evening 👋</span></div>;
  if (item.kind === 'wall') return <img className="wall-preview" src={wallUrl(item.id)} alt="" loading="lazy" />;
  if (item.kind === 'seat') return <span className={`seat-preview sk-${item.id}`} style={{ '--w': `${size * 1.15}px` }}><SeatArt id={item.id} /></span>;
  if (item.kind === 'ring') return <Avatar user={{ ...me, frame: null, ring: item.id }} size={size} live />;
  if (item.kind === 'page') return <span className={`page-preview ${item.id}`}><PageBits id={item.id} /><Avatar user={{ ...me, frame: null }} size={size * 0.7} /></span>;
  if (item.kind === 'card') return <span className={`card-preview ${item.id}`}><i>{item.look.icon}</i><Avatar user={{ ...me, frame: null }} size={size * 0.52} /><b>♥</b><Avatar user={{ id: 3, avatar: 'c:bunny' }} size={size * 0.52} /></span>;
  if (item.kind === 'box') return <span className={`box-preview ${item.id}`} style={{ '--w': `${size}px` }}><BoxArt /></span>;
  if (item.kind === 'plate') return <i className={`plate ${item.id}`}><span translate="no">{item.look.icon}</span>{item.name}</i>;
  if (item.kind === 'id') return <span className="id-preview" translate="no">{item.name}</span>;
  if (item.kind === 'emoji') return <span className="emoji-preview" translate="no">{EMOJIS.filter((e) => e.pack === item.id).slice(0, 4).map((e) => (e.pic.startsWith('/') ? <img key={e.id} src={e.pic} alt="" /> : <i key={e.id}>{e.pic}</i>))}</span>;
  if (item.kind === 'set') return <span className="set-preview"><Avatar user={{ ...me, frame: item.items.find((x) => x.startsWith('frame')) }} size={size} /><small>{item.items.length} things in one</small></span>;
  return <div className={`room-preview th-${item.id.slice(6)}`}><i className="big-seat" /><span><i /><i /><i /><i /></span><b /></div>;
}

/** What drifts over a profile page. */
export const PageBits = ({ id }) => { const i = ICONS.get(id); return i ? <span className="page-bits" aria-hidden="true">{[8, 26, 47, 66, 86].map((x, k) => <i key={x} style={{ '--x': `${x}%`, '--d': `${k * 1.3}s`, '--z': 0.7 + (k % 3) * 0.3 }}>{i}</i>)}</span> : null; };
export const BoxArt = ({ open, skin = '' }) => <svg className={`box-art ${open ? 'open' : ''} ${skin || ''}`} viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="92" rx="34" ry="6" fill="#000" opacity=".25" /><g><rect x="16" y="46" width="68" height="44" rx="9" fill="var(--b1, #e23a55)" /><rect x="16" y="46" width="68" height="12" fill="#000" opacity=".22" /><rect x="42" y="46" width="16" height="44" fill="var(--b2, #ffd34f)" /></g><g className="lid"><rect x="11" y="30" width="78" height="21" rx="8" fill="var(--b1, #ff5a73)" /><rect x="11" y="30" width="78" height="21" rx="8" fill="#fff" opacity=".14" /><rect x="42" y="30" width="16" height="21" fill="var(--b2, #ffe27a)" /><path d="M50 30C34 32 22 24 28 14s20 2 22 16c2-14 16-26 22-16s-6 18-22 16" fill="none" stroke="var(--b2, #ffd34f)" strokeWidth="7" strokeLinejoin="round" /></g></svg>;

// ---- Medals ----
const MARK = { users: Users, heart: Heart, gift: Gift, sparkles: Sparkles, trophy: Trophy, pen: PenLine, calendar: CalendarCheck, userplus: UserPlus, hearts: HeartHandshake, crown: CrownIcon, gem: Gem, check: Check, house: House, mic: Mic, party: PartyPopper };
/** Bronze, silver and gold; one-time medals are violet. Ones you don't have yet are grey. */
export function Medal({ id, size = 72, off }) {
  const b = BADGES.find((x) => x.id === id);
  if (!b) return null;
  const I = MARK[b.icon], only = BADGES.filter((x) => x.stat === b.stat).length === 1;
  return <span className={`medal ${only ? 'm-one' : `m-${b.tier}`} ${off ? 'off' : ''}`} style={{ '--m': `${size}px` }} role="img" aria-label={b.name}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><path className="m-rib" d="M30 62L20 96l14-6 9 9 8-28zM70 62l10 34-14-6-9 9-8-28z" /><path className="m-rim" d="M50 3l11 7 13-1 5 12 11 7-3 13 3 13-11 7-5 12-13-1-11 7-11-7-13 1-5-12-11-7 3-13-3-13 11-7 5-12 13 1z" /><circle className="m-in" cx="50" cy="41" r="28" /><path d="M27 33a25 25 0 0 1 38-14" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".55" /></svg><I className="m-icon" /></span>;
}
