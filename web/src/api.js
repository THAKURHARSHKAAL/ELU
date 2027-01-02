import { io } from 'socket.io-client';

const KEY = 'elu-token';
// Test APK only: without a server address it runs everything on the phone.
export const TEST_BUILD = import.meta.env.VITE_TEST_BUILD === '1';
/** The admin side, with its own login. Build with VITE_PANEL=0 and it isn't in the app at all. */
export const PANEL = import.meta.env.VITE_PANEL !== '0';
// Empty for the website (same address). The Android build sets VITE_SERVER_URL.
export const SERVER = import.meta.env.VITE_SERVER_URL || '';
export const DEMO = TEST_BUILD && !SERVER;
const demo = DEMO ? import('./demo/server.js') : null;

const ADMIN = 'elu-admin-side', watchers = new Set();
export const onSession = (fn) => watchers.add(fn);
export const session = {
  get: () => localStorage.getItem(KEY),
  /** admin: this login came from the admin login, so the app shows the admin side and nothing else. */
  set: (t, admin = false) => {
    if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY);
    if (t && admin && PANEL) localStorage.setItem(ADMIN, '1'); else localStorage.removeItem(ADMIN);
    for (const fn of watchers) fn();
  },
  admin: () => PANEL && !!localStorage.getItem(KEY) && localStorage.getItem(ADMIN) === '1',
};

/** quiet: an old login gives an error here instead of sending people to the start. */
export async function api(method, path, body, quiet) {
  if (DEMO) {
    try { return await (await demo).request(method, path, body, session.get()); }
    catch (e) { if (e.status === 401 && session.get() && !quiet) { session.set(null); location.assign('/'); } throw e; }
  }
  let res;
  try {
    res = await fetch(`${SERVER}/api${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(session.get() && { Authorization: `Bearer ${session.get()}` }) },
    });
  } catch { throw new Error('No connection. Check your internet and try again'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && session.get() && !quiet) { session.set(null); location.assign('/'); }
    throw Object.assign(new Error(data.error || 'Something went wrong. Please try again'), { status: res.status });
  }
  return data;
}
export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);

export const openSocket = async () => (DEMO ? (await demo).openSocket(session.get()) : io(SERVER || undefined, { auth: (cb) => cb({ token: session.get() }) }));
