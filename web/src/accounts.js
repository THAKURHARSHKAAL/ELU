// Accounts that logged in on this phone, so people can switch without typing everything again.
import { DEMO, SERVER, session } from './api.js';
const KEY = `elu-accounts${SERVER ? `-${SERVER}` : ''}`;
if (DEMO) localStorage.removeItem(KEY); // the demo starts fresh every time
export const accounts = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } };
const save = (l) => localStorage.setItem(KEY, JSON.stringify(l.slice(0, 5)));
/** Remembers the account that is open now. */
export function keepAccount(me) { const token = session.get(); if (token && me?.onboarded) save([{ id: me.id, name: me.name, avatar: me.avatar, eluId: me.eluId, token }, ...accounts().filter((x) => x.id !== me.id)]); }
export const dropAccount = (id) => save(accounts().filter((x) => x.id !== id));
