// Makes the small character pictures in public/c from the 3D shaders. Run after changing src/characters.js:
//   node scripts/render-characters.mjs [frames]   (needs Edge or Chrome, and Python with Pillow)
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'vite';

const FRAMES = Number(process.argv[2] || 24), SIZE = 384;
const vite = await createServer({ server: { port: 3055, hmr: false }, logLevel: 'error' }); await vite.listen();
const tmp = mkdtempSync(join(tmpdir(), 'elu-char-'));
const exe = process.env.BROWSER_EXE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = spawn(exe, ['--headless=new', '--enable-unsafe-swiftshader', '--remote-debugging-port=9355', `--user-data-dir=${join(tmp, 'p')}`, '--no-first-run', 'http://localhost:3055/icon-192.png'], { stdio: 'ignore' });
let page; for (let i = 0; i < 60 && !page; i++) { await sleep(250); try { page = (await (await fetch('http://127.0.0.1:9355/json')).json()).find((x) => x.type === 'page' && x.url.includes('3055')); } catch { /* still starting */ } }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let n = 0; const wait = {};
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) wait[d.id](d); else if (d.method === 'Runtime.consoleAPICalled') console.log(d.params.args.map((a) => a.value).join(' ')); };
const send = (method, params) => new Promise((r) => { wait[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (expression) => { const { result: r } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send('Runtime.enable', {});
const ids = await js(`(async () => { window.C = await import('/src/characters.js'); window.S = await import('/src/shader.js'); window.B = await import('/src/blink.js'); return C.CHARACTERS.map(c => c.id); })()`);
for (const id of ids) {
  const strip = await js(`(() => {
    const c = Object.assign(document.createElement('canvas'), { width: ${SIZE}, height: ${SIZE} }), all = Object.assign(document.createElement('canvas'), { width: ${SIZE * FRAMES}, height: ${SIZE} }), g = all.getContext('2d');
    const r = S.runShader(c, C.fragFor('${id}'), ({ t }) => ({ blink: B.blinkAt(t), jump: 0 }), { at: 0 });
    for (let i = 0; i < ${FRAMES}; i++) { r.draw(i * C.LOOP / ${FRAMES}, false); g.drawImage(c, i * ${SIZE}, 0); }
    r.free(); return all.toDataURL('image/png').split(',')[1];
  })()`);
  writeFileSync(join(tmp, `${id}.png`), Buffer.from(strip, 'base64'));
}
ws.close(); browser.kill(); await vite.close();
mkdirSync('public/c', { recursive: true });
const py = spawnSync('python', ['-c', `
import sys, glob, os
from PIL import Image
src, n, size = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
for f in glob.glob(os.path.join(src, '*.png')):
    s = Image.open(f).convert('RGBA'); name = os.path.basename(f)[:-4]
    fr = [s.crop((i*size, 0, (i+1)*size, size)) for i in range(n)]
    fr[0].resize((192, 192), Image.LANCZOS).save('public/c/%s.webp' % name, quality=84, method=6)
    a = [x.resize((144, 144), Image.LANCZOS) for x in fr]
    if n > 1: a[0].save('public/c/%s-a.webp' % name, save_all=True, append_images=a[1:], duration=2400//n, loop=0, quality=62, method=4)
`, tmp, String(FRAMES), String(SIZE)], { stdio: 'inherit' });
await sleep(300); try { rmSync(tmp, { recursive: true, force: true }); } catch { /* the browser may still hold a file */ }
process.exit(py.status);
