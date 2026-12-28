import { io } from 'socket.io-client';

// Empty for the website (same address). The Android build sets VITE_SERVER_URL.
export const SERVER = import.meta.env.VITE_SERVER_URL || '';
const KEY = 'elu-token';
export const session = {
  get: () => localStorage.getItem(KEY),
  set: (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY)),
};

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`${SERVER}/api${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(session.get() && { Authorization: `Bearer ${session.get()}` }) },
    });
  } catch { throw new Error('No connection. Check your internet and try again'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && session.get()) { session.set(null); location.assign('/'); }
    throw Object.assign(new Error(data.error || 'Something went wrong. Please try again'), { status: res.status });
  }
  return data;
}
export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);

export const openSocket = () => io(SERVER || undefined, { auth: (cb) => cb({ token: session.get() }) });
