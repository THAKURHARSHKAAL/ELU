// Photos and videos for Moments. Everything is made small on the phone first, and loses the place it was taken.
import { DEMO, SERVER, post } from './api.js';

const MB = 1_000_000, VIDEO_MAX = 11.5 * MB, SECONDS = 60, SIDE = 1280;
const local = new Map(); // the demo has no web server, so its files stay in memory
export const mediaUrl = (id) => (DEMO ? local.get(id) : `${SERVER}/api/media/${id}`);
export const keepLocal = (id, url) => local.set(id, url);

const toBase64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(new Error('This file couldn’t be read')); r.readAsDataURL(blob); });
async function shrinkPhoto(file) {
  let pic;
  try { pic = await createImageBitmap(file); } catch { throw new Error('This file isn’t a photo ELU can open'); }
  const k = Math.min(1, SIDE / Math.max(pic.width, pic.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(pic.width * k), height: Math.round(pic.height * k) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height);
  for (const q of [0.84, 0.7, 0.5]) { const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (b && b.size < 1.1 * MB) return b; }
  throw new Error('This photo is too big');
}

/** Phones write the place and the phone's name into videos. This blanks those parts and leaves the picture and sound alone. */
export function cleanVideo(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), name = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  (function walk(from, to) {
    for (let at = from; at + 8 <= to;) {
      let size = v.getUint32(at), head = 8; const type = name(at + 4);
      if (size === 1 && at + 16 <= to) { size = v.getUint32(at + 8) * 2 ** 32 + v.getUint32(at + 12); head = 16; }
      if (size === 0) size = to - at;
      if (size < head || at + size > to) return;
      if (['udta', 'meta', 'uuid'].includes(type)) { bytes.set([0x66, 0x72, 0x65, 0x65], at + 4); bytes.fill(0, at + head, at + size); } // now an empty "free" part
      else if (type === 'moov' || type === 'trak') walk(at + head, at + size);
      at += size;
    }
  })(0, bytes.length);
  return bytes;
}
const once = (el, ok) => new Promise((yes, no) => { el.addEventListener(ok, yes, { once: true }); el.addEventListener('error', () => no(new Error('This phone can’t open that video')), { once: true }); });
/** Plays the video once and records it smaller. It takes as long as the video does. */
async function shrinkVideo(el, seconds, onProgress) {
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) throw new Error('This video is too big. Pick a shorter one');
  const k = Math.min(1, 854 / Math.max(el.videoWidth, el.videoHeight)), even = (n) => Math.max(2, Math.round((n * k) / 2) * 2);
  const c = Object.assign(document.createElement('canvas'), { width: even(el.videoWidth), height: even(el.videoHeight) }), g = c.getContext('2d'), stream = c.captureStream(30);
  const sound = new AudioContext(), out = sound.createMediaStreamDestination();
  sound.createMediaElementSource(el).connect(out);
  await Promise.race([sound.resume(), new Promise((ok) => setTimeout(ok, 500))]);
  stream.addTrack(out.stream.getAudioTracks()[0]);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(2_200_000, (VIDEO_MAX * 8 * 0.8) / seconds - 96_000), audioBitsPerSecond: 96_000 }), parts = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  let raf;
  try {
    el.currentTime = 0; el.muted = false;
    await el.play().catch(() => { el.muted = true; return el.play(); });
    rec.start(1000);
    await new Promise((ok, no) => {
      let last = 0, still = performance.now();
      const draw = () => {
        g.drawImage(el, 0, 0, c.width, c.height);
        if (el.currentTime !== last) { last = el.currentTime; still = performance.now(); onProgress?.(Math.min(0.99, last / seconds)); }
        if (el.ended || el.currentTime >= seconds) return ok();
        if (performance.now() - still > 8000) return no(new Error('This video couldn’t be made smaller. Pick a shorter one'));
        raf = requestAnimationFrame(draw);
      };
      draw();
    });
    const done = new Promise((ok) => { rec.onstop = ok; }); rec.stop(); await done;
  } finally { cancelAnimationFrame(raf); el.pause(); sound.close().catch(() => {}); stream.getTracks().forEach((t) => t.stop()); }
  return new Blob(parts, { type: type.split(';')[0] });
}
async function prepareVideo(file, onProgress) {
  const el = document.createElement('video'), url = URL.createObjectURL(file);
  el.preload = 'auto'; el.playsInline = true; el.src = url;
  try {
    await once(el, 'loadeddata');
    if (!el.videoWidth) throw new Error('This phone can’t open that video');
    const long = Number.isFinite(el.duration) ? el.duration : SECONDS;
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer()), mp4 = String.fromCharCode(...head.subarray(4, 8)) === 'ftyp', webm = head[0] === 0x1a && head[1] === 0x45;
    if (file.size <= VIDEO_MAX && long <= SECONDS + 1 && (mp4 || webm)) return mp4 ? new Blob([cleanVideo(new Uint8Array(await file.arrayBuffer()))], { type: 'video/mp4' }) : file;
    const small = await shrinkVideo(el, Math.min(long, SECONDS), onProgress);
    if (small.size > 12 * MB) throw new Error('This video is too big. Pick a shorter one');
    return small;
  } finally { el.removeAttribute('src'); el.load(); URL.revokeObjectURL(url); }
}
/** Makes a photo or video small, uploads it, and gives back { id, kind }. */
export async function uploadMedia(file, onProgress) {
  const blob = file.type.startsWith('video/') ? await prepareVideo(file, onProgress) : await shrinkPhoto(file);
  const m = await post('/media', { data: await toBase64(blob) });
  if (DEMO) keepLocal(m.id, URL.createObjectURL(blob));
  return m;
}
