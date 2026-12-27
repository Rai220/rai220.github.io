import type { Engine } from "./engine";
import { buffer, program, type Program } from "./gl";
import { AIR, FRAME, LAND_UV } from "./glsl";
import { abs, add, cos, cross, max, min, mix, mix3, norm, PI, rgb, sin, sub, type V3 } from "./math";
import { forward, heading } from "./rig";
import { INK } from "./robot";
import type { Shape } from "./shape";
import type { Strands } from "./strands";

/**
 * Four tents, one for each way of working together, from a bivouac for one night to a home
 * for half a year. Cloth hangs between poles, ropes and pegs. A lamp burns inside each: its
 * light is worked out on the cloth, so whoever walks past the lamp throws a shadow on the wall.
 */
interface Plan {
  at: [x: number, z: number];
  /** Where the door looks: 0 is down the valley, positive turns left. */
  yaw: number;
  cloth: V3;
  /** Half width at the ground, height, sideways shift. */
  door: V3;
  /** The lamp in the tent's own coordinates. */
  lamp: V3;
  /** How far its light has to reach. */
  size: number;
}
const TRIM = rgb("#ff5a26"),
  HEMP = rgb("#cbbf9f"),
  WHITE = rgb("#f3e2c2");
export const PLANS: Plan[] = [
  { at: [43.0, -1555.7], yaw: 0.42, cloth: rgb("#ff7a38"), door: [0.36, 0.66, 0.1], lamp: [0.02, 0.4, -0.05], size: 0.6 },
  { at: [40.4, -1553.0], yaw: 0.3, cloth: rgb("#f7ae48"), door: [0.38, 1.12, 0], lamp: [0, 0.84, 0.15], size: 1 },
  { at: [37.1, -1548.4], yaw: -0.08, cloth: rgb("#ffd66b"), door: [0, 1, 0], lamp: [0.1, 0.98, 0.1], size: 1.45 },
  { at: [33.7, -1553.2], yaw: -0.36, cloth: WHITE, door: [0.8, 2.05, 0], lamp: [0, 1.8, 0.35], size: 2.3 },
];
/** A laptop on a table beside the big tent, the way its screen looks (at the canvas), and the light it gives. */
export const LAPTOP: V3 = [33.4, 0.74, -1556.7],
  SCREEN = heading(1, 0.05),
  COOL = rgb("#a9d6ff");
const N = PLANS.length,
  PEOPLE = 2;

const VS = `${FRAME}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aCloth; // colour, how much light passes
layout(location = 3) in vec4 aInfo;  // tent, looseness, metres to a seam, 1 where a door is cut
uniform vec4 uPlace[${N}]; // x, z, cosine and sine of the yaw
uniform vec4 uFloor;       // ground under each tent
out vec3 vPos, vNormal, vLocal; out vec4 vCloth; out vec2 vEdge; flat out int vTent;
void main() {
  vTent = int(aInfo.x + .5);
  vec4 o = uPlace[vTent];
  // The night breathes: loose cloth fills and falls, edges held by rope stay put.
  float t = uCam.w, k = aInfo.y;
  vPos = aPos + aNormal * k * (sin(t * 1.3 + aPos.x * 1.9 + aPos.y * 2.3) + .6 * sin(t * 2.9 + aPos.z * 3.1 - aPos.y * 4.) - .5);
  vec2 d = vPos.xz - o.xy;
  vLocal = vec3(o.z * d.x - o.w * d.y, vPos.y - uFloor[vTent], o.w * d.x + o.z * d.y);
  vNormal = aNormal; vCloth = aCloth; vEdge = aInfo.zw;
  gl_Position = uVP * vec4(vPos, 1.);
}`;

const FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tShade, tNoise;
uniform vec4 uPlace[${N}];
uniform vec4 uLight[${N}]; // lamp in the tent's coordinates, brightness
uniform vec4 uDoor[${N}];  // half width, height, shift, size of the tent
uniform vec4 uWho[${N * PEOPLE}]; // direction from the lamp, distance, height, presence
uniform vec3 uScreen;             // the laptop on the table outside
in vec3 vPos, vNormal, vLocal; in vec4 vCloth; in vec2 vEdge; flat in int vTent;
out vec4 color;
float slab(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float bar(vec2 p, vec2 a, vec2 b, float r) { vec2 u = p - a, v = b - a; return length(u - v * clamp(dot(u, v) / dot(v, v), 0., 1.)) - r; }
/** Somebody like the wanderer, as a shadow puppet: boxy head with an aerial, shoulders, a hand that explains. */
float puppet(vec2 p, float k) {
  float t = uCam.w, hand = .5 + .5 * sin(t * 1.7 + k * 2.3) * sin(t * .9 + k), nod = .015 * sin(t * 2.3 + k);
  p.x -= .02 * sin(t * 1.1 + k * 3.);
  vec2 elbow = vec2(.35, .93 + .05 * hand);
  float d = slab(p - vec2(.02, 1.45 + nod), vec2(.18, .15), .075);
  d = min(d, bar(p, vec2(.12, 1.58), vec2(.15, 1.8), .013));
  d = min(d, slab(p - vec2(0., 1.27), vec2(.07, .08), .02));
  d = min(d, slab(p - vec2(0., .98), vec2(.20 - .07 * smoothstep(1.1, .8, p.y), .26), .1));
  d = min(d, min(bar(p, vec2(.17, 1.16), elbow, .048), bar(p, elbow, vec2(.52, 1.02 + .26 * hand), .042)));
  d = min(d, bar(p, vec2(-.18, 1.15), vec2(-.25, .74), .046));
  return min(d, slab(p - vec2(0., .4), vec2(.13, .5), .05));
}
void main() {
  if (vPos.y < uRes.w) discard;
  vec4 door = uDoor[vTent], lamp = uLight[vTent], o = uPlace[vTent];
  float gap = abs(vLocal.x - door.z) - door.x * (1. - vLocal.y / door.y);
  if (vEdge.y > .5 && gap < 0.) discard;
  vec3 n = normalize(vNormal), v = normalize(uCam.xyz - vPos);
  bool inside = dot(n, v) < 0.;
  if (inside) n = -n;
  vec4 folds = texture(tNoise, vec2(vLocal.x + vLocal.z, vLocal.y * .6) * .23), weave = texture(tNoise, vec2(vLocal.x - vLocal.z, vLocal.y * 1.3) * 1.7);
  vec3 cloth = vCloth.rgb * vCloth.rgb;

  // Light of the lamp: straight on the nearest cloth, then a glow that has bounced around inside.
  vec3 from = vLocal - lamp.xyz;
  float r2 = door.w * door.w, d2 = dot(from, from), facing = dot(vec3(o.z * n.x - o.w * n.z, n.y, o.w * n.x + o.z * n.z), -from) / sqrt(d2);
  float straight = (.25 + .75 * abs(facing)) * r2 / (d2 + .10 * r2), around = .20;
  float flat_ = length(from.xz), shade = 1.;
  vec2 way = from.xz / max(flat_, .01);
  for (int i = 0; i < ${PEOPLE}; i++) {
    vec4 w = uWho[vTent * ${PEOPLE} + i];
    vec2 f = vec2(sin(w.x), -cos(w.x));
    if (w.w < .01 || dot(way, f) < .2) continue;
    // Where the ray to this thread passes the figure.
    vec2 p = vec2((way.x * f.y - way.y * f.x) * w.y, lamp.y + from.y * w.y / max(flat_, w.y));
    float k = w.z / 1.6, blur = .012 + .05 * max(0., 1. - w.y / flat_), d = puppet(p / k, float(i) + float(vTent) * 2.) * k;
    shade = min(shade, 1. - w.w * .9 * smoothstep(blur, -blur, d));
  }
  // Hems and seams are double and dark, folds pass a little less.
  float double_ = max(smoothstep(.05, .03, vEdge.x), vEdge.y > .5 ? smoothstep(.07, .05, gap) : 0.);
  float thin = vCloth.a * mix(1., .4, double_) * (.8 + .4 * folds.r) * (.93 + .14 * weave.a);
  float power = lamp.w * (straight * shade + around * (.5 + .5 * shade));
  // From outside the cloth filters the light, and the longer the way through, the redder it comes out.
  // Through a door we look at the lit side itself.
  vec3 glow = inside && vCloth.a > .02
    ? cloth * vec3(1., .66, .33) * power * .62
    : pow(cloth, vec3(1.9 - .7 * clamp(power * .5, 0., 1.))) * vec3(1., .58, .22) * power * thin * 1.25;

  // Whoever works late outside lights the wall with his screen.
  vec3 s = uScreen - vPos; float far2 = dot(s, s);
  vec3 screen = inside ? vec3(0.) : vec3(${COOL.map((c) => (c * 1.7).toFixed(3)).join()}) * max(0., dot(n, s)) * max(0., -dot(s, vec3(${forward(SCREEN).map((c) => c.toFixed(3)).join()}))) / (far2 * (far2 + .08));

  float lit = smoothstep(.05, .9, texture(tShade, landUV(vPos.xz)).r), nl = dot(n, uSun.xyz);
  vec3 amb = mix(uDown.rgb, uUp.rgb, n.y * .5 + .5);
  vec3 c = moonlit(cloth, .74) * (uSunCol.rgb * lit * (max(0., nl) + .35 * max(0., -nl)) + amb) * (.75 + .5 * folds.r) + cloth * (lamps(vPos, n) + screen) + glow;
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

type Surface = (u: number, v: number) => V3;
interface Cut {
  cloth?: V3;
  /** Share of the light that passes. 0 is for things outside. */
  thin?: number;
  /** Metres the middle moves in the wind. */
  loose?: number | ((u: number, v: number) => number);
  door?: boolean;
  /** Size in metres, for seams along the edges. */
  w?: number;
  h?: number;
}

export class Tents {
  private cloth: Program;
  private vao: WebGLVertexArrayObject;
  private count = 0;
  private floor: number[];
  /** Brightness of each lamp, 0 to about 2. */
  readonly level = new Float32Array(N);
  /** Four numbers per figure: direction from the lamp, distance, height, presence. */
  readonly who = new Float32Array(N * PEOPLE * 4);
  /** Mouth of the stovepipe. */
  readonly pipe: V3;
  private screen: V3;
  private place: Float32Array;
  private doors: Float32Array;
  private lamps: Float32Array;

  constructor(
    private engine: Engine,
    /** Poles, pegs and stovepipe are added to these shapes, relative to `origin`. */
    frames: Shape[],
    origin: V3,
    ropes: Strands,
  ) {
    const { gl, land } = engine;
    this.cloth = program(gl, VS, FS, "tents");
    this.floor = PLANS.map(({ at }) => land.height(...at));
    this.screen = [LAPTOP[0], land.height(LAPTOP[0], LAPTOP[2]) + LAPTOP[1] + 0.13, LAPTOP[2]];
    this.place = Float32Array.from(PLANS.flatMap(({ at, yaw }) => [...at, cos(yaw), sin(yaw)]));
    this.doors = Float32Array.from(PLANS.flatMap(({ door, size }) => [...door, size]));
    this.lamps = Float32Array.from(PLANS.flatMap(({ lamp }) => [...lamp, 0]));

    const data: number[] = [], index: number[] = [];
    /** From the tent's own coordinates to the world; feet follow the ground, tops stay level. */
    const world = (t: number, [x, y, z]: V3): V3 => {
      const { at, yaw } = PLANS[t], X = at[0] + cos(yaw) * x + sin(yaw) * z, Z = at[1] - sin(yaw) * x + cos(yaw) * z;
      return [X, this.floor[t] + y + (land.height(X, Z) - this.floor[t]) * max(0, 1 - y / 1.2), Z];
    };
    const near = (t: number, p: V3) => sub(world(t, p), origin);
    this.pipe = world(3, [1, 3.3, 0.9]);
    const sheet = (t: number, nu: number, nv: number, f: Surface, { cloth = PLANS[t].cloth, thin = 0.62, loose = 0.01, door = false, w = 9, h = 9 }: Cut = {}) => {
      const base = data.length / 14, lamp = world(t, PLANS[t].lamp), row = nu + 1, points: V3[] = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) points.push(world(t, f(i / nu, j / nv)));
      let outwards = 0;
      points.forEach((p, o) => {
        const i = o % row, j = (o - i) / row, u = i / nu, v = j / nv,
          // Next to the tip of a dome or a cone the cloth has no width to measure; look one row lower.
          k = min(j, nv - 1) * row;
        const n = norm(cross(sub(points[k + min(nu, i + 1)], points[k + max(0, i - 1)]), sub(points[min(nv, j + 1) * row + i], points[max(0, j - 1) * row + i]))),
          away = sub(p, lamp), slack = typeof loose === "number" ? loose * sin(PI * u) * sin(PI * v) : loose(u, v);
        outwards += n[0] * away[0] + n[1] * away[1] + n[2] * away[2];
        data.push(...p, ...n, ...cloth.map((c) => Math.sqrt(c)), thin, t, slack, min(u * w, (1 - u) * w, v * h, (1 - v) * h), door ? 1 : 0);
      });
      // Every normal points out of the tent: that is how the shader tells filtered light from direct.
      if (outwards < 0) for (let o = base * 14; o < data.length; o += 14) for (let k = 3; k < 6; k++) data[o + k] *= -1;
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const a = base + j * row + i, b = a + row;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
    };
    /** A taut line that still hangs a little. */
    const tie = (t: number, a: V3, b: V3, sag = 0.03) => {
      const A = world(t, a), B = world(t, b), way = norm(sub(B, A));
      ropes.add([0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => add(mix3(A, B, k), [0, -4 * sag * k * (1 - k), 0])), () => 0.011, HEMP);
      // A peg at the far end leans away from the pull.
      const lean = norm([way[0], 0, way[2]]), foot = sub(B, origin);
      for (const frame of frames) frame.use({ color: INK.steel, gloss: 0.5 }).tube([add(add(foot, lean, 0.05), [0, -0.08, 0]), add(add(foot, lean, -0.03), [0, 0.09, 0])], () => 0.012, 4);
    };
    const pole = (t: number, points: V3[], r: number, color = INK.leather, sides = 6) => {
      for (const frame of frames) frame.use({ color, gloss: 0.3 }).tube(points.map((p) => near(t, p)), () => r, sides);
    };
    const bow = (u: number) => sin(PI * u);

    // 1. A bivouac for one night: two short sticks, one sheet, a flap.
    {
      const A: V3 = [0, 0.84, -0.8], B: V3 = [0, 0.44, 0.95];
      for (const s of [-1, 1])
        sheet(0, 14, 9, (u, v) => {
          const ridge = add(mix3(A, B, u), [0, -0.035 * bow(u), 0]),
            hem: V3 = [s * mix(0.68, 0.4, u) * (1 - 0.05 * sin(2 * PI * u) ** 2), 0.03 * sin(2 * PI * u) ** 2, mix(-0.87, 1.05, u)];
          return add(mix3(ridge, hem, s > 0 ? v : 1 - v), [-s * 0.06 * bow(u) * bow(v), -0.045 * bow(u) * bow(v), 0]);
        }, { w: 1.9, h: 1.05 });
      sheet(0, 10, 8, (u, v) => [(1 - 2 * u) * 0.68 * (1 - v), 0.84 * v, -0.8 - 0.07 * (1 - v) - 0.03 * bow(u) * bow(v)], { door: true, w: 1.3, h: 9 });
      sheet(0, 6, 4, (u, v) => [(2 * u - 1) * 0.4 * (1 - v), 0.44 * v, 0.95 + 0.1 * (1 - v)], { w: 0.8 });
      pole(0, [[0, -0.02, -0.86], [0, 0.9, -0.8]], 0.014);
      pole(0, [[0, -0.02, 1.0], [0, 0.48, 0.96]], 0.012);
      tie(0, [0, 0.86, -0.8], [0.15, 0, -1.75]);
      tie(0, [0, 0.45, 0.96], [0, 0, 1.75]);
      for (const s of [-1, 1]) for (const [x, z] of [[0.68, -0.87], [0.54, 0.1], [0.4, 1.05]]) tie(0, [s * x, 0.02, z], [s * (x + 0.12), 0, z]);
    }
    // 2. A ridge tent for a week or two: crossed poles, low walls, a door tied open.
    {
      const L = 1.18, half = (y: number) => (y < 0.3 ? mix(1.04, 0.98, y / 0.3) : 0.98 * (1 - (y - 0.3) / 1.12));
      for (const s of [-1, 1]) {
        const turn = (v: number) => (s > 0 ? v : 1 - v);
        sheet(1, 14, 10, (u, q) => {
          const v = turn(q), ridge: V3 = [0, 1.42 - 0.05 * bow(u), mix(-L, L, u)], eave: V3 = [s * 0.98, 0.3 - 0.035 * sin(2 * PI * u) ** 2, mix(-L, L, u)];
          return add(mix3(ridge, eave, v), [-s * 0.07 * bow(u) * bow(v), -0.07 * bow(u) * bow(v), 0]);
        }, { w: 2.36, h: 1.5 });
        sheet(1, 14, 3, (u, q) => {
          const v = turn(q);
          return [s * (mix(0.98, 1.04, v) + 0.02 * bow(v) * sin(3 * PI * u) ** 2), mix(0.3 - 0.035 * sin(2 * PI * u) ** 2, 0.015, v), mix(-L, L, u)];
        }, { w: 2.36 });
        // One gable at each end, the front one with the door.
        sheet(1, 12, 10, (u, v) => [(1 - 2 * u) * half(1.42 * v), 1.42 * v, s * (L + 0.05 * bow(u) * bow(v))], { door: s < 0, w: 2, h: 9 });
        for (const z of [-1, 0, 1]) tie(1, [s * 0.98, 0.3, z * L * 0.98], [s * 1.75, 0, z * 1.32]);
        pole(1, [[s * 0.95, -0.03, -L - 0.1], [-s * 0.12, 1.6, -L - 0.03]], 0.02);
        pole(1, [[s * 0.95, -0.03, L + 0.1], [-s * 0.12, 1.6, L + 0.03]], 0.02);
      }
      pole(1, [[0, 1.44, -L - 0.12], [0, 1.4, 0], [0, 1.44, L + 0.12]], 0.016);
      tie(1, [0, 1.46, -L - 0.06], [0.5, 0, -2.5], 0.05);
      tie(1, [0, 1.46, L + 0.06], [0, 0, 2.6], 0.05);
    }
    // 3. A dome for a month: three springy poles cross at the top, cloth dips between them.
    {
      const dome = (a: number, e: number, grow = 0): V3 => {
        const dip = 1 - 0.085 * (1 - abs(cos(3 * a + PI / 2)) ** 0.8), r = (1.68 * dip + grow) * max(0, cos(e)) ** 0.72;
        return [sin(a) * r, (1.62 * (0.5 + 0.5 * dip) + grow) * max(0, sin(e)) ** 0.92, -cos(a) * r];
      };
      for (let k = 0; k < 6; k++) {
        const from = (k * PI) / 3 - PI / 6;
        sheet(2, 8, 12, (u, v) => dome(from + ((1 - u) * PI) / 3, (v * PI) / 2), { w: 1.6, h: 9 });
        tie(2, dome(from, 0.72, 0.02), [sin(from) * 2.75, 0, -cos(from) * 2.75]);
      }
      // The door is a lighter panel with a zip around it.
      sheet(2, 10, 10, (u, v) => dome((0.5 - u) * 0.62 * (1 - 0.35 * v * v), 0.03 + v * 0.98, 0.014), { cloth: rgb("#f3e6c0"), thin: 0.66, w: 0.9, h: 1.5 });
      for (let k = 0; k < 3; k++) {
        const a = (k * PI) / 3 + PI / 6, arc: V3[] = [];
        for (let i = 0; i <= 16; i++) { const e = (i / 16) * PI; arc.push(e <= PI / 2 ? dome(a, e, 0.012) : dome(a + PI, PI - e, 0.012)); }
        pole(2, arc, 0.011, INK.dark, 5);
      }
      for (const frame of frames) frame.use({ color: INK.signal, gloss: 0.3 }).drum(0.16, 0.05, 0.02, { at: near(2, [0, 1.64, 0]) }, 14, 0.06);
    }
    // 4. A bell tent for half a year: a mast, walls to stand by, a stove, a flag.
    {
      const R = 2.42, EAVE = 0.9, TOP = 3.02, S = 12;
      const eave = (a: number) => sin((a * S) / 2 + PI / 2) ** 2; // 1 at the guy points
      for (let k = 0; k < S; k++) {
        const from = ((k - 0.5) / S) * 2 * PI, at = (u: number) => from + ((1 - u) / S) * 2 * PI, front = k < 2 || k > S - 2, tight = (a: number) => 1 - 0.022 * (1 - eave(a + PI / S));
        const ring = (a: number, r: number, y: number): V3 => [sin(a) * r, y, -cos(a) * r];
        sheet(3, 5, 12, (u, v) => {
          const a = at(u), r = mix(R * tight(a), 0.1, v), y = mix(EAVE - 0.05 * (1 - eave(a + PI / S)), TOP, v);
          return ring(a, r - 0.1 * bow(v) * (0.6 + 0.4 * bow(u)), y - 0.07 * bow(v));
        }, { door: front, w: 1.27, h: 9 });
        sheet(3, 5, 4, (u, v) => {
          const a = at(u), r = mix(R + 0.03, R * tight(a), v) + 0.035 * bow(u) * bow(v);
          return ring(a, r, mix(0.01, EAVE - 0.05 * (1 - eave(a + PI / S)), v));
        }, { door: front, w: 1.27, h: 9 });
        // A scalloped trim under the roof, except over the door.
        if (!front)
          sheet(3, 12, 2, (u, v) => {
            const a = at(u);
            return ring(a, R * tight(a) + 0.05 - 0.02 * v, EAVE - 0.03 - 0.05 * (1 - eave(a + PI / S)) - (1 - v) * (0.09 + 0.05 * abs(sin(3 * PI * u))));
          }, { cloth: TRIM, thin: 0.12, loose: (_, v) => 0.006 * (1 - v) });
        const guy = from;
        if (abs(Math.atan2(sin(guy), cos(guy))) > 0.4) tie(3, ring(guy, R, EAVE), ring(guy, R + 1.35, 0), 0.02);
      }
      // Two flaps rolled back from the door.
      for (const s of [-1, 1])
        sheet(3, 5, 12, (u, v) => {
          const y = v * 1.95, x = 0.8 * (1 - y / 2.05), q = s > 0 ? u : 1 - u, out = 0.09 + 0.3 * (1 - v) ** 1.4 * q,
            r = y < EAVE ? R + 0.02 : mix(R, 0.1, (y - EAVE) / (TOP - EAVE)) - 0.05;
          return [s * (x + out), y, -Math.sqrt(max(0.01, r * r - (x + out) ** 2)) - 0.03 - 0.07 * bow(q)];
        }, { cloth: WHITE, thin: 0.25, loose: 0.02 });
      // Rug, seen through the door.
      sheet(3, 24, 3, (u, v) => [sin(2 * PI * u) * 2.3 * v, 0.02, cos(2 * PI * u) * 2.3 * v], { cloth: rgb("#a8452c"), thin: 0.5, loose: 0 });
      sheet(3, 24, 1, (u, v) => [sin(2 * PI * u) * mix(1.5, 1.62, v), 0.026, cos(2 * PI * u) * mix(1.5, 1.62, v)], { cloth: WHITE, thin: 0.5, loose: 0 });
      pole(3, [[0, -0.02, 0], [0, 3.6, 0]], 0.028, INK.leather, 8);
      for (const s of [-1, 1]) pole(3, [[s * 0.82, -0.03, -R - 0.02], [s * 0.4, 1.05, -R * 0.97 + 0.06], [0, 2.1, -1.06]], 0.018);
      sheet(3, 10, 4, (u, v) => [0.03 + 0.66 * u, 3.56 - 0.3 * mix(v, 0.5, u * 0.75) - 0.03 * u * u, 0.03 * sin(u * 7) * u], { cloth: TRIM, thin: 0, loose: (u) => 0.05 * u });
      for (const frame of frames) {
        frame.use({ color: INK.dark, gloss: 0.5 }).tube([[1.0, 1.7, 0.9], [1.0, 3.15, 0.9]].map((p) => near(3, p as V3)), () => 0.062, 9);
        frame.lathe([[0.13, 0], [0.001, 0.12]], { at: near(3, [1.0, 3.2, 0.9]) }, 10).drum(0.09, 0.05, 0.01, { at: near(3, [1.0, 1.78, 0.9]) }, 10);
        frame.use({ color: INK.brass, gloss: 0.8 }).ball(0.045, { at: near(3, [0, 3.62, 0]) }, 5);
      }
    }
    // The lamps themselves, seen through open doors.
    PLANS.forEach(({ lamp }, t) => {
      frames[0].use({ color: rgb("#ffd9a0"), glow: 1 }).ball(t === 3 ? 0.075 : 0.05, { at: near(t, lamp) }, 6, [1, 1.3, 1]);
      frames[0].use({ color: INK.dark, gloss: 0.4 }).drum(0.06, 0.03, 0.01, { at: near(t, add(lamp, [0, -0.09, 0])) }, 8);
    });

    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(data));
    for (const [at, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 56, offset);
    }
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    this.count = index.length;
    gl.bindVertexArray(null);
  }

  /** The tents as plain solids, only to throw a shadow. */
  hull(shape: Shape, origin: V3) {
    const floor = (t: number) => sub([PLANS[t].at[0], this.floor[t], PLANS[t].at[1]], origin),
      solid = (t: number, points: V3[], faces: number[]) => shape.mesh(points, faces, { at: floor(t), turn: [0, PLANS[t].yaw, 0] });
    solid(0, [[0, 0.84, -0.8], [0, 0.44, 0.95], [-0.68, 0, -0.87], [0.68, 0, -0.87], [-0.4, 0, 1.05], [0.4, 0, 1.05]], [0, 1, 2, 1, 4, 2, 0, 3, 1, 1, 3, 5, 0, 2, 3, 1, 5, 4]);
    solid(1, [[0, 1.4, -1.18], [0, 1.4, 1.18], [-0.98, 0.3, -1.18], [0.98, 0.3, -1.18], [-0.98, 0.3, 1.18], [0.98, 0.3, 1.18], [-1.04, 0, -1.18], [1.04, 0, -1.18], [-1.04, 0, 1.18], [1.04, 0, 1.18]], [0, 1, 2, 1, 4, 2, 0, 3, 1, 1, 3, 5, 0, 2, 3, 1, 5, 4, 2, 4, 6, 4, 8, 6, 3, 7, 5, 5, 7, 9, 2, 6, 3, 3, 6, 7, 4, 5, 8, 5, 9, 8]);
    shape.lathe([[1.62, 0], [1.5, 0.75], [1.05, 1.3], [0.5, 1.55], [0.001, 1.62]], { at: floor(2) }, 14);
    shape.lathe([[2.45, 0], [2.42, 0.9], [0.1, 3]], { at: floor(3) }, 14);
  }

  draw = () => {
    const { gl } = this.engine, p = this.cloth.use();
    for (let t = 0; t < N; t++) this.lamps[t * 4 + 3] = this.level[t];
    gl.uniform4fv(p.u("uPlace"), this.place);
    gl.uniform4fv(p.u("uFloor"), this.floor);
    gl.uniform4fv(p.u("uLight"), this.lamps);
    gl.uniform4fv(p.u("uDoor"), this.doors);
    gl.uniform4fv(p.u("uWho"), this.who);
    gl.uniform3f(p.u("uScreen"), ...this.screen);
    gl.bindVertexArray(this.vao);
    gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.CULL_FACE);
  };
  ready = () => this.cloth.ready();
}
