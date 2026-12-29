import './env.js';
import { ready } from './sqlite.js';
import { openDb } from '../../server/db.js';
import { createApp } from '../../server/app.js';
import { seed } from '../../server/seed.js';

const starting = (async () => {
  await ready();
  const db = openDb('demo');
  await seed(db);
  return createApp(db);
})();

const network = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (url, opts = {}) => {
  if (!String(url).startsWith('/api/')) return network(url, opts);
  const app = await starting;
  const r = await app.handle({ method: opts.method || 'GET', url, body: opts.body ? JSON.parse(opts.body) : undefined });
  return new Response(JSON.stringify(r.data), { status: r.status });
};
globalThis.EventSource = class extends EventTarget {
  constructor(url) { super(); this.start(url); }
  async start(url) {
    const app = await starting;
    const r = await app.handle({
      method: 'GET', url,
      onWrite: (s) => {
        const m = /^event: (\w+)\ndata: (.*)\n/.exec(s);
        if (m && !this.closed) this.dispatchEvent(new MessageEvent(m[1], { data: m[2] }));
      },
    });
    this.req = r.req;
    if (this.closed) this.req?.close(); else this.onopen?.();
  }
  close() { this.closed = true; this.req?.close(); }
};
