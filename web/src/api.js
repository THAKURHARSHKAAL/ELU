import { io } from 'socket.io-client';

const KEY = 'elu-token';
// Test APK only: the tester picks a server, or 'demo' to run everything on the phone.
export const TEST_BUILD = import.meta.env.VITE_TEST_BUILD === '1';
/** The admin panel. Build with VITE_PANEL=0 and it isn't in the app at all. */
export const PANEL = import.meta.env.VITE_PANEL !== '0';
const CHOICE = 'elu-server';
export const chosen = TEST_BUILD ? localStorage.getItem(CHOICE) : null;
export const choose = (v) => { localStorage.removeItem(KEY); if (v) localStorage.setItem(CHOICE, v); else localStorage.removeItem(CHOICE); location.assign('/'); };
export const DEMO = TEST_BUILD && chosen === 'demo';
if (DEMO) localStorage.removeItem(KEY); // the demo starts fresh every time
const demo = DEMO ? import('./demo/server.js') : null;

// Empty for the website (same address). The Android build sets VITE_SERVER_URL.
export const SERVER = (!DEMO && chosen) || import.meta.env.VITE_SERVER_URL || '';
export const session = {
  get: () => localStorage.getItem(KEY),
  set: (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY)),
};

/** quiet: an old login gives an error here instead of sending people to the start. */
export async function api(method, path, body, quiet) {
  if (DEMO) return (await demo).request(method, path, body, session.get());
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
