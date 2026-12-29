// The slice of node:sqlite that server/db.js uses, on top of sql.js, saved to IndexedDB.
import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
import wasm from 'sql.js/dist/sql-wasm-browser.wasm';

let SQL, saved;
const store = (mode, fn) => new Promise((ok, no) => {
  const open = indexedDB.open('hub-demo', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('files');
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const req = fn(open.result.transaction('files', mode).objectStore('files'));
    req.onsuccess = () => { ok(req.result); open.result.close(); };
    req.onerror = () => no(req.error);
  };
});
export async function ready() {
  [SQL, saved] = await Promise.all([initSqlJs({ wasmBinary: wasm }), store('readonly', (s) => s.get('db')).catch(() => null)]);
}

export class DatabaseSync {
  constructor() {
    this.db = new SQL.Database(saved || undefined);
    this.fns = [];
    this.version = 0;
    addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
  }
  exec(sql) { this.db.exec(sql); }
  function(name, _opts, fn) { this.fns.push([name, fn]); this.db.create_function(name, fn); }
  prepare(sql) {
    let st, version;
    const use = (args) => {
      if (version !== this.version) { st = this.db.prepare(sql); version = this.version; }
      st.bind(args);
      return st;
    };
    const all = (args) => { const s = use(args), rows = []; while (s.step()) rows.push(s.getAsObject()); s.reset(); return rows; };
    const write = !/^\s*(SELECT|WITH)/i.test(sql);
    const touched = () => { if (write && !this.dirty) { this.dirty = true; setTimeout(() => this.save(), 250); } };
    return {
      get: (...a) => { const r = all(a)[0]; touched(); return r; },
      all: (...a) => { const r = all(a); touched(); return r; },
      run: (...a) => { all(a); touched(); return { lastInsertRowid: this.db.exec('SELECT last_insert_rowid()')[0].values[0][0] }; },
    };
  }
  save() {
    if (!this.dirty) return;
    this.dirty = false;
    const data = this.db.export(); // this also drops statements, functions and pragmas
    this.version++;
    this.db.exec('PRAGMA foreign_keys = ON');
    for (const [n, f] of this.fns) this.db.create_function(n, f);
    store('readwrite', (s) => s.put(data, 'db')).catch((e) => console.warn('Demo data was not saved', e));
  }
}
