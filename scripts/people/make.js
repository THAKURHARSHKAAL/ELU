import { person, clip, stage, draw, MORPHS } from '/lib.js';
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
const T = window.THREE;
/** Header (JSON) + typed arrays, each starting on 4 bytes. */
function pack(head, arrays) {
  let at = 0; head.parts = {}; for (const [k, a] of Object.entries(arrays)) { head.parts[k] = [at, a.length, a.constructor.name.replace('Array', '')]; at += (a.byteLength + 3) & ~3; }
  let j = new TextEncoder().encode(JSON.stringify(head)); const jl = (j.length + 3) & ~3, u = new Uint8Array(4 + jl + at); u.fill(32, 4, 4 + jl); new DataView(u.buffer).setUint32(0, jl, true); u.set(j, 4);
  for (const [k, a] of Object.entries(arrays)) u.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 4 + jl + head.parts[k][0]); return u;
}
const r5 = (l) => [...l].map((x) => +x.toFixed(5));
export function model(p) {
  const g = p.mesh.geometry, P = g.attributes.position, n = P.count, box = new T.Box3().setFromBufferAttribute(P), mid = box.getCenter(new T.Vector3()), half = box.getSize(new T.Vector3()).multiplyScalar(.5), S = Math.max(half.x, half.y, half.z);
  const pos = new Int16Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), idx = new Uint16Array(g.index.array);
  if (n > 65535) throw new Error('too many vertices');
  let mm = 0; for (const a of g.morphAttributes.position) for (const x of a.array) mm = Math.max(mm, Math.abs(x));
  for (let i = 0; i < n; i++) {
    pos.set([(P.getX(i) - mid.x) / S * 32767, (P.getY(i) - mid.y) / S * 32767, (P.getZ(i) - mid.z) / S * 32767], i * 3); const N = g.attributes.normal; nor.set([N.getX(i) * 127, N.getY(i) * 127, N.getZ(i) * 127], i * 4); uv.set([g.attributes.uv.getX(i), g.attributes.uv.getY(i)], i * 2);
    const w = [0, 1, 2, 3].map((k) => g.attributes.skinWeight.getComponent(i, k)), sum = w.reduce((a, b) => a + b) || 1, q = w.map((x) => Math.round(x / sum * 255)); q[0] += 255 - q.reduce((a, b) => a + b); sw.set(q, i * 4); si.set([0, 1, 2, 3].map((k) => g.attributes.skinIndex.getComponent(i, k)), i * 4);
  }
  // Morphs only touch the face, so keep just the vertices that move.
  const arrays = { pos, nor, uv, si, sw, idx }; g.morphAttributes.position.forEach((a, k) => { const at = [], d = []; for (let i = 0; i < n; i++) { const v = [a.getX(i), a.getY(i), a.getZ(i)]; if (Math.max(...v.map(Math.abs)) > .004) { at.push(i); d.push(...v.map((x) => Math.round(x / mm * 32767))); } } arrays['ma' + k] = new Uint16Array(at); arrays['md' + k] = new Int16Array(d); });
  const sk = p.mesh.skeleton, keep = new Set(sk.bones); for (const b of sk.bones) for (let q = b.parent; q?.isBone; q = q.parent) keep.add(q);
  const nodes = []; p.o.traverse((x) => { if (keep.has(x)) nodes.push(x); }); p.o.updateMatrixWorld(true);
  const top = nodes[0].parent.matrixWorld.clone(); p.pose0?.();
  const head = { v: 1, mid: mid.toArray(), S, mm, morphs: Object.keys(MORPHS), groups: g.groups.map((x) => [x.start, x.count, p.mesh.material[x.materialIndex].name]), top: r5(top.elements), mesh: r5(p.mesh.matrixWorld.elements), bind: r5(p.mesh.bindMatrix.elements),
    nodes: nodes.map((x) => [x.name, nodes.indexOf(x.parent), r5(x.position), r5(x.quaternion), r5(x.scale)]), joints: sk.bones.map((x) => nodes.indexOf(x)), inv: sk.boneInverses.map((x) => r5(x.elements)) };
  return pack(head, arrays);
}
export function moves(clips, fps = 12) {
  const head = { fps, clips: {} }, arrays = {};
  for (const [name, c, from = 0, to = c.duration] of clips) { const n = Math.floor((to - from) * fps) + 1, tr = c.tracks, out = new Int16Array(n * tr.length * 4); const q = tr.map((t) => t.createInterpolant()); let at = 0;
    for (const it of q) for (let i = 0; i < n; i++) { const v = it.evaluate(from + i / fps), l = Math.hypot(...v); for (let k = 0; k < 4; k++) out[at++] = Math.round(v[k] / l * 32767); }
    head.clips[name] = { n, tracks: tr.map((t) => t.name.split('.')[0]) }; arrays[name] = out; }
  return pack(head, arrays);
}
const pic = (cv, type = 'image/webp', q = .82) => cv.toDataURL(type, q).split(',')[1];
const add = (b, x, y, z) => b && b.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(x, y, z)));
window.make = async (id, file, code, g, turn, opt = {}) => {
  const p = await person(file, code), out = {}, bad = [];
  p.mesh.updateMatrixWorld(true); out.model = b64(model(p));
  out.tex = Object.fromEntries(p.mesh.material.map((m) => [m.name, pic(m.map.image, 'image/webp', m.name === 'head' ? .86 : .8)]));
  const idle = await clip(`${g}_idle_breathe_01.max.fbx`), mx = new T.AnimationMixer(p.o); mx.clipAction(idle).play(); mx.setTime(opt.at ?? .5);
  const base = Object.fromEntries(Object.entries(p.bones).map(([k, b]) => [k, b.quaternion.clone()]));
  const s = stage(480, 480); s.add(p.root); p.root.rotation.y = turn; p.root.updateMatrixWorld(true);
  const h = p.bones.Bip01_Head.getWorldPosition(new T.Vector3()), cam = new T.PerspectiveCamera(17, 1, 5, 2000), cy = h.y + (opt.up ?? -2); cam.position.set(h.x, cy + 3, h.z + (opt.far ?? 172)); cam.lookAt(h.x, cy, h.z);
  const F = 36, frames = [];
  const set = (f) => { const a = f / F * Math.PI * 2; for (const [k, b] of Object.entries(p.bones)) b.quaternion.copy(base[k]);
    add(p.bones.Bip01_Neck, 0, 0, -.02 * Math.sin(a)); add(p.bones.Bip01_Head, -turn * .55 + .07 * Math.sin(a), .035 * Math.sin(a + .8), .035 * Math.sin(2 * a)); add(p.bones.Bip01_Spine1, 0, .018 * Math.sin(a), .012 * Math.sin(a * 2));
    const d = Math.abs(f - 24), m = p.mesh.morphTargetInfluences; m[0] = f < 0 ? .06 : d < 1 ? .95 : d < 2 ? .5 : .06; m[1] = .62 + (f < 0 ? 0 : .2 * Math.sin(a)); m[3] = f < 0 ? .1 : .12 + .12 * Math.sin(a); m[2] = .03; };
  set(-0.001); out.still = pic(draw(s, cam), 'image/webp', .9);
  s.remove(p.root); const s2 = stage(256, 256); s2.add(p.root);
  for (let f = 0; f < F; f++) { set(f); frames.push(pic(draw(s2, cam), 'image/png')); } out.frames = frames;
  return out;
};
window.anims = async () => { const o = {}; for (const g of 'fm') { const c = async (n) => clip(`${g}_${n}.max.fbx`), idle = await c('idle_breathe_01'), wave = await c('wave_01'), talk = await c('gestic_talk_relaxed_01'); o[g] = b64(moves([['idle', idle], ['wave', wave], ['talk', talk, 0, Math.min(6, talk.duration)]])); o['i' + g] = [idle, wave, talk].map((x) => x.duration).join(); } return o; };
window.made = true;
const keep = (name, b) => { const a = document.createElement('a'); a.href = `data:application/octet-stream;base64,${b}`; a.download = name; a.click(); return new Promise((ok) => setTimeout(ok, 150)); };
window.save = async (id, ...a) => { const r = await window.make(id, ...a); await keep(`${id}.bin`, r.model); for (const [k, b] of Object.entries(r.tex)) await keep(`${id}-${k}.webp`, b); await keep(`${id}.webp`, r.still); for (const [i, b] of r.frames.entries()) await keep(`${id}-${String(i).padStart(2, '0')}.png`, b); };
window.saveMoves = async () => { const m = await window.anims(); for (const g of 'fm') await keep(`moves-${g}.bin`, m[g]); };
