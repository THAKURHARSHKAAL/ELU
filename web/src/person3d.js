// Draws ELU's people live. Loaded only when a screen shows one, because the 3D library is big.
import { ACESFilmicToneMapping, AnimationClip, AnimationMixer, Bone, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, Euler, FrontSide, Group, LoopOnce, Matrix4, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Quaternion, QuaternionKeyframeTrack, Scene, Skeleton, SkinnedMesh, SRGBColorSpace, TextureLoader, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PEOPLE } from './characters.js';

const TYPES = { Int16: Int16Array, Int8: Int8Array, Uint8: Uint8Array, Uint16: Uint16Array, Float32: Float32Array };
const files = new Map();
/** Our own small format: a JSON header, then number lists. Made by scripts/people. */
function read(url) {
  if (!files.has(url)) files.set(url, (async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    head.part = Object.fromEntries(Object.entries(head.parts).map(([k, [at, len, type]]) => [k, new TYPES[type](b, 4 + n + at, len)]));
    return head;
  })().catch((e) => { files.delete(url); throw e; }));
  return files.get(url);
}
const pictures = new TextureLoader();
async function build(id) {
  const g = PEOPLE.find((p) => p.id === id).g;
  const [h, moves] = await Promise.all([read(`/p/${id}.bin`), read(`/p/moves-${g}.bin`)]), { pos, nor, uv, si, sw, idx } = h.part, n = pos.length / 3, geo = new BufferGeometry();
  const xyz = new Float32Array(n * 3);
  for (let i = 0; i < xyz.length; i++) xyz[i] = pos[i] / 32767 * h.S + h.mid[i % 3];
  geo.setAttribute('position', new BufferAttribute(xyz, 3)); geo.setAttribute('normal', new BufferAttribute(nor, 4, true)); geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new BufferAttribute(sw, 4, true)); geo.setIndex(new BufferAttribute(idx, 1));
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = h.morphs.map((_, k) => { const a = new Float32Array(n * 3), at = h.part[`ma${k}`], d = h.part[`md${k}`]; at.forEach((v, i) => { for (let j = 0; j < 3; j++) a[v * 3 + j] = d[i * 3 + j] / 32767 * h.mm; }); return new BufferAttribute(a, 3); });
  h.groups.forEach(([start, count], i) => geo.addGroup(start, count, i));
  const mats = await Promise.all(h.groups.map(async ([, , kind]) => {
    const map = await pictures.loadAsync(`/p/${id}-${kind}.webp`); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    return new MeshStandardMaterial({ map, roughness: { head: 0.62, opacity: 1 }[kind] || 0.85, side: kind === 'opacity' ? DoubleSide : FrontSide, ...(kind === 'opacity' && { transparent: true, alphaTest: 0.3, depthWrite: true }) });
  }));
  const bones = h.nodes.map(([name, , p, q, s]) => { const b = new Bone(); b.name = name; b.position.fromArray(p); b.quaternion.fromArray(q); b.scale.fromArray(s); return b; });
  const top = new Group(), root = new Group(), mesh = new SkinnedMesh(geo, mats);
  h.nodes.forEach(([, up], i) => (up < 0 ? top : bones[up]).add(bones[i]));
  new Matrix4().fromArray(h.top).decompose(top.position, top.quaternion, top.scale); new Matrix4().fromArray(h.mesh).decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.frustumCulled = false; root.add(top, mesh); root.updateMatrixWorld(true);
  mesh.bind(new Skeleton(h.joints.map((i) => bones[i]), h.inv.map((m) => new Matrix4().fromArray(m))), new Matrix4().fromArray(h.bind));
  const mix = new AnimationMixer(root), act = {}, known = new Set(bones.map((b) => b.name));
  for (const [name, c] of Object.entries(moves.clips)) {
    const times = Float32Array.from({ length: c.n }, (_, i) => i / moves.fps), all = moves.part[name], tracks = [];
    c.tracks.forEach((t, i) => { if (known.has(t)) tracks.push(new QuaternionKeyframeTrack(`${t}.quaternion`, times, Float32Array.from(all.subarray(i * c.n * 4, (i + 1) * c.n * 4), (x) => x / 32767))); });
    act[name] = mix.clipAction(new AnimationClip(name, -1, tracks));
  }
  act.wave.setLoop(LoopOnce); act.wave.clampWhenFinished = true;
  act.idle.play();
  const bone = (k) => bones.find((b) => b.name === `Bip01_${k}`);
  return { root, mix, act, face: mesh.morphTargetInfluences, head: bone('Head'), neck: bone('Neck'), blink: Math.random() * 3, free: () => { geo.dispose(); mats.forEach((m) => { m.map.dispose(); m.dispose(); }); mesh.skeleton.dispose(); } };
}

// Starting 3D and sending pictures to the graphics chip is the slow part, so one canvas and the last few people are kept and move from screen to screen.
let gl = null, sky = null, current = null;
const cast = new Map();
function renderer() {
  if (gl) return gl;
  gl = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1;
  const env = new PMREMGenerator(gl); sky = env.fromScene(new RoomEnvironment(), 0.04).texture; env.dispose();
  // If the phone takes the graphics memory back, start fresh next time and show the picture until then.
  gl.domElement.addEventListener('webglcontextlost', () => { current?.stop(true); gl = null; cast.clear(); });
  return gl;
}
async function call(id) {
  const p = cast.get(id) || build(id);
  cast.delete(id); cast.set(id, p); p.catch(() => cast.delete(id));
  return p;
}
function tidy(inUse) { for (const [id, p] of cast) if (cast.size > 5 && !inUse.includes(id)) { cast.delete(id); p.then((x) => x.free()); } }

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3, Q = new Quaternion(), E = new Euler();
/** Shows one or more people inside a box. Only one box at a time has them. Returns { wave, stop }. Rejects when the phone can't draw 3D. */
export async function show(box, ids, { intro = false, onReady, onLost } = {}) {
  current?.stop();
  let live = true, raf = 0, visible = true;
  const mine = { stop: (lost) => { if (!live) return; live = false; cancelAnimationFrame(raf); seen.disconnect(); removeEventListener('pointermove', point); if (canvas.parentNode === box) canvas.remove(); if (current === mine) current = null; if (lost) onLost?.(); } };
  current = mine;
  const canvas = renderer().domElement, scene = new Scene(), cam = new PerspectiveCamera(17, 1, 5, 3000), people = [];
  scene.environment = sky; scene.environmentIntensity = 0.55;
  for (const [c, n, x, y, z] of [['#fff1e2', 2.3, -120, 260, 220], ['#e6f4ff', 1.1, 160, 220, -200], ['#ffe3ee', 0.6, 200, 120, 160]]) { const l = new DirectionalLight(c, n); l.position.set(x, y, z); l.target.position.set(0, 150, 0); scene.add(l, l.target); }
  let zoom = Math.min(devicePixelRatio || 1, 2), slow = 0, last = 0, t0 = 0, size = '';
  const aim = [0, 0], look = [0, 0];
  const point = (e) => { aim[0] = (e.clientX / innerWidth - 0.5) * 0.7; aim[1] = (e.clientY / innerHeight - 0.4) * 0.3; };
  const seen = new IntersectionObserver(([x]) => { visible = x.isIntersecting; if (visible && live && people.length && !raf && !still()) { last = 0; raf = requestAnimationFrame(frame); } });
  const wave = (i = 0) => {
    const p = people[i];
    if (!p || still() || (p.act.wave.isRunning() && p.act.wave.time < 4)) return;
    p.act.wave.reset().fadeIn(0.3).play(); p.act.idle.fadeOut(0.3); p.until = p.act.wave.getClip().duration - 0.5;
  };
  function draw(t, dt) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const now = `${w} ${h} ${zoom}`;
    if (now !== size) { size = now; gl.setDrawingBufferSize(w, h, zoom); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    look[0] += (aim[0] - look[0]) * 0.06; look[1] += (aim[1] - look[1]) * 0.06;
    for (const p of people) {
      p.mix.update(dt);
      if (p.until && p.act.wave.time > p.until) { p.until = 0; p.act.wave.fadeOut(0.45); p.act.idle.reset().fadeIn(0.45).play(); }
      p.head.quaternion.multiply(Q.setFromEuler(E.set(look[0] * 0.6 - p.root.rotation.y * 0.6, 0.03 * Math.sin(t * 0.9 + p.blink), look[1] * 0.6)));
      p.neck.quaternion.multiply(Q.setFromEuler(E.set(look[0] * 0.3, 0, 0)));
      const b = (t + p.blink) % 3.7;
      p.face[0] = still() ? 0.06 : Math.max(0.06, 1 - Math.abs(b - 0.12) / 0.09); p.face[1] = 0.62 + 0.2 * Math.sin(t * 0.8 + p.blink) + (p.until ? 0.2 : 0); p.face[3] = p.until ? 0.35 : 0.1;
    }
    // From the belt up. Narrow screens step back so everyone fits.
    const come = intro && !still() ? ease(t / 1.7) : 1, wide = people.length > 1 ? 158 : 80, high = Math.max(104, wide / cam.aspect), far = high / 2 / Math.tan(cam.fov * Math.PI / 360);
    const turn = (1 - come) * 1.5, d = far * (1 + (1 - come) * 2.4);
    cam.position.set(Math.sin(turn) * d, 146 + (1 - come) * 60, Math.cos(turn) * d); cam.lookAt(0, 200 - high / 2 + (high > 130 ? (high - 130) * 0.25 : 0), 0);
    gl.render(scene, cam);
  }
  function frame(now) {
    raf = 0;
    if (!live) return;
    t0 ||= now;
    const ms = last ? now - last : 16; last = now;
    if (now - t0 > 1500) { slow = ms > 34 ? slow + (ms > 90 ? 3 : 1) : Math.max(0, slow - 0.3); if (slow > 8 && zoom > 0.75) { zoom = Math.max(0.75, zoom * 0.75); slow = 0; } }
    draw((now - t0) / 1000, Math.min(ms, 100) / 1000);
    if (visible && !still()) raf = requestAnimationFrame(frame);
  }
  try { people.push(...await Promise.all(ids.map(call))); } catch (e) { mine.stop(); throw e; }
  tidy(ids);
  if (!live) return { wave() {}, stop() {} };
  box.append(canvas);
  const duo = people.length > 1;
  people.forEach((p, i) => { p.root.position.x = duo ? (i - (people.length - 1) / 2) * 54 : 0; p.root.rotation.y = duo ? (i ? -0.16 : 0.16) : 0.12; p.mix.stopAllAction(); p.act.idle.reset().play(); p.until = 0; scene.add(p.root); });
  // Prepares the drawing in the background, so the page doesn't freeze.
  await gl.compileAsync(scene, cam);
  if (!live) return { wave() {}, stop() {} };
  draw(0, 0.5); onReady?.();
  addEventListener('pointermove', point); seen.observe(canvas);
  if (!still()) { raf ||= requestAnimationFrame(frame); setTimeout(() => live && wave(0), intro ? 500 : 700); }
  return { wave, stop: () => mine.stop(), draw };
}
