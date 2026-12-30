// npm run live: starts the voice server and ELU together, so phones on your Wi-Fi can talk to each other.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir, networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const exe = process.platform === 'win32' ? 'livekit-server.exe' : 'livekit-server';
const bin = process.env.LIVEKIT_BIN || [join(homedir(), 'dev/tools/livekit', exe), '/opt/homebrew/bin/livekit-server', '/usr/local/bin/livekit-server'].find(existsSync);
if (!bin) { console.error('The LiveKit voice server isn’t installed. Get it from https://github.com/livekit/livekit/releases, then set LIVEKIT_BIN to the program.'); process.exit(1); }

// The Wi-Fi address other phones can reach, not a virtual machine's.
const nets = Object.entries(networkInterfaces()).flatMap(([name, list]) => list.filter((x) => x.family === 'IPv4' && !x.internal && !x.address.startsWith('169.254.')).map((x) => ({ name, ip: x.address })));
const score = (n) => (/wi-?fi|wlan|^en0/i.test(n.name) ? 0 : /vmware|virtual|vbox|hyper-v|wsl|docker|veth|bridge|tailscale/i.test(n.name) ? 2 : 1);
const ip = process.env.HOST_IP || nets.sort((a, b) => score(a) - score(b))[0]?.ip || '127.0.0.1';
const port = process.env.PORT || '3000', key = 'elu', secret = `s${randomBytes(24).toString('hex')}`;

const voice = spawn(bin, ['--dev', '--bind', '0.0.0.0', '--node-ip', ip, '--keys', `${key}: ${secret}`], { stdio: ['ignore', 'ignore', process.env.VOICE_LOG ? 'inherit' : 'ignore'] });
const app = spawn(process.execPath, ['--env-file-if-exists=../.env', 'src/index.js'], { cwd: fileURLToPath(new URL('../server', import.meta.url)), stdio: 'inherit', env: { ...process.env, PORT: port, LIVEKIT_URL: `ws://${ip}:7880`, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } });
const stop = (code = 0) => { voice.kill(); app.kill(); process.exit(code); };
voice.on('error', (e) => { console.error('The voice server didn’t start:', e.message); stop(1); });
voice.on('exit', (code) => { console.error(`The voice server stopped (${code}). Is another one already running?`); stop(1); });
app.on('exit', (code) => stop(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => stop());
console.log(`\nVoice is on.\n  On this computer:   http://localhost:${port}\n  In ELU Test on a phone on the same Wi-Fi, choose "connect to your ELU server" and type:   ${ip}:${port}\n`);
