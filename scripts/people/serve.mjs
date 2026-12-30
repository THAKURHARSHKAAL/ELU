// Serves this folder, three.js and the downloaded avatars to a browser on this computer.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), roots = { '/three/': resolve(here, '../../node_modules/three'), '/src/': resolve(process.argv[2] || '.'), '/': resolve(here) };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
http.createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]), at = Object.keys(roots).find((k) => path.startsWith(k)), file = resolve(roots[at], path.slice(at.length));
  if (!file.startsWith(roots[at] + sep)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(body); } catch { res.writeHead(404).end(); }
}).listen(5188, '127.0.0.1', () => console.log('http://127.0.0.1:5188/index.html'));
