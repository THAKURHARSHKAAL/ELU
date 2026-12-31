// Draws ELU's fruit once into small pictures, whole and cut, so the game stays smooth.
const S = 176, C = S / 2, R = 70;
export const LOOK = {
  melon: { skin: ['#7fd06a', '#2f8f45', '#1d6432'], flesh: ['#ff7b86', '#e8394f'], rim: '#e9f8d8', juice: '#ff5a6b', stripes: '#17532a', seeds: '#40141b' },
  orange: { skin: ['#ffc15e', '#ff9423', '#d96a08'], flesh: ['#ffd488', '#ffab3d'], rim: '#fff3d6', juice: '#ffb03b', wedges: '#fff0cc' },
  kiwi: { skin: ['#b98d5a', '#8a6238', '#5f4022'], flesh: ['#c9ec7a', '#7fc13c'], rim: '#e4f7b8', juice: '#a5dc53', seeds: '#22310f', core: '#f7fbe0' },
  berry: { skin: ['#ff8093', '#ee2f4d', '#b1112f'], flesh: ['#ffc4cb', '#ff6d80'], rim: '#ff5b70', juice: '#ff3d5c', dots: '#ffe08a', core: '#fff2f3', leaf: true },
  lemon: { skin: ['#fff39a', '#ffdd35', '#dba70c'], flesh: ['#fffbd0', '#fff07a'], rim: '#ffffff', juice: '#ffe85a', wedges: '#ffffff', long: true },
  plum: { skin: ['#b79bff', '#7a4fd0', '#4a2992'], flesh: ['#ffd9a8', '#f7a95c'], rim: '#9a6ce4', juice: '#a678f0', stone: '#8a5528' },
  gold: { skin: ['#fffbe0', '#ffd34f', '#d99306'], flesh: ['#fffdf0', '#ffe99a'], rim: '#ffd34f', juice: '#ffe58a', star: true },
};
const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
function starPath(x, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? r * 0.62 : r * 1.08; x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.closePath(); }
function outline(x, l, r = R) { if (l.star) { x.lineJoin = 'round'; starPath(x, r); return; } x.beginPath(); x.ellipse(0, 0, l.long ? r * 1.12 : r, l.long ? r * 0.86 : r, 0, 0, 7); }
function whole(l) {
  const c = canvas(), x = c.getContext('2d'); x.translate(C, C);
  const g = x.createRadialGradient(-R * 0.35, -R * 0.45, R * 0.1, 0, 0, R * 1.15);
  l.skin.forEach((s, i) => g.addColorStop([0, 0.55, 1][i], s));
  if (l.long) { x.fillStyle = l.skin[1]; x.beginPath(); x.ellipse(R * 1.08, 0, 13, 9, 0, 0, 7); x.ellipse(-R * 1.08, 0, 11, 8, 0, 0, 7); x.fill(); }
  outline(x, l); x.fillStyle = g; x.fill();
  x.save(); outline(x, l); x.clip();
  if (l.stripes) { x.strokeStyle = l.stripes; x.globalAlpha = 0.55; x.lineWidth = 9; x.lineCap = 'round'; for (const k of [-0.72, -0.3, 0.12, 0.54]) { x.beginPath(); for (let y = -R; y <= R; y += 9) x.lineTo(k * 1.25 * Math.sqrt(Math.max(0, R * R - y * y)) + Math.sin(y / 6) * 3.5, y); x.stroke(); } x.globalAlpha = 1; }
  if (l.dots) { x.fillStyle = l.dots; for (let i = 0; i < 22; i++) { const a = i * 2.4, d = Math.sqrt(i / 22) * R * 0.92; x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d + 8, 2.6, 4.2, 0, 0, 7); x.fill(); } }
  x.restore();
  if (l.leaf || l.stripes === undefined && !l.long && !l.star) { x.fillStyle = '#3f9e4c'; for (const r of l.leaf ? [-1, -0.5, 0, 0.5, 1] : [0.5]) { x.save(); x.translate(0, -R * 0.93); x.rotate(r); x.beginPath(); x.ellipse(0, l.leaf ? 11 : -9, 8, 19, l.leaf ? 0 : 0.7, 0, 7); x.fill(); x.restore(); } x.strokeStyle = '#6d4a24'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, -R * 0.9); x.lineTo(3, -R * 1.13); x.stroke(); }
  // Light from the top left
  x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(-R * 0.4, -R * 0.5, R * 0.24, R * 0.13, -0.7, 0, 7); x.fill();
  return c;
}
function half(l, side) {
  const c = canvas(), x = c.getContext('2d'); x.translate(C, C);
  if (side) { x.beginPath(); x.rect(-C, side > 0 ? 0 : -C, S, C); x.clip(); } // side 0 is the whole cut face
  outline(x, l); x.fillStyle = l.skin[1]; x.fill();
  outline(x, l, R - 7); x.fillStyle = l.rim; x.fill();
  const g = x.createRadialGradient(0, 0, 4, 0, 0, R); g.addColorStop(0, l.flesh[0]); g.addColorStop(1, l.flesh[1]);
  outline(x, l, R - 13); x.fillStyle = g; x.fill();
  if (l.wedges) { x.strokeStyle = l.wedges; x.lineWidth = 4; for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(i * 0.6283) * (R - 15), Math.sin(i * 0.6283) * (R - 15) * (l.long ? 0.82 : 1)); x.stroke(); } }
  if (l.core) { x.fillStyle = l.core; x.beginPath(); x.ellipse(0, 0, 13, 20, 0, 0, 7); x.fill(); }
  if (l.seeds) { x.fillStyle = l.seeds; const n = l.stripes ? 11 : 20; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.16, d = l.stripes ? (i % 2 ? 40 : 26) : 29; x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); x.rotate(a + 1.57); x.beginPath(); x.ellipse(0, 0, 2.7, 5, 0, 0, 7); x.fill(); x.restore(); } }
  if (l.stone) { x.fillStyle = l.stone; x.beginPath(); x.ellipse(0, 0, 17, 23, 0, 0, 7); x.fill(); }
  return c;
}
function cloud() {
  const c = canvas(), x = c.getContext('2d'); x.translate(C, C - 6);
  x.shadowColor = '#c9a6ff'; x.shadowBlur = 14;
  const g = x.createLinearGradient(0, -50, 0, 40); g.addColorStop(0, '#6a6f92'); g.addColorStop(1, '#2c2f4a'); x.fillStyle = g;
  x.beginPath(); for (const [a, b, r] of [[-34, 10, 28], [-8, -14, 36], [28, 2, 31], [0, 18, 30], [46, 18, 18], [-50, 20, 17]]) { x.moveTo(a + r, b); x.arc(a, b, r, 0, 7); } x.fill(); x.shadowBlur = 0;
  x.fillStyle = 'rgba(255,255,255,.17)'; x.beginPath(); x.ellipse(-18, -30, 17, 8, -0.5, 0, 7); x.fill();
  x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 15, 2, 8, 9, 0, 0, 7); x.fill(); } x.fillStyle = '#1b1d30'; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 13, 4, 4.4, 0, 7); x.fill(); }
  x.strokeStyle = '#1b1d30'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(-26, -13); x.lineTo(-7, -6); x.moveTo(26, -13); x.lineTo(7, -6); x.stroke(); x.beginPath(); x.arc(0, 27, 9, 3.5, 5.9); x.stroke();
  x.fillStyle = '#ffd94a'; x.beginPath(); [[4, 40], [-13, 63], [-1, 62], [-8, 84], [17, 55], [5, 56], [14, 40]].forEach(([a, b]) => x.lineTo(a, b)); x.closePath(); x.fill();
  return c;
}
let done;
export const sprites = () => (done ??= { ...Object.fromEntries(Object.entries(LOOK).map(([k, l]) => [k, { whole: whole(l), top: half(l, -1), low: half(l, 1), cut: half(l, 0) }])), cloud: { whole: cloud() } });
export const SPRITE = { size: S, radius: R };
const urls = {};
/** A fruit as a picture address, for games built from page elements. part: whole, cut, top or low. */
export const fruitUrl = (kind, part = 'whole') => (urls[`${kind}-${part}`] ??= sprites()[kind][part].toDataURL());
