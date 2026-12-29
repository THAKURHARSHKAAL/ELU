// Browser stand-ins for the Node modules the server uses. Only in the test APK (see vite.config.js).
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

Number.prototype.unref = function unref() { return this; }; // Node timers have .unref()

// ---- node:crypto ----
export const randomInt = (a, b) => { const [lo, hi] = b === undefined ? [0, a] : [a, b]; return lo + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (hi - lo)); };
export const randomUUID = () => crypto.randomUUID();
const text = (s) => ({ toString: () => s });
export const randomBytes = () => text(randomUUID());
export const scryptSync = (pw) => text(`demo${pw}`);
export const timingSafeEqual = (a, b) => a === b;
export const createHmac = () => { throw new Error('No payments in the demo'); };
globalThis.Buffer ??= { from: (x) => x, isBuffer: () => false };

// ---- node:fs, node:path, livekit-server-sdk ----
export const mkdirSync = () => {};
export const dirname = () => '';
export class AccessToken {}
export class RoomServiceClient {}

// ---- better-sqlite3 ----
const SQL = await initSqlJs({ wasmBinary: await (await fetch(wasmUrl)).arrayBuffer() });
export default class Database {
  constructor() { this.db = new SQL.Database(); this.depth = 0; }
  pragma() {}
  exec(sql) { this.db.exec(sql); }
  prepare(sql) {
    const st = this.db.prepare(sql), db = this.db;
    const read = (args, max) => {
      const rows = [];
      try { st.bind(args); while (rows.length < max && st.step()) rows.push(st.getAsObject()); } finally { st.reset(); }
      return rows;
    };
    return {
      get: (...a) => read(a, 1)[0], all: (...a) => read(a, Infinity),
      run: (...a) => { read(a, Infinity); return { changes: db.getRowsModified(), lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0] }; },
    };
  }
  transaction(fn) {
    return { immediate: () => {
      const name = `t${this.depth++}`;
      this.db.run(`SAVEPOINT ${name}`);
      try { const r = fn(); this.db.run(`RELEASE ${name}`); return r; }
      catch (e) { this.db.run(`ROLLBACK TO ${name}`); this.db.run(`RELEASE ${name}`); throw e; }
      finally { this.depth--; }
    } };
  }
}

// ---- express Router ----
export function Router() {
  const layers = [];
  const add = (method) => (path, ...fns) => {
    if (typeof path === 'function') { fns.unshift(path); path = ''; }
    const re = new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}${method ? '$' : '(?=/|$)'}`);
    layers.push({ method, re, fns });
  };
  const run = async (req, res) => {
    const path = req.path;
    for (const l of layers) {
      const m = (!l.method || l.method === req.method) && l.re.exec(path);
      if (!m) continue;
      if (l.method) req.params = { ...m.groups };
      for (const fn of l.fns) {
        let next = false;
        if (fn.run) { req.path = path.slice(m[0].length); await fn.run(req, res); req.path = path; next = !res.sent; }
        else await fn(req, res, () => { next = true; });
        if (res.sent) return;
        if (!next) break;
      }
    }
  };
  return { run, use: add(null), get: add('GET'), post: add('POST'), put: add('PUT'), delete: add('DELETE') };
}
export const fileURLToPath = (u) => new URL(u).pathname;
