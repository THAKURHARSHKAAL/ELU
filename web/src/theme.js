// Light, dark, or the phone's own setting.
const KEY = 'elu-theme', phone = matchMedia('(prefers-color-scheme: dark)');
let night = true, plugin;
export const getTheme = () => localStorage.getItem(KEY) || 'auto';
const dark = () => { const t = getTheme(); return t === 'dark' || (t === 'auto' && phone.matches); };

/** Colours the page, and the strips behind the phone's clock and buttons. */
function paint() {
  const d = dark(), color = night ? '#0E2C3D' : d ? '#0B1D27' : '#F3FAF9';
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = color;
  plugin ??= import('@capacitor/core').then(({ Capacitor, registerPlugin }) => ({ bars: Capacitor.isPluginAvailable('EluBars') ? registerPlugin('EluBars') : null }));
  plugin.then(({ bars }) => bars?.set({ color, dark: night || d })).catch(() => {});
}
export function setTheme(t) { localStorage.setItem(KEY, t); paint(); }
/** Login, the opening and rooms always have a night background. */
export function setNight(on) { night = on; paint(); }
phone.addEventListener('change', paint);
paint();
