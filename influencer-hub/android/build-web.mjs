// Packs the web app, plus the real server code in demo mode, into the APK's assets.
// The demo runs entirely on the phone: SQLite in WebAssembly, no internet needed.
import { build } from 'esbuild';
import all from 'all-the-cities';
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = at('app/src/main/assets/www');
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/fonts/files`, { recursive: true });
cpSync(at('../public'), out, { recursive: true });
const font = at('../node_modules/@fontsource-variable/archivo');
cpSync(`${font}/wdth.css`, `${out}/fonts/wdth.css`);
for (const s of ['latin', 'latin-ext', 'vietnamese']) cpSync(`${font}/files/archivo-${s}-wdth-normal.woff2`, `${out}/fonts/files/archivo-${s}-wdth-normal.woff2`);
const page = `${out}/index.html`;
writeFileSync(page, readFileSync(page, 'utf8').replace('<script type="module"', '<script src="/demo.js"></script>\n<script type="module"'));

const cities = all.filter((c) => c.population >= 15000).map(({ cityId, name, country, featureCode, population, loc }) => ({ cityId, name, country, featureCode, population, loc }));
const shims = { express: 'express.js', 'node:sqlite': 'sqlite.js', 'node:fs': 'node.js', 'node:path': 'node.js', 'node:url': 'node.js' };
await build({
  entryPoints: [at('demo/main.js')], outfile: `${out}/demo.js`, bundle: true, minify: true, format: 'iife', target: 'chrome100',
  loader: { '.wasm': 'binary' }, define: { 'import.meta.url': '"https://demo.invalid/server/"' }, logLevel: 'warning',
  external: ['fs', 'path', 'crypto'],
  plugins: [{
    name: 'shims',
    setup(b) {
      b.onResolve({ filter: /^(express|node:.*)$/ }, (a) => ({ path: at(`demo/${shims[a.path]}`) }));
      b.onResolve({ filter: /\/security\.js$/ }, () => ({ path: at('demo/security.js') }));
      b.onResolve({ filter: /^all-the-cities$/ }, () => ({ path: 'cities', namespace: 'cities' }));
      b.onLoad({ filter: /.*/, namespace: 'cities' }, () => ({ contents: JSON.stringify(cities), loader: 'json' }));
    },
  }],
});
