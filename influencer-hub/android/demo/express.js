// The slice of Express that server/app.js uses. Requests come from fetch() on the same page.
const compile = (path) => {
  const keys = [];
  const re = path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  return { keys, re: new RegExp(`^${re}$`) };
};

export default function express() {
  const layers = [];
  const add = (method, path, fns) => layers.push({ method, ...compile(path), fns });
  const app = {
    set() {}, disable() {},
    use(path, ...fns) {
      if (typeof path === 'function') layers.push({ all: true, fns: [path] });
      else layers.push({ prefix: path, fns });
    },
    async handle({ method, url, body, onWrite }) {
      const { pathname, searchParams } = new URL(url, location.origin);
      return new Promise((resolve) => {
        const closers = [], headers = {};
        const sid = localStorage.getItem('demo-sid');
        const req = {
          method, body, ip: 'phone', params: {}, query: Object.fromEntries(searchParams), headers: { cookie: sid ? `sid=${sid}` : '' },
          is: () => true, on: (_, fn) => closers.push(fn), close: () => closers.forEach((f) => f()),
        };
        const res = {
          headersSent: false, code: 200, req,
          status(c) { res.code = c; return res; }, set() { return res; },
          cookie(_, v) { localStorage.setItem('demo-sid', v); return res; },
          clearCookie() { localStorage.removeItem('demo-sid'); return res; },
          json(data) { res.headersSent = true; resolve({ status: res.code, data }); return res; },
          redirect(to) { resolve({ status: 302, data: { to } }); },
          writeHead() { res.headersSent = true; resolve({ status: 200, req, headers }); }, write: (s) => onWrite?.(s),
        };
        const steps = [];
        for (const l of layers) {
          let params = {};
          if (l.prefix && pathname !== l.prefix && !pathname.startsWith(`${l.prefix}/`)) continue;
          if (l.re) {
            const m = l.method === method && l.re.exec(pathname);
            if (!m) continue;
            params = Object.fromEntries(l.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
          }
          for (const fn of l.fns) steps.push({ fn, params });
        }
        const next = async (err) => {
          const s = steps.shift();
          if (!s) return resolve({ status: 404, data: { error: 'Not found.' } });
          if ((s.fn.length === 4) !== Boolean(err)) return next(err);
          req.params = s.params;
          try { await (err ? s.fn(err, req, res, next) : s.fn(req, res, next)); } catch (e) { return next(e); }
        };
        next();
      });
    },
  };
  for (const m of ['get', 'post', 'patch', 'delete']) app[m] = (path, ...fns) => add(m.toUpperCase(), path, fns);
  return app;
}
express.static = () => (req, res, next) => next();
express.json = () => (req, res, next) => next();
