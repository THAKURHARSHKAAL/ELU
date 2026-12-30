// Light, dark, by the clock, or the phone's own setting.
const KEY = 'elu-theme', HOURS = 'elu-theme-hours', phone = matchMedia('(prefers-color-scheme: dark)');
let night = true, plugin;
/** By the clock until someone picks something else. */
export const getTheme = () => localStorage.getItem(KEY) || 'time';
/** When day and night start, like ['06:30', '19:00']. */
export function getHours() { try { const h = JSON.parse(localStorage.getItem(HOURS)); if (h.length === 2 && h.every((x) => /^\d\d:\d\d$/.test(x))) return h; } catch { /* the usual hours */ } return ['06:30', '19:00']; }
export const isNight = (now = new Date(), [day, evening] = getHours()) => {
  const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return day <= evening ? t < day || t >= evening : t >= evening && t < day;
};
const dark = () => { const t = getTheme(); return t === 'dark' || (t === 'time' && isNight()) || (t === 'auto' && phone.matches); };

/** Colours the page, and the strips behind the phone's clock and buttons. */
let last = '';
function paint() {
  const d = dark(), color = night ? '#0E2C3D' : d ? '#0B1D27' : '#F3FAF9';
  if (last === `${d}${color}`) return;
  last = `${d}${color}`;
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = color;
  plugin ??= import('@capacitor/core').then(({ Capacitor, registerPlugin }) => ({ bars: Capacitor.isPluginAvailable('EluBars') ? registerPlugin('EluBars') : null }));
  plugin.then(({ bars }) => bars?.set({ color, dark: night || d })).catch(() => {});
}
export function setTheme(t) { localStorage.setItem(KEY, t); paint(); }
export function setHours(h) { localStorage.setItem(HOURS, JSON.stringify(h)); paint(); }
/** Login, the opening and rooms always have a night background. */
export function setNight(on) { night = on; paint(); }
phone.addEventListener('change', paint);
// Switches by itself while the app is open, and right away when it comes back to the front.
setInterval(paint, 20_000);
document.addEventListener('visibilitychange', paint);
paint();
