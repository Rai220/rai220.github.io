import { cover, softness } from "./alpine";
import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND, LAND_UV, WEATHER } from "./glsl";
import { abs, clamp, cos, cross, dot, hypot, max, min, mix, norm, random, rgb, sin, smooth, sqrt, sub, TAU, type V3 } from "./math";
import { TRAIL } from "./places";
import type { Terrain } from "./terrain";

/** Where cairns stand: metres along the footpath and to its right. */
const CAIRNS = [[12, 1.65], [31, 1.65], [56, 1.65], [82, 1.65], [100, -1.75], [119, 1.65], [139, 1.65]];
/** A stack of stones with a meaning: metres along the path and to its right, height, radius at the foot, and whether a flag marks it. */
export interface Pile {
  s: number;
  q: number;
  tall: number;
  wide?: number;
  flag?: boolean;
}
/** Metres from the lens over which plants shrink to nothing. */
const REACH = [14, 34] as const;
/** Boot prints kept on the ground. */
const PRINTS = 72;

const LIGHT = `
uniform sampler2D tShade, tNoise, tScree;
uniform vec4 uWalker; // his feet; w: 1 while he is here
${WEATHER}
// Sun that reaches a point: mountains, clouds and the walker can be in the way.
float reach(vec3 p) {
  vec2 d = uWalker.xz - p.xz; float t = dot(d, uSun.xz) / max(1e-3, dot(uSun.xz, uSun.xz)), y = p.y + uSun.y * t - uWalker.y;
  float body = smoothstep(.32, .15, length(d - uSun.xz * t)) * step(0., t) * smoothstep(1.95, 1.6, y) * smoothstep(-.2, .1, y) * uWalker.w;
  return smoothstep(.05, .9, texture(tShade, landUV(p.xz)).r) * overcast(p) * (1. - body);
}`;
// Slides a point along the light until it meets the ground.
const FALL = `
out float vFar;
vec3 fall(vec3 p) {
  float t = 0., k = .62 / max(uSun.y, .09);
  for (int i = 0; i < 6; i++) { vec3 q = p - uSun.xyz * t; t = max(0., t + (q.y - land(q.xz)) * k); }
  vec3 q = p - uSun.xyz * t; vFar = t;
  return vec3(q.x, land(q.xz) + .012, q.z);
}`;
const SHADED = `vPos = fall(place()); gl_Position = uVP * vec4(vPos, 1.); gl_Position.z -= .0003 * gl_Position.w;`;

const STONE = `
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aAt;    // position, size
layout(location = 3) in vec4 aTurn;  // rotation
layout(location = 4) in vec4 aLook;  // shade, lichen, snow on top, flatness
out vec3 vPos;
vec3 turn(vec3 v) { return v + 2. * cross(aTurn.xyz, cross(aTurn.xyz, v) + aTurn.w * v); }
vec3 place() { vec3 p = turn(aPos); p.y *= aLook.w; return aAt.xyz + p * aAt.w; }
`;
const STONE_VS = `${FRAME}${STONE}
out vec3 vNormal; out vec4 vLook; out float vUp;
void main() {
  vPos = place(); vNormal = turn(aNormal); vNormal.y /= aLook.w;
  vLook = vec4(aLook.xyz, smoothstep(.14, .34, aAt.w)); vUp = (vPos.y - aAt.y) / (aAt.w * aLook.w);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const STONE_FS = `${FRAME}${AIR}${LAND_UV}${LIGHT}
in vec3 vPos, vNormal; in vec4 vLook; in float vUp; out vec4 color;
void main() {
  vec3 v = normalize(uCam.xyz - vPos), g = normalize(cross(dFdx(vPos), dFdy(vPos)));
  vec4 a = texture(tNoise, vPos.xz * .9 + vPos.y * vec2(.53, .37)), b = texture(tNoise, vPos.zy * 3.1 + vPos.x);
  // Big stones are cracked along their beds; small ones are too small to show it.
  vec4 k = texture(tScree, vec2(vPos.x * .5 + vPos.z * .43, vPos.y * 1.3) + vPos.zx * .11);
  // Snow rounds the top of whatever it lies on.
  vec3 m = normalize(vNormal);
  float cap = smoothstep(.35, .55, m.y + (a.r - .5) * .5) * smoothstep(-.1, .3, vUp) * vLook.z;
  // Mostly flat faces, softened at the edges, with a grain on them.
  vec3 n = normalize(mix(mix(m, g, .7) + vec3(b.r - .5, b.a - .5, a.r - .5) * .42 + (k.xzy * 2. - 1.) * vec3(1., 0., 1.) * .75 * vLook.w, m, cap));
  vec3 c = mix(vec3(.24, .21, .19), vec3(.50, .45, .40), vLook.x * .75 + (b.g - .35) * .35);
  c = mix(c, vec3(.36, .33, .12), smoothstep(.50, .68, a.g + (b.r - .5) * .3) * smoothstep(.1, .7, n.y) * vLook.y);
  c = mix(c, vec3(.50, .22, .06), smoothstep(.70, .80, a.a + b.g * .22) * vLook.y * .7);
  c *= 1. + (k.z - .5) * 1.7 * vLook.w;
  float base = smoothstep(-.35, .35, vUp);
  c = mix(c * mix(.72, 1., base), vec3(.78, .82, .88), cap);
  float lit = reach(vPos);
  // The bright ground around lights their shaded side.
  vec3 amb = mix(uDown.rgb, uUp.rgb, n.y * .5 + .5) * mix(.62, 1., base) + uSunCol.rgb * lit * vec3(.20, .175, .135) * (.8 - .5 * n.y);
  vec3 o = c * (uSunCol.rgb * max(0., dot(n, uSun.xyz)) * lit + amb + lamps(vPos, n));
  o += uSunCol.rgb * lit * pow(1. - max(0., dot(n, v)), 4.) * .07;
  color = vec4(finish(haze(o, vPos)), 1.);
}`;

const PLANT = `
layout(location = 0) in vec3 aPos;   // for a plant one unit high
layout(location = 1) in vec4 aTint;  // colour, how freely it moves: 0 a pole, 1 a pennant
layout(location = 2) in vec4 aAt;    // position, size
layout(location = 3) in vec4 aLook;  // slope x, slope z, hue, turn
uniform vec4 uWalker, uWind; uniform vec2 uReach;
out vec3 vPos;
vec3 place() {
  float a = aLook.w * 6.2831853, c = cos(a), s = sin(a), flex = aTint.w;
  vec2 stream = normalize(uWind.xz);
  if (flex > .9) {
    // The pennant streams with the wind and snaps.
    float u = aPos.x, ph = u * 7. - uCam.w * 9.5 + aAt.x;
    vec3 p = vec3(0., aPos.y - u * u * .3, 0.) + vec3(stream.x, 0., stream.y) * u * .94;
    return aAt.xyz + (p + vec3(-stream.y, .35, stream.x) * u * (.11 * sin(ph) + .05 * sin(ph * 1.9 + 1.))) * aAt.w;
  }
  vec3 p = vec3(aPos.x * c + aPos.z * s, aPos.y, aPos.z * c - aPos.x * s) * aAt.w;
  if (flex < .02) return aAt.xyz + p;
  p *= 1. - smoothstep(uReach.x, uReach.y, distance(aAt.xyz, uCam.xyz));
  float gust = sin(dot(aAt.xz, vec2(.31, .23)) - uCam.w * 1.7) * .5 + .5;
  vec2 lean = stream * aAt.w * (.10 + .24 * gust * gust + .05 * sin(uCam.w * 6.3 + dot(aAt.xz, vec2(7., 5.))));
  // Boots push the grass aside.
  vec2 off = aAt.xz - uWalker.xz; float l = length(off);
  lean += off / max(l, .05) * smoothstep(.5, .12, l) * uWalker.w * aAt.w * .8;
  p.xz += lean * flex; p.y -= dot(lean, lean) / max(aAt.w, .01) * flex * .6;
  return aAt.xyz + p;
}
`;
const PLANT_VS = `${FRAME}${PLANT}
out vec3 vTint, vGround; out vec2 vUp;
void main() {
  vPos = place(); vUp = vec2(aPos.y, aTint.w > .9 || aTint.w < .02 ? 1. : .35);
  vTint = aTint.rgb * aTint.rgb * mix(.62 + .76 * aLook.z, 1., step(.9, vUp.y));
  vGround = vec3(aLook.x * 2. - 1., 0., aLook.y * 2. - 1.); vGround.y = sqrt(max(.05, 1. - dot(vGround.xz, vGround.xz)));
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const PLANT_FS = `${FRAME}${AIR}${LAND_UV}${LIGHT}
in vec3 vPos, vTint, vGround; in vec2 vUp; out vec4 color;
void main() {
  vec3 v = normalize(vPos - uCam.xyz), g = normalize(cross(dFdx(vPos), dFdy(vPos)));
  if (dot(g, v) > 0.) g = -g;
  // Blades take the light of the ground they stand on, or the meadow would flicker.
  vec3 n = normalize(mix(vGround, g, vUp.y));
  float lit = reach(vPos), deep = vUp.y > .9 ? 1. : mix(.30, 1., smoothstep(0., .55, vUp.x));
  // Dry blades and thin cloth glow when the sun is behind them.
  float through = pow(max(0., dot(v, uSun.xyz)), 3.) * .9 + .22;
  vec3 c = vTint * (uSunCol.rgb * lit * (max(0., dot(n, uSun.xyz)) * .8 + through * smoothstep(.1, .9, vUp.x)) + mix(uDown.rgb, uUp.rgb, n.y * .3 + .6)) * deep;
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

// Darkening is written as half: the blend doubles it, so marks can also brighten the ground.
const DARK = `
uniform sampler2D tShade, tNoise;
${WEATHER}
vec3 shadow() { vec3 a = mix(uDown.rgb, uUp.rgb, .92); return pow(a / (a + uSunCol.rgb * max(.12, uSun.y)), vec3(1. / 2.2)); }
float open(vec3 p) { return smoothstep(.05, .9, texture(tShade, landUV(p.xz)).r) * overcast(p) * uSun.w; }
float clear(vec3 p) { vec3 v = p - uCam.xyz; float d = length(v); return (1. - hazeAmount(p, v / d, d)) * (1. - clouded(p.y, d)) * unveiled(); }
`;
const SHADE_FS = `${FRAME}${AIR}${LAND_UV}${DARK}
in vec3 vPos; in float vFar; out vec4 color;
void main() { color = vec4(mix(vec3(1.), shadow(), open(vPos) * exp(-vFar * .05) * clear(vPos)) * .5, 1.); }`;
const MARK_VS = `${FRAME}${LAND}
layout(location = 0) in vec4 aAt;   // x, z, direction x, direction z
layout(location = 1) in vec4 aSize; // length, half width, strength, kind: 0 foot of a stone, .25 of a plant, 1 boot
uniform vec2 uReach;
out vec3 vPos; out vec2 vUV, vSun; out vec4 vSize;
void main() {
  vec2 q = vec2(float(gl_VertexID >> 1) * .5, gl_VertexID & 1), d = aSize.w < .5 ? -normalize(uSun.xz) : aAt.zw, e = vec2(-d.y, d.x);
  // A stone's mark runs down the light, as long as the sun is low.
  float run = aSize.x, r = aSize.y * 1.4;
  if (aSize.w < .5) {
    float low = length(uSun.xz), rise = (land(aAt.xy + d * .6) - land(aAt.xy)) / .6;
    run *= min(2.6, low / max(uSun.y + rise * low, .1));
  }
  vUV = vec2(mix(-r, run + r, q.x), mix(-r, r, q.y)); vSize = vec4(run, aSize.yzw);
  vSun = vec2(dot(uSun.xz, d), dot(uSun.xz, e)) / max(uSun.y, .2);
  vec2 p = aAt.xy + d * vUV.x + e * vUV.y;
  vPos = vec3(p.x, land(p) + .012, p.y);
  // A plant that is too far away to be drawn leaves no mark either.
  if (aSize.w > .1 && aSize.w < .5) vSize.z *= 1. - smoothstep(uReach.x, uReach.y, distance(vPos, uCam.xyz));
  gl_Position = uVP * vec4(vPos, 1.); gl_Position.z -= .00025 * gl_Position.w;
}`;
const MARK_FS = `${FRAME}${AIR}${LAND_UV}${DARK}
in vec3 vPos; in vec2 vUV, vSun; in vec4 vSize; out vec4 color;
float sole(vec2 p, vec2 b) { vec2 q = abs(p) - b + .045; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .045; }
void main() {
  vec3 c = vec3(1.); float sun = open(vPos);
  if (vSize.w < .5) {
    float x = clamp(vUV.x, 0., vSize.x), away = length(vec2(vUV.x - x, vUV.y)) / vSize.y, u = x / max(vSize.x, .001);
    c = mix(c, shadow(), smoothstep(1.1, mix(.62, .15, u), away + u * .3) * sun * vSize.z);
    c *= 1. - .34 * smoothstep(1.35, .5, length(vUV) / vSize.y) * vSize.z;
  } else {
    // A pressed sole: the edge towards the sun shades its floor, the edge across catches light.
    vec2 p = vUV - vec2(vSize.x * .5, 0.), b = vec2(vSize.x * .5, vSize.y); float rough = (texture(tNoise, vPos.xz * 2.3).r - .5) * .026;
    float s = sole(p, b) + rough, towards = sole(p + vSun * .024, b) + rough, across = sole(p - vSun * .013, b) + rough;
    float inside = smoothstep(.005, -.006, s), tread = smoothstep(.3, .7, sin(p.x * 170.) * .5 + .5) * smoothstep(-.012, -.022, s);
    c = mix(c, vec3(.86, .89, .94), inside * (.55 + .45 * tread));
    c = mix(c, shadow(), inside * smoothstep(-.004, .006, towards) * sun * .85);
    c += vec3(.10, .09, .07) * smoothstep(.004, -.004, across) * smoothstep(-.004, .006, s) * sun;
    c = mix(vec3(1.), c, vSize.z);
  }
  color = vec4(mix(vec3(1.), c, clear(vPos)) * .5, 1.);
}`;

interface Mesh {
  at: number[];
  index: number[];
}
/** A ball of `level` subdivisions, broken along random planes. `slab` splits it along its bed first. */
function chisel(level: number, rnd: () => number, slab = false): Mesh & { low: number; top: number } {
  const g = (1 + sqrt(5)) / 2;
  let p: V3[] = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as V3[]).map(norm),
    f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  for (let l = 0; l < level; l++) {
    const seen = new Map<string, number>(),
      next: number[] = [],
      half = (a: number, b: number) => {
        const key = a < b ? a + "," + b : b + "," + a;
        let id = seen.get(key);
        if (id === undefined) {
          seen.set(key, (id = p.length));
          p.push(norm([p[a][0] + p[b][0], p[a][1] + p[b][1], p[a][2] + p[b][2]]));
        }
        return id;
      };
    for (let i = 0; i < f.length; i += 3) {
      const [a, b, c] = [f[i], f[i + 1], f[i + 2]],
        [x, y, z] = [half(a, b), half(b, c), half(c, a)];
      next.push(a, x, z, b, y, x, c, z, y, x, y, z);
    }
    f = next;
  }
  const planes: [V3, number][] = Array.from({ length: slab ? 6 : 9 }, () => {
    const d = norm([rnd() - 0.5, (rnd() - 0.5) * (slab ? 0.35 : 1), rnd() - 0.5]);
    return [d, 0.58 + 0.3 * rnd()];
  });
  if (slab) planes.push([[0, 1, 0], 0.5], [[0, -1, 0], 0.5]);
  p = p.map((v) => {
    for (const [d, o] of planes) {
      const over = dot(v, d) - o;
      if (over > 0) v = [v[0] - d[0] * over, v[1] - d[1] * over, v[2] - d[2] * over];
    }
    return v;
  });
  const n = p.map(() => [0, 0, 0] as V3);
  for (let i = 0; i < f.length; i += 3) {
    const c = cross(sub(p[f[i + 1]], p[f[i]]), sub(p[f[i + 2]], p[f[i]]));
    for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) n[f[i + k]][q] += c[q];
  }
  return { at: p.flatMap((v, i) => [...v, ...norm(n[i])]), index: f, low: min(...p.map((v) => v[1])), top: max(...p.map((v) => v[1])) };
}

/** Blades: root, lean and a tip that droops. Seven floats per point: place, colour, freedom to move. */
class Plant implements Mesh {
  at: number[] = [];
  index: number[] = [];
  point(p: V3, c: V3, flex: number) {
    this.at.push(...p, sqrt(c[0]), sqrt(c[1]), sqrt(c[2]), flex);
    return this.at.length / 7 - 1;
  }
  blade(x: number, z: number, turn: number, height: number, lean: number, width: number, low: V3, tip: V3) {
    const c = cos(turn),
      s = sin(turn),
      row = (t: number, w: number) => {
        const o = lean * t * t,
          y = height * t * (1 - 0.25 * lean * t),
          k = low.map((v, i) => mix(v, tip[i], t)) as V3;
        return [-1, 1].map((e) => this.point([x + c * o - s * e * w, y, z + s * o + c * e * w], k, t * t * 0.85 + 0.03));
      };
    const [a, b] = row(0, width),
      [d, e] = row(0.55, width * 0.8),
      f = this.point([x + c * lean, height * (1 - 0.25 * lean), z + s * lean], tip, 0.88);
    this.index.push(a, b, d, b, e, d, d, e, f);
  }
}
const STRAW = rgb("#e2bd6c"),
  STEM = rgb("#7d6a34");

function tuft(rnd: () => number) {
  const m = new Plant();
  // Long blades in the middle, a skirt of short ones that hides where they meet the ground.
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + rnd() * 0.7,
      inner = i < 6,
      r = inner ? 0.02 + 0.1 * rnd() : 0.1 + 0.12 * rnd();
    m.blade(cos(a) * r, sin(a) * r, a + (rnd() - 0.5) * 1.4, inner ? 0.62 + 0.38 * rnd() : 0.26 + 0.24 * rnd(), inner ? 0.12 + 0.42 * rnd() : 0.5 + 0.5 * rnd(), inner ? 0.017 : 0.021, STEM, STRAW);
  }
  return m;
}
/** Gentians and mountain avens: a star of five petals on a short stalk. */
function flower(rnd: () => number, petal: V3, heart: V3) {
  const m = new Plant(),
    green = rgb("#5f7034");
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rnd(),
      r = 0.12 + 0.25 * rnd(),
      h = 0.55 + 0.4 * rnd(),
      x = cos(a) * r,
      z = sin(a) * r;
    m.blade(x, z, a, h * 0.7, 0.34, 0.05, green, rgb("#8a9a48"));
    m.blade(x, z, a, h, 0.05, 0.012, green, green);
    const mid = m.point([x + cos(a) * 0.05, h, z + sin(a) * 0.05], heart, 0.8);
    for (let k = 0; k < 5; k++) {
      const at = (o: number, R: number, y: number) => m.point([x + cos(a) * 0.05 + cos((k + o) * TAU * 0.2) * R, h + y, z + sin(a) * 0.05 + sin((k + o) * TAU * 0.2) * R], petal, 0.8);
      m.index.push(mid, at(-0.34, 0.12, 0.04), at(0, 0.19, 0.055), mid, at(0, 0.19, 0.055), at(0.34, 0.12, 0.04));
    }
  }
  return m;
}
/** A crooked stick with an orange pennant tied to it. */
function flag() {
  const m = new Plant(),
    wood = rgb("#7a5636"),
    cloth = rgb("#ff4a1c"),
    path: V3[] = [[0, -0.1, 0], [0.012, 0.5, -0.008], [-0.008, 1.0, 0.01], [0.004, 1.42, 0]],
    sides = 5;
  path.forEach(([x, y, z], i) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU,
        r = 0.017 - 0.002 * i;
      m.point([x + cos(a) * r, y, z + sin(a) * r], wood, 0);
    }
    if (i) for (let k = 0; k < sides; k++) {
      const o = (i - 1) * sides,
        j = (k + 1) % sides;
      m.index.push(o + k, o + sides + k, o + j, o + j, o + sides + k, o + sides + j);
    }
  });
  const n = 8,
    first = m.at.length / 7;
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      w = 0.125 * (1 - u * 0.93);
    for (const s of [-1, 1]) m.point([u * 0.56, 1.25 + s * w, 0], cloth, 1);
  }
  for (let i = 0; i < n; i++) {
    const o = first + i * 2;
    m.index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  return m;
}

/** Copies of one mesh along the footpath, in order, so that only the stretch in view is drawn. */
class Crowd {
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private along: number[];
  readonly count: number;
  constructor(
    private gl: GL,
    mesh: Mesh,
    normals: boolean,
    items: { s: number; data: number[] }[],
  ) {
    items.sort((a, b) => a.s - b.s);
    this.along = items.map((i) => i.s);
    this.count = mesh.index.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(mesh.at));
    const step = normals ? 24 : 28;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, step, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, normals ? 3 : 4, gl.FLOAT, false, step, 12);
    this.size = normals ? 12 : 8;
    this.store = buffer(gl, new Float32Array(items.flatMap((i) => i.data)));
    for (let i = 0; i < this.size / 4; i++) {
      gl.enableVertexAttribArray(2 + i);
      gl.vertexAttribDivisor(2 + i, 1);
    }
    buffer(gl, new Uint16Array(mesh.index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
  }
  private size: number;
  private find(s: number) {
    let a = 0,
      b = this.along.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.along[m] < s) a = m + 1;
      else b = m;
    }
    return a;
  }
  draw(from: number, to: number) {
    const gl = this.gl,
      a = this.find(from),
      n = this.find(to) - a;
    if (n <= 0) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    for (let i = 0; i < this.size / 4; i++) gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, this.size * 4, (a * this.size + i * 4) * 4);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, n);
  }
}
/** Flat marks on the ground: x, z, direction, length, half width, strength, kind. */
class Marks {
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  constructor(
    private gl: GL,
    private data: Float32Array,
    changes: boolean,
  ) {
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.store = buffer(gl, data, gl.ARRAY_BUFFER, changes ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }
  update() {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.store);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, this.data);
  }
  draw(first: number, n: number) {
    if (n <= 0) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    for (const i of [0, 1]) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, first * 32 + i * 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 6, n);
  }
}

/** Everything that lies and grows beside the footpath: stones, dry grass, flowers, cairns, boot prints. */
export class Meadow {
  /** His feet, for the shadow he throws and the grass he pushes aside. The last number is 1 while he is here. */
  walker = new Float32Array(4);
  wind: [number, number, number] = [2.2, 0.3, 2.4];
  /** The stretch of path in view, metres. */
  view: [number, number] = [0, 60];
  /** Share of the grass that is drawn. */
  thick = 1;
  shown = true;
  private stone: Program;
  private stoneShade: Program;
  private green: Program;
  private greenShade: Program;
  private mark: Program;
  private crowds: Record<"pebbles" | "cobbles" | "boulders" | "slabs" | "grass" | "straw" | "avens" | "gentians" | "flags", Crowd> | null = null;
  private feet: Marks | null = null;
  private feetAt: number[] = [];
  private prints: Marks;
  private printData = new Float32Array(PRINTS * 8);
  private next = 0;
  private fresh = true;
  private work: Generator<void> | null;

  constructor(
    private gl: GL,
    land: Terrain,
    private piles: Pile[] = [],
  ) {
    this.stone = program(gl, STONE_VS, STONE_FS, "stone");
    this.stoneShade = program(gl, `${FRAME}${LAND}${STONE}${FALL}\nvoid main() { ${SHADED} }`, SHADE_FS, "stone shade");
    this.green = program(gl, PLANT_VS, PLANT_FS, "plant");
    this.greenShade = program(gl, `${FRAME}${LAND}${PLANT}${FALL}\nvoid main() { ${SHADED} }`, SHADE_FS, "plant shade");
    this.mark = program(gl, MARK_VS, MARK_FS, "mark");
    this.prints = new Marks(gl, this.printData, true);
    this.work = this.plant(land);
  }

  /** Planting takes a while, so it is done in portions. True when nothing is left to do. */
  tend(milliseconds: number) {
    const began = performance.now();
    while (this.work && performance.now() - began < milliseconds) if (this.work.next().done) this.work = null;
    return !this.work;
  }

  private *plant(land: Terrain): Generator<void> {
    const gl = this.gl;
    const rnd = random(31337),
      spread = (a: number, b: number) => a + (b - a) * rnd(),
      pebble = chisel(0, rnd),
      cobble = chisel(1, rnd),
      boulder = chisel(2, rnd),
      slab = chisel(1, rnd, true);
    type Item = { s: number; data: number[] };
    const lists: Record<"pebbles" | "cobbles" | "boulders" | "slabs" | "flags", Item[]> = { pebbles: [], cobbles: [], boulders: [], slabs: [], flags: [] },
      grass: Item[][] = [[], []],
      flowers: Item[][] = [[], []],
      marks: Item[] = [];
    // Work is handed over in small portions.
    const portion = 80;
    const runs: number[] = [0];
    for (let k = 1; k < TRAIL.length; k++) runs.push(runs[k - 1] + hypot(TRAIL[k][0] - TRAIL[k - 1][0], TRAIL[k][2] - TRAIL[k - 1][2]));
    /** A place on the ground: metres along the path and to the side of it. */
    const at = (s: number, q: number): V3 => {
      let k = 1;
      while (k < runs.length - 1 && runs[k] < s) k++;
      const a = TRAIL[k - 1],
        b = TRAIL[k],
        l = runs[k] - runs[k - 1],
        t = (s - runs[k - 1]) / l,
        ux = (b[0] - a[0]) / l,
        uz = (b[2] - a[2]) / l,
        x = mix(a[0], b[0], t) - uz * q,
        z = mix(a[2], b[2], t) + ux * q;
      return [x, land.height(x, z), z];
    };
    const spin = (): number[] => {
      const [u, a, b] = [rnd(), rnd() * TAU, rnd() * TAU];
      return [sqrt(1 - u) * sin(a), sqrt(1 - u) * cos(a), sqrt(u) * sin(b), sqrt(u) * cos(b)];
    };
    const upright = (yaw: number, tilt = 0): number[] => {
      const t = rnd() * TAU,
        k = sin(tilt / 2);
      const [x, z, w] = [cos(t) * k, sin(t) * k, cos(tilt / 2)],
        [c, s] = [cos(yaw / 2), sin(yaw / 2)];
      return [x * c + z * s, w * s, z * c - x * s, w * c];
    };
    /** Nothing else may lie where a stack is going to stand. */
    const taken = (s: number, q: number, size: number) => this.piles.some((p) => hypot(p.s - s, p.q - q) < (p.wide ?? 0.17) + size + 0.06);
    const rest = (list: Item[], s: number, q: number, size: number, flat: number, deep: number, contact = 1) => {
      if (taken(s, q, size)) return;
      const p = at(s, q),
        snow = smooth(2.2, 2.8, cover(p[0], p[2]));
      // Nothing lies on the steep, and the snow slope stays empty: words are read against it.
      if (land.normal(p[0], p[2], 0.8)[1] < 0.74 || (q < -1.3 && s < 84 && (snow > 0.3 || size > 0.2))) return;
      list.push({ s, data: [p[0], p[1] + size * flat * (0.72 - deep - snow * 0.3), p[2], size, ...spin(), rnd(), rnd() ** 2 * (1 - snow), snow * (size > 0.12 ? 1 : 0.4), flat] });
      const shows = 1.5 - deep - snow * 0.3;
      if (size > 0.045) marks.push({ s, data: [p[0], p[2], 0, 0, size * flat * shows * 0.85, size * (0.98 - snow * 0.12), contact * 0.9, 0] });
    };

    // Loose stone: small and plenty next to the path, larger and fewer away from it.
    for (let i = 0; i < 1500; i++) {
      if (i % portion === 0) yield;
      const s = spread(-8, 128),
        q = (rnd() < 0.45 ? -1 : 1) * (0.45 + 5.5 * rnd() ** 1.7);
      if (abs(q) < 0.5) continue;
      rest(lists.pebbles, s, q, spread(0.018, 0.052), spread(0.6, 0.9), 0.35);
    }
    for (let i = 0; i < 460; i++) {
      if (i % portion === 0) yield;
      const s = spread(-8, 135),
        q = (rnd() < 0.42 ? -1 : 1) * (0.95 + 9 * rnd() ** 1.6),
        p = at(s, q);
      if (cover(p[0], p[2]) > 2.6 && rnd() < 0.78) continue;
      rest(lists.cobbles, s, q, spread(0.06, 0.17) * (abs(q) < 1.3 ? 0.7 : 1), spread(0.55, 0.9), 0.32);
    }
    for (let i = 0; i < 64; i++) {
      const s = spread(-6, 135),
        q = (rnd() < 0.45 ? -1 : 1) * (2.6 + 11 * rnd() ** 1.3);
      rest(lists.boulders, s, q, spread(0.24, 0.62), spread(0.5, 0.8), 0.34);
    }

    // Dry grass keeps to the edges of the path and to the sunny side, in clumps.
    for (let i = 0; i < 15000; i++) {
      if (i % portion === 0) yield;
      const s = spread(-6, 118),
        q = (rnd() < 0.34 ? -1 : 1) * (0.72 + 10 * rnd() ** 1.9),
        [x, y, z] = at(s, q),
        c = cover(x, z),
        clump = sin(x * 1.9 + 2 * sin(z * 0.8)) * sin(z * 1.7 + 1.6 * sin(x * 1.1)) * 0.5 + 0.5;
      if (c > 2.25 || rnd() > clump * 1.1 - 0.1 || taken(s, q, 0.05)) continue;
      const n = land.normal(x, z, 0.8);
      if (n[1] < 0.6) continue;
      const size = spread(0.1, 0.25) * (0.7 + 0.8 * clump) * smooth(0.55, 1.25, abs(q)) * (abs(q) > 5 ? 1.25 : 1);
      grass[i & 1].push({ s, data: [x, y - 0.012, z, size, n[0] * 0.5 + 0.5, n[2] * 0.5 + 0.5, clamp(rnd() * 0.7 + clump * 0.3), rnd()] });
      if (size > 0.15 && i % 3 === 0) marks.push({ s, data: [x, z, 0, 0, size * 0.35, size * 0.5, 0.42, 0.25] });
    }
    for (let i = 0; i < 46; i++) {
      const s = spread(-4, 100),
        q = (rnd() < 0.3 ? -1 : 1) * spread(0.95, 4.6),
        kind = rnd() < 0.6 ? 0 : 1;
      for (let k = 0; k < 7; k++) {
        const t = s + (rnd() - 0.5) * 0.9,
          [x, y, z] = at(t, q + (rnd() - 0.5) * 0.8);
        if (cover(x, z) > 2.1) continue;
        const n = land.normal(x, z, 0.8);
        flowers[kind].push({ s: t, data: [x, y - 0.01, z, spread(0.085, 0.14), n[0] * 0.5 + 0.5, n[2] * 0.5 + 0.5, spread(0.4, 0.7), rnd()] });
      }
    }

    // Cairns: a ring of cobbles, then flat stones, each lying on the one below.
    for (const [s, q] of CAIRNS) {
      const [x, y, z] = at(s, q);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + rnd(),
          [cx, cz] = [x + cos(a) * 0.27, z + sin(a) * 0.27],
          size = spread(0.09, 0.14);
        lists.cobbles.push({ s, data: [cx, land.height(cx, cz) + size * 0.3, cz, size, ...spin(), rnd(), rnd() * 0.6, 0, 0.8] });
      }
      let h = y - 0.03;
      for (let k = 0; k < 7; k++) {
        const size = 0.29 * 0.84 ** k * spread(0.92, 1.08),
          flat = spread(0.42, 0.62);
        h -= slab.low * size * flat;
        lists.slabs.push({ s, data: [x + (rnd() - 0.5) * 0.05, h, z + (rnd() - 0.5) * 0.05, size, ...upright(rnd() * TAU, 0.05), rnd(), rnd() * 0.8, 0, flat] });
        h += slab.top * size * flat * 0.94;
      }
      lists.flags.push({ s, data: [x + 0.03, y, z - 0.02, spread(0.98, 1.1), 0.5, 0.5, 0.5, rnd()] });
      marks.push({ s, data: [x, z, 0, 0, 0.02, 0.5, 0.9, 0] });
    }

    // Stacks that show figures: flat stones laid until the height is right.
    for (const { s, q, tall, wide = 0.17, flag } of this.piles) {
      const [x, y, z] = at(s, q),
        /** The ground may fall steeply under it, so a broad stone is let into the slope first. What is measured starts on top of that. */
        root = wide * 1.32,
        deep = 0.22;
      lists.slabs.push({ s, data: [x, y - deep - (slab.low * deep) / (slab.top - slab.low), z, root, ...upright(rnd() * TAU, 0.02), rnd(), rnd() * 0.7, 0, deep / (root * (slab.top - slab.low))] });
      let h = -0.005;
      while (h < tall - 0.004) {
        const size = wide * (1 - (0.22 * h) / max(tall, 1)) * spread(0.93, 1.05),
          left = tall - h,
          full = spread(0.42, 0.6) * wide,
          // The last stone makes up the difference, whatever that takes.
          thick = left < full * 1.45 ? left : full,
          flat = thick / (size * (slab.top - slab.low));
        lists.slabs.push({ s, data: [x + (rnd() - 0.5) * 0.025, y + h - slab.low * size * flat, z + (rnd() - 0.5) * 0.025, size, ...upright(rnd() * TAU, 0.02), rnd(), rnd() * 0.7, 0, flat] });
        h += thick;
      }
      if (flag) lists.flags.push({ s, data: [x, y + tall - 0.2, z, 0.52, 0.5, 0.5, 0.5, rnd()] });
      marks.push({ s, data: [x, z, 0, 0, 0.02, wide * 1.75, 0.9, 0] });
    }

    yield;
    const plants = (mesh: Mesh, items: Item[]) => new Crowd(gl, mesh, false, items);
    this.crowds = {
      pebbles: new Crowd(gl, pebble, true, lists.pebbles),
      cobbles: new Crowd(gl, cobble, true, lists.cobbles),
      boulders: new Crowd(gl, boulder, true, lists.boulders),
      slabs: new Crowd(gl, slab, true, lists.slabs),
      grass: plants(tuft(rnd), grass[0]),
      straw: plants(tuft(rnd), grass[1]),
      avens: plants(flower(rnd, rgb("#fffdf2"), rgb("#f2b632")), flowers[0]),
      gentians: plants(flower(rnd, rgb("#4a57d8"), rgb("#e8ecff")), flowers[1]),
      flags: plants(flag(), lists.flags),
    };
    marks.sort((a, b) => a.s - b.s);
    this.feetAt = marks.map((m) => m.s);
    this.feet = new Marks(gl, new Float32Array(marks.flatMap((m) => m.data)), false);
  }

  /** Leaves the print of a boot. `back` and `ahead` are the ends of the sole measured from the ankle. */
  print(x: number, z: number, yaw: number) {
    const f = [-sin(yaw), -cos(yaw)],
      soft = softness(x, z);
    this.printData.set([x - f[0] * 0.075, z - f[1] * 0.075, f[0], f[1], 0.23, 0.054, 0.22 + 0.78 * soft, 1], this.next * 8);
    this.next = (this.next + 1) % PRINTS;
    this.fresh = true;
  }
  forget() {
    this.printData.fill(0);
    this.fresh = true;
  }

  private dress(p: Program) {
    const gl = this.gl;
    p.use();
    gl.uniform4fv(p.u("uWalker"), this.walker);
    gl.uniform4f(p.u("uWind"), ...this.wind, 1);
    gl.uniform2f(p.u("uReach"), ...REACH);
  }
  draw = () => {
    const gl = this.gl,
      [a, b] = this.view,
      c = this.crowds;
    if (!c || !this.shown) return;
    this.stone.use();
    gl.uniform4fv(this.stone.u("uWalker"), this.walker);
    c.pebbles.draw(a, min(b, a + 26));
    c.cobbles.draw(a, b);
    c.boulders.draw(a, b);
    c.slabs.draw(a, b + 60);
    this.dress(this.green);
    gl.disable(gl.CULL_FACE);
    c.grass.draw(a, min(b, a + 38));
    if (this.thick > 0.5) c.straw.draw(a, min(b, a + 38));
    c.avens.draw(a, min(b, a + 26));
    c.gentians.draw(a, min(b, a + 26));
    c.flags.draw(a, b + 60);
    gl.enable(gl.CULL_FACE);
  };
  /** What they do to the ground. Nothing is darkened twice: the stencil remembers. */
  drawMarks = () => {
    const gl = this.gl,
      [a, b] = this.view,
      c = this.crowds;
    if (!c || !this.feet || !this.shown) return;
    if (this.fresh) this.prints.update();
    this.fresh = false;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    this.mark.use();
    gl.uniform2f(this.mark.u("uReach"), ...REACH);
    this.prints.draw(0, PRINTS);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    this.stoneShade.use();
    c.boulders.draw(a, b);
    c.slabs.draw(a, b);
    this.dress(this.greenShade);
    c.flags.draw(a, b);
    if (this.thick > 0.5) c.grass.draw(a, min(b, a + 11));
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    this.mark.use();
    let first = 0;
    while (first < this.feetAt.length && this.feetAt[first] < a) first++;
    let last = first;
    while (last < this.feetAt.length && this.feetAt[last] < b) last++;
    this.feet.draw(first, last - first);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
