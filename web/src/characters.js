// ELU's own 3D cartoon characters. An avatar is saved as 'c:<id>'.
export const CHARACTERS = [
  { id: 'miko', name: 'Miko', what: 'cat' }, { id: 'popo', name: 'Popo', what: 'panda' }, { id: 'luna', name: 'Luna', what: 'bunny' }, { id: 'rusty', name: 'Rusty', what: 'fox' },
  { id: 'bolt', name: 'Bolt', what: 'robot' }, { id: 'zib', name: 'Zib', what: 'alien' }, { id: 'dev', name: 'Dev', what: 'music lover' }, { id: 'tara', name: 'Tara', what: 'dancer' },
  { id: 'froggo', name: 'Froggo', what: 'frog king' }, { id: 'draco', name: 'Draco', what: 'dragon' }, { id: 'nova', name: 'Nova', what: 'astronaut' },
];
export const character = (avatar) => CHARACTERS.find((c) => avatar === `c:${c.id}`);
/** Seconds in one loop of the dance. */
export const LOOP = 2.4;

export const fragFor = (id) => `#define KIND ${CHARACTERS.findIndex((c) => c.id === id)}\n${FRAG}`;
const FRAG = `
#if KIND == 0
  #define SKIN vec3(1., .66, .3)
  #define BODY vec3(.2, .62, .85)
  #define EXTRA vec3(1., .66, .3)
#elif KIND == 1
  #define SKIN vec3(.96, .97, .98)
  #define BODY vec3(.13, .15, .2)
  #define EXTRA vec3(.13, .15, .2)
#elif KIND == 2
  #define SKIN vec3(1., .86, .92)
  #define BODY vec3(.62, .5, .95)
  #define EXTRA vec3(1., .86, .92)
#elif KIND == 3
  #define SKIN vec3(.95, .42, .16)
  #define BODY vec3(.15, .5, .42)
  #define EXTRA vec3(.95, .42, .16)
#elif KIND == 4
  #define SKIN vec3(.72, .82, .9)
  #define BODY vec3(.3, .45, .62)
  #define EXTRA vec3(1., .72, .2)
#elif KIND == 5
  #define SKIN vec3(.5, .88, .35)
  #define BODY vec3(.36, .25, .68)
  #define EXTRA vec3(.98, .5, .75)
#elif KIND == 6
  #define SKIN vec3(.78, .52, .36)
  #define BODY vec3(.93, .3, .33)
  #define EXTRA vec3(.13, .1, .12)
#elif KIND == 7
  #define SKIN vec3(.86, .6, .44)
  #define BODY vec3(.98, .72, .2)
  #define EXTRA vec3(.26, .12, .14)
#elif KIND == 8
  #define SKIN vec3(.32, .75, .4)
  #define BODY vec3(.72, .2, .35)
  #define EXTRA vec3(.32, .75, .4)
#elif KIND == 9
  #define SKIN vec3(.55, .34, .9)
  #define BODY vec3(.55, .34, .9)
  #define EXTRA vec3(1., .8, .4)
#else
  #define SKIN vec3(.94, .96, .98)
  #define BODY vec3(.9, .93, .97)
  #define EXTRA vec3(1., .5, .25)
#endif
#define GOLD vec3(1., .76, .25)
uniform float blink, jump;
float P;
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec3 headOf(vec3 p){
  p.y -= .2 + .05 * sin(P * 2.); p.xy = rot(.09 * sin(P)) * p.xy;
  p.xz = rot(.2 * sin(P) + look.x) * p.xz; p.yz = rot(look.y) * p.yz; return p;
}
vec2 map(vec3 p){
  p.y -= jump * .35;
  vec3 q = headOf(p), m = vec3(abs(q.x), q.yz);
  // Head
  #if KIND == 4
    vec3 b = abs(q) - vec3(.72, .56, .5); vec2 d = vec2(length(max(b, 0.)) + min(max(b.x, max(b.y, b.z)), 0.) - .2, 1.);
  #elif KIND == 5
    vec2 d = vec2(smin(ell(q - vec3(0., .16, 0.), vec3(1.02, .82, .8)), ell(q - vec3(0., -.38, .05), vec3(.55, .42, .5)), .3), 1.);
  #elif KIND == 8
    vec2 d = vec2(ell(q, vec3(1.04, .74, .82)), 1.);
  #elif KIND == 10
    vec2 d = vec2(length(q) - .98, 1.);
  #else
    vec2 d = vec2(ell(q, vec3(.96, .85, .84)), 1.);
  #endif
  // What makes each one different
  #if KIND == 0
    d.x = smin(d.x, cap(m, vec3(.52, .55, 0.), vec3(.74, 1.12, .02), .3, .04), .08);
  #elif KIND == 3
    d.x = smin(d.x, cap(m, vec3(.5, .55, 0.), vec3(.8, 1.32, .02), .33, .03), .08);
    d.x = smin(d.x, cap(q, vec3(0., -.2, .6), vec3(0., -.2, 1.), .3, .1), .2);
  #elif KIND == 1
    d = U(d, vec2(ell(m - vec3(.7, .68, -.05), vec3(.3, .3, .2)), 3.));
  #elif KIND == 2
    float f = .16 * sin(P * 2. - 1.) * max(q.y - .7, 0.);
    d.x = smin(d.x, cap(m, vec3(.3, .7, 0.), vec3(.46 + f, 1.62, -.05 + f), .17, .19), .1);
  #elif KIND == 4
    d = U(d, vec2(cap(q, vec3(0., .7, 0.), vec3(0., 1.12, 0.), .05, .05), 5.));
    d = U(d, vec2(length(q - vec3(0., 1.24, 0.)) - .15, 6.));
    d = U(d, vec2(cap(m, vec3(.88, 0., 0.), vec3(1.04, 0., 0.), .24, .2), 3.));
  #elif KIND == 5
    d.x = smin(d.x, cap(m, vec3(.35, .8, 0.), vec3(.55 + .06 * sin(P * 2.), 1.3, 0.), .06, .05), .1);
    d = U(d, vec2(length(m - vec3(.56 + .06 * sin(P * 2.), 1.4, 0.)) - .15, 6.));
  #elif KIND == 6
    d = U(d, vec2(max(ell(q - vec3(0., .1, -.08), vec3(1.05, .98, .95)), .42 - q.y - (.84 - q.z) * .62), 3.));
    d = U(d, vec2(max(abs(length(q.xy - vec2(0., .02)) - 1.1) - .05, max(abs(q.z) - .09, -q.y)), 7.));
    d = U(d, vec2(ell(m - vec3(1.05, -.02, 0.), vec3(.18, .33, .3)) , 7.));
    d.x = min(d.x, 9.);
  #elif KIND == 7
    d = U(d, vec2(max(ell(q - vec3(0., .08, -.1), vec3(1.06, .97, .95)), .46 - q.y - (.84 - q.z) * .75), 3.));
    d = U(d, vec2(length(m - vec3(.72, .88, -.1)) - .36, 3.));
    d = U(d, vec2(length(vec2(length((m - vec3(.58, .7, -.08)).xz) - .2, (m - vec3(.58, .7, -.08)).y)) - .06, 6.));
  #elif KIND == 8
    d.x = smin(d.x, length(m - vec3(.5, .62, .2)) - .34, .1);
    vec3 c = q - vec3(0., .98, -.02); float a = atan(c.z, c.x);
    d = U(d, vec2(max(abs(length(c.xz) - .34) - .04, max(-c.y - .16, c.y - .16 - .14 * abs(sin(a * 2.5)))) * .7, 5.));
  #elif KIND == 9
    d = U(d, vec2(cap(m, vec3(.42, .62, 0.), vec3(.72, 1.25, -.22), .17, .03), 3.));
    d.x = smin(d.x, ell(q - vec3(0., -.28, .55), vec3(.5, .34, .5)), .2);
    d = U(d, vec2(cap(q, vec3(0., .8, 0.), vec3(0., 1.12, -.14), .15, .02), 3.));
    vec3 w = vec3(abs(p.x), p.yz) - vec3(.55, -.75, -.4); w.xz = rot(.5 + .35 * sin(P * 2.)) * w.xz;
    d = U(d, vec2(max(ell(w - vec3(.55, .25, 0.), vec3(.72, .5, .07)), -(length(w - vec3(.75, -.35, 0.)) - .42)), 6.));
  #elif KIND == 10
    d = U(d, vec2(cap(m, vec3(.96, 0., 0.), vec3(1.06, 0., 0.), .24, .2), 3.));
    d = U(d, vec2(cap(q, vec3(.6, .75, 0.), vec3(.66, 1.25, 0.), .04, .03), 5.));
    d = U(d, vec2(length(q - vec3(.66, 1.32, 0.)) - .1, 6.));
  #endif
  // Body and arms: one waves, one swings
  vec3 b2 = p - vec3(0., -1.22, 0.); b2.xy = rot(-.06 * sin(P)) * b2.xy;
  d = U(d, vec2(ell(b2, vec3(.64, .74, .5)), 2.));
  float s = sin(P * 2.);
  vec3 hand = vec3(-1.16 - .16 * s, -.42 + .06 * s, .3), hand2 = vec3(.94, -1.42 + .08 * sin(P), .32 + .12 * sin(P));
  d = U(d, vec2(cap(p, vec3(-.5, -.95, .05), hand, .17, .13), 2.));
  d = U(d, vec2(cap(p, vec3(.5, -.95, .05), hand2, .17, .13), 2.));
  d = U(d, vec2(min(length(p - hand), length(p - hand2)) - .2, 4.));
  return d;
}
vec3 normal(vec3 p){ vec2 e = vec2(.002, -.002); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
float disc(vec2 p, vec2 r){ return smoothstep(1., .9, length(p / r)); }
vec3 face(vec3 q){
  vec3 c = SKIN, ink = vec3(.07, .07, .12); vec2 m = vec2(abs(q.x), q.y);
  float front = step(0., q.z);
  vec2 eye = vec2(.36, .04), er = vec2(.13, .175); vec2 lip = vec2(0., -.2);
  #if KIND == 0
    c = mix(c, vec3(.82, .42, .14), step(.55, q.y) * step(abs(abs(q.x) - .0), .3) * smoothstep(.2, .4, sin(q.x * 26.)));
    c = mix(c, vec3(1., .7, .72), disc(m - vec2(.68, .92), vec2(.12, .2)) * front);
    c = mix(c, vec3(1., .94, .86), disc(q.xy - vec2(0., -.3), vec2(.4, .27)) * front);
  #elif KIND == 1
    vec2 k = rot(.5) * (m - vec2(.37, .02)); c = mix(c, vec3(.13, .15, .2), disc(k, vec2(.22, .3)) * front); er = vec2(.1, .125);
  #elif KIND == 2
    c = mix(c, vec3(1., .6, .74), disc(m - vec2(.4, 1.25), vec2(.1, .42)) * front);
  #elif KIND == 3
    c = mix(c, vec3(1., .95, .88), smoothstep(-.06, -.12, q.y - max(abs(q.x) - .15, 0.) * .5) * front);
    c = mix(c, vec3(.2, .1, .1), smoothstep(1., 1.08, q.y));
  #elif KIND == 4
    vec2 s = abs(q.xy) - vec2(.62, .42); float on = smoothstep(.1, .08, length(max(s, 0.))) * front;
    c = mix(c, vec3(.05, .1, .2), on);
    vec2 e = m - vec2(.3, .08); e.y /= max(blink, .1);
    float glow = smoothstep(.02, 0., length(max(abs(e) - vec2(.07, .12), 0.)) - .04) + smoothstep(.03, .015, abs(length(q.xy - vec2(0., -.1)) - .16)) * step(q.y, -.16);
    return mix(c, vec3(.35, 1., .9), clamp(glow, 0., 1.) * on);
  #elif KIND == 5
    eye = vec2(.42, .12); er = vec2(.25, .33); lip = vec2(0., -.42);
  #elif KIND == 8
    eye = vec2(.5, .66); er = vec2(.19, .22); lip = vec2(0., .05);
    c = mix(c, vec3(.78, .95, .62), smoothstep(-.18, -.26, q.y) * front);
    c = mix(c, vec3(1.), disc(m - eye, vec2(.27, .29)) * front);
  #elif KIND == 9
    c = mix(c, vec3(.99, .82, .5), disc(q.xy - vec2(0., -.38), vec2(.42, .24)) * front); lip = vec2(0., -.3);
    c = mix(c, ink, disc(m - vec2(.13, -.12), vec2(.045, .035)) * front);
  #elif KIND == 10
    float g = disc(q.xy - vec2(0., -.02), vec2(.8, .66)) * front;
    c = mix(c, vec3(.98, .72, .25), disc(q.xy - vec2(0., -.02), vec2(.87, .73)) * front);
    c = mix(c, vec3(.08, .13, .32), g); ink = vec3(.6, .97, 1.); er = vec2(.1, .15); eye = vec2(.27, .04);
  #endif
  if (q.z > 0.) {
    vec2 e = m - eye; e.y /= max(blink, .08);
    vec2 u = q.xy - eye * vec2(sign(q.x), 1.); u.y /= max(blink, .08);
    c = mix(c, ink, disc(e, er));
    #if KIND != 10
      c = mix(c, vec3(1.), disc(u - er * vec2(.3, .38), er * .36)); c = mix(c, vec3(1.), .7 * disc(u + er * vec2(.35, .42), er * .18));
      c = mix(c, vec3(1., .45, .5), .5 * disc(m - vec2(.62, lip.y + .03), vec2(.13, .08)));
    #endif
    vec2 o = q.xy - lip; float open = .06 + .05 * (.5 + .5 * sin(P * 2.));
    c = mix(c, ink, disc(o - vec2(0., -.03), vec2(.17, open + .05)) * smoothstep(.02, .0, o.y - .01));
    #if KIND != 10
      c = mix(c, vec3(.95, .4, .45), disc(o - vec2(0., -.1), vec2(.09, .05)) * step(-open - .06, o.y));
    #endif
    #if KIND <= 3
      c = mix(c, KIND == 2 ? vec3(.95, .45, .6) : vec3(.12, .08, .1), disc(q.xy - vec2(0., KIND == 3 ? -.13 : -.09), KIND == 3 ? vec2(.12, .1) : vec2(.085, .06)));
    #endif
    #if KIND == 6 || KIND == 7
      c = mix(c, EXTRA, smoothstep(.028, .018, abs(length((m - vec2(.36, .12)) * vec2(1., 1.3)) - .19)) * step(.24, q.y));
    #endif
  }
  return c;
}
void main(){
  P = 6.2831853 * time / ${LOOP.toFixed(1)};
  vec2 uv = (gl_FragCoord.xy * 2. - res) / min(res.x, res.y);
  vec3 ro = vec3(0., .1, 7.2), rd = normalize(vec3(uv, -3.75));
  float t = 4.5, m = 0.;
  for (int i = 0; i < 72; i++) { vec2 d = map(ro + rd * t); if (d.x < .0015 * t) { m = d.y; break; } t += d.x * .85; if (t > 11.) break; }
  if (m < .5) { gl_FragColor = vec4(0.); return; }
  vec3 p = ro + rd * t, n = normal(p), l = normalize(vec3(-.5, .8, .75)), c = SKIN;
  vec3 pj = p - vec3(0., jump * .35, 0.);
  if (m < 1.5) c = face(headOf(pj));
  else if (m < 2.5) {
    c = BODY;
    #if KIND == 1
      c = mix(c, vec3(.96, .97, .98), disc(pj.xy - vec2(0., -1.3), vec2(.4, .5)) * step(0., pj.z));
    #elif KIND == 9
      c = mix(c, vec3(.99, .82, .5), disc(pj.xy - vec2(0., -1.3), vec2(.38, .52)) * step(0., pj.z));
    #elif KIND == 4 || KIND == 10
      c = mix(c, vec3(.1, .2, .35), disc(pj.xy - vec2(0., -1.2), vec2(.26, .2)) * step(0., pj.z));
      c = mix(c, vec3(.3, 1., .8), disc(vec2(abs(pj.x) - .1, pj.y + 1.2), vec2(.06)) * step(0., pj.z));
    #elif KIND == 6 || KIND == 7 || KIND == 0
      c = mix(c, vec3(1.), .85 * smoothstep(.05, .04, abs(pj.y + 1.2)) * step(abs(pj.x), .62));
    #endif
  }
  else if (m < 3.5) c = EXTRA;
  else if (m < 4.5) c = KIND == 1 ? BODY : SKIN;
  else if (m < 5.5) c = KIND == 8 ? GOLD : vec3(.55, .62, .7);
  else if (m < 6.5) c = KIND == 9 ? vec3(.98, .5, .7) : KIND == 5 || KIND == 7 ? vec3(.98, .45, .7) : GOLD;
  else c = vec3(.2, .75, .9);
  float dif = max(dot(n, l), 0.), fres = pow(1. - max(dot(n, -rd), 0.), 3.);
  float occ = clamp(map(p + n * .22).x / .22, .35, 1.);
  vec3 col = c * (.46 + .66 * dif) * mix(.62, 1., occ) + c * vec3(.12, .16, .26) * max(-n.y, 0.);
  col = mix(col, sky(reflect(rd, n)), .03 + .34 * fres);
  col += vec3(1.) * pow(max(dot(reflect(-l, n), -rd), 0.), 48.) * (m < 1.5 && KIND == 10 ? .8 : .3);
  gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;
