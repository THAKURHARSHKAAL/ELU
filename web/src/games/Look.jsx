// What makes the six games one series: the same fruit, the same covers, the same juicy table.
import { fruitUrl } from './fruit.js';

export const Fruit = ({ kind, part = 'whole', className = '' }) => <img className={`fr ${className}`} src={fruitUrl(kind, part)} alt="" draggable="false" />;
// One fruit per colour, the same in every game.
export const SEAT_FRUIT = ['kiwi', 'berry', 'lemon', 'plum'];
export const SUIT = { r: 'berry', y: 'lemon', g: 'kiwi', b: 'plum' };
export const REEL = { '🍒': ['berry', 'whole'], '🍋': ['lemon', 'cut'], '🍇': ['plum', 'whole'], '🔔': ['orange', 'cut'], '⭐': ['melon', 'cut'], '7️⃣': ['gold', 'whole'] };
export const Reel = ({ s }) => <Fruit kind={REEL[s][0]} part={REEL[s][1]} />;

const F = ({ k, part, x, y, s, r = 0 }) => <image href={fruitUrl(k, part)} x={x - s / 2} y={y - s / 2} width={s} height={s} transform={r ? `rotate(${r} ${x} ${y})` : undefined} />;
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const Dots = ({ n, x, y, w, c }) => PIPS[n].map((i) => <circle key={i} cx={x + w * (0.22 + 0.28 * (i % 3))} cy={y + w * (0.22 + 0.28 * Math.floor(i / 3))} r={w * 0.095} fill={c} />);
const Dom = ({ x, y, r, a, b }) => <g transform={`rotate(${r} ${x + 21} ${y + 42})`}><rect x={x} y={y + 4} width="42" height="84" rx="10" fill="#c9b98f" /><rect x={x} y={y} width="42" height="84" rx="10" fill="#fffaf0" /><path d={`M${x + 6} ${y + 42}h30`} stroke="#dccfae" strokeWidth="2" /><Dots n={a[0]} c={a[1]} x={x} y={y} w={42} /><Dots n={b[0]} c={b[1]} x={x} y={y + 42} w={42} /></g>;
const CardArt = ({ x, y, r, c, k, n }) => <g transform={`rotate(${r} ${x + 27} ${y + 90})`}><rect x={x} y={y} width="54" height="78" rx="11" fill={c} stroke="#fff" strokeWidth="4" /><F k={k} x={x + 27} y={y + 44} s={52} /><text x={x + 9} y={y + 20} fontSize="16" fontWeight="800" fill="#fff">{n}</text></g>;
const COVER = {
  match: <>{[['berry', 'whole'], ['kiwi', 'cut'], ['lemon', 'whole'], ['plum', 'whole'], ['gold', 'whole'], ['orange', 'cut'], ['melon', 'whole'], ['lemon', 'whole'], ['berry', 'whole']].map(([k, p], i) => <g key={i}><rect x={43 + (i % 3) * 40} y={9 + Math.floor(i / 3) * 40} width="36" height="36" rx="11" fill="#fff" opacity=".16" /><F k={k} part={p} x={61 + (i % 3) * 40} y={27 + Math.floor(i / 3) * 40} s={i === 4 ? 56 : 41} /></g>)}</>,
  ludo: <><F k="kiwi" part="cut" x={42} y={42} s={62} /><F k="berry" x={160} y={40} s={62} /><F k="lemon" x={40} y={106} s={58} r={-20} /><F k="plum" x={162} y={104} s={60} /><g transform="rotate(-12 100 74)"><rect x="66" y="45" width="68" height="68" rx="17" fill="#d8c9a4" /><rect x="66" y="40" width="68" height="68" rx="17" fill="#fffaf0" /><Dots n={6} x={66} y={40} w={68} c="#e8394f" /></g></>,
  domino: <><F k="orange" x={42} y={96} s={62} /><F k="melon" part="cut" x={160} y={42} s={66} /><F k="berry" x={158} y={112} s={48} r={16} /><Dom x={58} y={28} r={-16} a={[3, '#e8394f']} b={[5, '#2f8f45']} /><Dom x={100} y={34} r={14} a={[6, '#7a4fd0']} b={[2, '#ff9423']} /></>,
  cards: <><F k="lemon" x={34} y={108} s={50} r={-20} /><F k="berry" x={168} y={108} s={50} /><CardArt x={73} y={28} r={-26} c="#2f8f45" k="kiwi" n="7" /><CardArt x={73} y={28} r={26} c="#6d43c2" k="plum" n="4" /><CardArt x={73} y={22} r={0} c="#e8394f" k="berry" n="9" /></>,
  spin: <><rect x="28" y="30" width="144" height="88" rx="24" fill="#b1112f" /><rect x="28" y="25" width="144" height="88" rx="24" fill="#ee2f4d" />{[0, 1, 2].map((i) => <g key={i}><rect x={38 + i * 43} y="38" width="38" height="62" rx="11" fill="#fffaf0" /><F k="melon" part="cut" x={57 + i * 43} y={69} s={44} /></g>)}{[44, 72, 100, 128, 156].map((x) => <circle key={x} cx={x} cy="31.500" r="3.200" fill="#ffe08a" />)}<path d="M172 70h9V42" stroke="#ffd34f" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /><circle cx="181" cy="38" r="9" fill="#ffd34f" /></>,
};
export const Cover = ({ id }) => (id === 'slash' ? <img className="gm-art" src="/g/slash.webp" alt="" /> : <svg className="gm-art" viewBox="0 0 200 140" aria-hidden="true">{COVER[id]}</svg>);
/** Fruit drifting slowly behind a game. */
export const Drift = () => <div className="drift" aria-hidden="true">{['orange', 'berry', 'kiwi', 'lemon', 'plum', 'melon'].map((k, i) => <Fruit key={k} kind={k} part={i % 2 ? 'whole' : 'cut'} className={`d${i}`} />)}</div>;
