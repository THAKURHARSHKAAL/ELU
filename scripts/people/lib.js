import * as THREE from 'three'; import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'; import { TGALoader } from 'three/addons/loaders/TGALoader.js'; import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'; import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const fbx = new FBXLoader(), tgaL = new TGALoader();
fbx.manager.addHandler?.(/\.tga$/i, { setPath() { return this; }, load() { return new THREE.Texture(); }, setCrossOrigin() { return this; } });
const shape = (a) => a.map((x) => 'blendShape1.' + x);
export const MORPHS = { blink: { AK_09_EyeBlinkLeft: 1, AK_10_EyeBlinkRight: 1 }, smile: { AK_44_MouthSmileLeft: 1.9, AK_45_MouthSmileRight: 1.9, AK_07_CheekSquintLeft: .9, AK_08_CheekSquintRight: .9, AK_19_EyeSquintLeft: .35, AK_20_EyeSquintRight: .35 }, open: { AA_VI_10_aa: 1 }, brow: { AK_03_BrowInnerUp: 1, AK_04_BrowOuterUpLeft: .6, AK_05_BrowOuterUpRight: .6 } };
/** Spreads colour into the empty (black) parts, so edges don't go dark when a picture is shown small. */
function spread(c) {
  const lv = [c]; let w = c.width; const X = (k) => k.getContext('2d');
  const d = X(c).getImageData(0, 0, w, w), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i] + a[i + 1] + a[i + 2] < 9) a[i + 3] = 0;
  const cut = document.createElement('canvas'); cut.width = cut.height = w; X(cut).putImageData(d, 0, 0); lv[0] = cut;
  while (w > 2) { w >>= 1; const k = document.createElement('canvas'); k.width = k.height = w; X(k).imageSmoothingEnabled = true; X(k).drawImage(lv.at(-1), 0, 0, w, w); for (let i = 0; i < 6; i++) X(k).drawImage(k, 0, 0); lv.push(k); }
  const o = document.createElement('canvas'); o.width = o.height = c.width; const x = X(o); for (const k of lv.reverse()) x.drawImage(k, 0, 0, c.width, c.width); return o;
}
/** One indexed mesh with four morphs, and pictures as canvases. */
export async function person(name, code, hat) {
  const o = await fbx.loadAsync(`/src/${name}_facial.fbx`); let m; o.traverse((x) => { if (x.isSkinnedMesh && !m) m = x; });
  const g0 = m.geometry, dict = m.morphTargetDictionary, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, g0.attributes[k].clone());
  const names = Object.keys(MORPHS);
  names.forEach((n, i) => { const a = new Float32Array(g0.attributes.position.count * 3); for (const [s, w] of Object.entries(MORPHS[n])) { const j = dict['blendShape1.' + s]; if (j === undefined) { console.error('no shape', name, s); continue; } const src = g0.morphAttributes.position[j].array; for (let q = 0; q < a.length; q++) a[q] += src[q] * w; } g.setAttribute('m' + i, new THREE.BufferAttribute(a, 3)); });
  // Drop triangles group by group so vertices can be shared.
  const mats = [].concat(m.material).map((x) => x.name.split(':')[0]), order = mats.map(() => []);
  for (const s of (g0.groups.length ? g0.groups : [{ start: 0, count: g0.attributes.position.count, materialIndex: 0 }])) for (let i = 0; i < s.count; i++) order[s.materialIndex].push(s.start + i);
  g.setIndex(order.flat()); const flat = g.toNonIndexed(); g.dispose(); let at = 0; const groups = order.map((l) => { const r = { start: at, count: l.length }; at += l.length; return r; });
  const out = mergeVertices(flat, 1e-4); groups.forEach((s, i) => out.addGroup(s.start, s.count, i));
  out.morphAttributes.position = names.map((n, i) => { const a = out.attributes['m' + i]; out.deleteAttribute('m' + i); return a; }); out.morphTargetsRelative = true;
  const pic = async (kind, size) => { try { const t = await tgaL.loadAsync(`/src/${code}_${kind}_color.tga`), c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); const im = t.image; let src = im; if (im.data) { const f = document.createElement('canvas'); f.width = im.width; f.height = im.height; const d = f.getContext('2d'); d.putImageData(new ImageData(new Uint8ClampedArray(im.data.buffer, im.data.byteOffset, im.data.byteLength), im.width, im.height), 0, 0); src = f; } x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, size, size); if (code === 'm022' && kind === 'body') { x.save(); x.scale(-1, 1); x.drawImage(c, 424, 490, 72, 60, -592, 490, 72, 60); x.restore(); } return kind === 'opacity' ? c : spread(c); } catch (e) { return null; } };
  const mat = [];
  for (const n of mats) { const kind = /head/.test(n) ? 'head' : /opac/.test(n) ? 'opacity' : /hat/.test(n) ? 'hat' : 'body', c = await pic(kind, kind === 'hat' ? 512 : kind === 'opacity' ? 768 : 1024); if (!c) console.error('no picture', name, n);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const z = new THREE.MeshStandardMaterial({ map: t, roughness: { head: .62, opacity: 1 }[kind] || .85, metalness: 0, side: kind === 'opacity' ? THREE.DoubleSide : THREE.FrontSide }); if (kind === 'opacity') { z.transparent = true; z.alphaTest = .3; z.depthWrite = true; } z.name = kind; mat.push(z); }
  const mesh = new THREE.SkinnedMesh(out, mat); mesh.name = 'body'; mesh.frustumCulled = false; o.updateMatrixWorld(true);
  const root = new THREE.Group(); const parent = m.parent; parent.remove(m); root.add(o); parent.add(mesh); mesh.position.copy(m.position); mesh.quaternion.copy(m.quaternion); mesh.scale.copy(m.scale); mesh.updateMatrixWorld(true);
  mesh.bind(m.skeleton, m.bindMatrix); mesh.morphTargetInfluences = names.map(() => 0); mesh.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i]));
  const bones = {}; o.traverse((x) => { if (x.isBone) bones[x.name] ??= x; });
  return { root, mesh, bones, mats, o };
}
export async function clip(f) { const o = await fbx.loadAsync('/src/' + f); const a = o.animations[0]; a.tracks = a.tracks.filter((t) => t.name.endsWith('.quaternion') && !/Footsteps|Nub/.test(t.name)); return a; }
let R;
export function stage(w, h) {
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); document.body.append(R.domElement); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.08; R.env = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture; }
  R.setPixelRatio(1); R.setSize(w, h); const s = new THREE.Scene(); s.environment = R.env; s.environmentIntensity = .55;
  const key = new THREE.DirectionalLight('#fff1e2', 2.3); key.position.set(-120, 260, 220); const rim = new THREE.DirectionalLight('#e6f4ff', 1.1); rim.position.set(160, 220, -200); const fill = new THREE.DirectionalLight('#ffe3ee', .6); fill.position.set(200, 120, 160); s.add(key, rim, fill, key.target, rim.target, fill.target);
  for (const l of [key, rim, fill]) l.target.position.set(0, 150, 0);
  return s;
}
export const draw = (s, cam) => { R.render(s, cam); return R.domElement; };
Object.assign(window, { THREE, person, clip, stage, draw, R: () => R, ready: true });
