// Runs one full-screen fragment shader on a canvas. Every shader gets res, time and look (where the finger or mouse is).
const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shapes and lighting shared by the mascot and the characters. */
export const KIT = `
precision highp float;
uniform vec2 res, look; uniform float time;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.) / max(k1, .001); }
float cap(vec3 p, vec3 a, vec3 b, float r1, float r2){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - mix(r1, r2, h); }
vec3 sky(vec3 d){ vec3 c = mix(vec3(.06, .2, .3), vec3(.62, .95, .95), smoothstep(-.5, 1., d.y)); return c + vec3(1.) * smoothstep(.93, .97, dot(d, normalize(vec3(-.5, .75, .45)))); }
`;

/** each({ t, fixed }) returns the shader's own uniforms for this frame. Returns a stop function, or null without WebGL. */
export function runShader(canvas, frag, each, { scale = 1.5, at } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: at !== undefined });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, KIT + frag]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
  }
  gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const where = {}, set = (k, v) => { where[k] ??= gl.getUniformLocation(prog, k); if (Array.isArray(v)) gl.uniform2f(where[k], ...v); else gl.uniform1f(where[k], v); };
  let zoom = Math.min(devicePixelRatio || 1, scale), raf, t0, last = 0, slow = 0, quick = 0, raises = 3;
  const best = zoom;
  const aim = [0, 0], look = [0, 0];
  const move = (e) => { aim[0] = -(e.clientX / innerWidth - .5) * 1.1; aim[1] = -(e.clientY / innerHeight - .4) * .5; };
  const draw = (t, fixed) => {
    const w = at !== undefined ? canvas.width : Math.round(canvas.clientWidth * zoom), h = at !== undefined ? canvas.height : Math.round(canvas.clientHeight * zoom);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    set('res', [w, h]); set('look', look); set('time', t);
    for (const [k, v] of Object.entries(each({ t, fixed }))) set(k, v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (at !== undefined) return { draw, free }; // used to make the small pictures
  addEventListener('pointermove', move);
  const frame = (now) => {
    t0 ??= now;
    const fixed = still();
    // Drop the resolution on phones that can't keep up. If the lowest is still too slow, stop on a still pose.
    const ms = last && now - t0 > 1500 ? now - last : 0; // the first moments are slow on any phone, as the app is still loading
    quick = ms && ms < 22 ? quick + 1 : 0;
    if (quick > 90 && raises && zoom < best) { zoom = Math.min(best, zoom * 1.3); quick = 0; raises--; }
    slow = ms > 30 ? slow + (ms > 90 ? 3 : 1) : Math.max(0, slow - .2);
    if (slow > 6) {
      slow = 0;
      if (zoom > .6) zoom = Math.max(.6, zoom * Math.max(.5, Math.min(.8, Math.sqrt(25 / ms))));
      else if (ms > 60) { zoom = 1; draw(1, true); return; }
    }
    last = now;
    look[0] += (aim[0] - look[0]) * .06; look[1] += (aim[1] - look[1]) * .06;
    draw(fixed ? 1 : (now - t0) / 1000, fixed);
    if (!fixed) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); free(); };
}
