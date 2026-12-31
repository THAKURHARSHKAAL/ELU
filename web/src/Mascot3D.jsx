import { useEffect, useRef, useState } from 'react';
import { runShader } from './shader.js';

// The ELU bubble as a real 3D object, drawn by one small shader. No 3D library needed.
const FRAG = `
uniform float spin, depth, blink;
float bubble(vec3 p){
  return smin(ell(p, vec3(1.18, .94, .86)), cap(p, vec3(-.32, -.62, 0.), vec3(-.62, -1.2, 0.), .34, .05), .28);
}
vec3 turn(vec3 p){ p.y -= sin(time * 1.6) * .07; p.xz = rot(spin + look.x) * p.xz; p.yz = rot(look.y) * p.yz; return p; }
vec4 orb(float i){
  float a = time * (.5 + i * .07) + i * 2.1;
  return vec4(cos(a) * (1.75 + .12 * i), -.85 * sin(a) + .1 * sin(time + i), sin(a) * 1.25, .13 + .06 * mod(i * 1.7, 2.));
}
float ring(vec3 p){ p.xy = rot(.35) * p.xy; p.yz = rot(1.2 + sin(time * .5) * .15) * p.yz; return length(vec2(length(p.xy) - 1.72, p.z)) - .025; }
vec2 map(vec3 p){
  p.z += depth;
  vec2 d = vec2(bubble(turn(p)), 1.);
  float g = ring(p); if (g < d.x) d = vec2(g, 2.);
  for (int i = 0; i < 4; i++) { vec4 o = orb(float(i)); float s = length(p - o.xyz) - o.w; if (s < d.x) d = vec2(s, 3. + float(i)); }
  return d;
}
vec3 normal(vec3 p){ vec2 e = vec2(.002, -.002); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
vec3 paint(vec3 q){
  vec3 c = mix(vec3(.13, .5, .86), vec3(.4, .93, .8), smoothstep(-.9, .85, q.y - q.x * .25));
  if (q.z > 0.) {
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1. : 1.;
      vec2 e = q.xy - vec2(.4 * s, .14); e.y /= max(blink, .06);
      c = mix(c, vec3(1.), smoothstep(.2, .18, length(e)));
      vec2 u = e - vec2(.045, .02);
      c = mix(c, vec3(.05, .14, .22), smoothstep(.115, .1, length(u)));
      c = mix(c, vec3(1.), smoothstep(.04, .03, length(u - vec2(.035, .045))));
      vec2 k = (q.xy - vec2(.66 * s, -.12)) / vec2(1.5, 1.);
      c = mix(c, vec3(.98, .6, .76), .8 * smoothstep(.09, .06, length(k)));
    }
    vec2 m = q.xy - vec2(0., -.02);
    float arc = abs(length(m) - .27);
    c = mix(c, vec3(.05, .14, .22), smoothstep(.032, .02, arc) * smoothstep(-.12, -.15, m.y));
  }
  return c;
}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - res) / min(res.x, res.y);
  vec3 ro = vec3(0., 0., 5.4), rd = normalize(vec3(uv, -2.35));
  float t = 0., near = 1e3, m = 0.;
  for (int i = 0; i < 64; i++) {
    vec2 d = map(ro + rd * t);
    if (d.x < .002 * t) { m = d.y; break; }
    near = min(near, d.x / t); t += d.x * .9;
    if (t > 40.) break;
  }
  if (m < .5) { vec2 e = gl_FragCoord.xy / res; float g = .2 * exp(-near * 14.) * smoothstep(0., .22, min(min(e.x, 1. - e.x), min(e.y, 1. - e.y))); gl_FragColor = vec4(vec3(.35, .85, .9) * g, g); return; }
  vec3 p = ro + rd * t, n = normal(p), l = normalize(vec3(-.5, .8, .7));
  vec3 c = vec3(1., .78, .32);
  if (m < 1.5) c = paint(turn(p + vec3(0., 0., depth)));
  else if (m > 5.5) c = vec3(.55, .5, .98);
  else if (m > 4.5) c = vec3(.5, .93, .82);
  else if (m > 3.5) c = vec3(1., .8, .36);
  else if (m > 2.5) c = vec3(.97, .52, .74);
  float dif = max(dot(n, l), 0.), fres = pow(1. - max(dot(n, -rd), 0.), 3.);
  float shade = m < 1.5 ? 1. : .9;
  vec3 col = c * (.42 + .7 * dif) * shade + c * vec3(.1, .22, .3) * max(-n.y, 0.);
  col = mix(col, sky(reflect(rd, n)), .07 + .5 * fres);
  col += vec3(1.) * pow(max(dot(reflect(-l, n), -rd), 0.), 60.) * .55;
  gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;

const out = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 4;
const pose = (intro) => ({ t, fixed }) => {
  const come = fixed ? 1 : out(t / (intro ? 1.9 : 1.1)), leave = intro && !fixed ? Math.max(0, t - 2.75) ** 2 * 16 : 0;
  return {
    spin: (1 - come) * (intro ? 11 : 4) + (fixed ? 0 : Math.sin(t * .7) * .28), depth: (1 - come) * (intro ? 26 : 5) - Math.min(leave, 3.4),
    blink: fixed ? 1 : Math.min(1, Math.abs(((t + 1) % 3.4) - 3.2) / .12),
  };
};

export function Mascot3D({ intro = false }) {
  const ref = useRef(null), [flat, setFlat] = useState(false);
  useEffect(() => {
    const stop = runShader(ref.current, FRAG, pose(intro));
    if (!stop) setFlat(true);
    return stop || undefined;
  }, [intro]);
  return flat ? <img className="mascot-flat" src="/mascot.png" alt="" /> : <canvas ref={ref} className="mascot3d" aria-hidden="true" />;
}
/** ELU's friends, around the bubble: Mimi, Sunny and Zed. */
export const Friends = () => <span className="friends-3d" aria-hidden="true">{['mimi', 'zed', 'sunny'].map((x) => <img key={x} className={`f-${x}`} src={`/crew/${x}.webp`} alt="" draggable="false" />)}</span>;
