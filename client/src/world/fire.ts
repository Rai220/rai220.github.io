import type { Engine, Lamp } from "./engine";
import { program, type Program } from "./gl";
import { AIR, FRAME, PIXELS } from "./glsl";
import { add, cos, max, min, random, rgb, sin, TAU, type V3 } from "./math";
import type { Shape } from "./shape";

const EMBERS = 34,
  SPARKS = 46;

/** Upright pictures that turn with the camera: smoke, the glow in the air, two layers of flame. */
const VS = `${FRAME}
uniform vec4 uFire;  // foot of the fire, how high it burns
uniform vec4 uWind;
uniform vec3 uPipe;  // mouth of the stovepipe
flat out vec4 vBoard; // half width, height, kind, seed
out vec2 vUV; out vec3 vPos;
const vec4 BOARDS[5] = vec4[](vec4(1.0, 5.2, 1., .77), vec4(1.9, 8.5, 1., .31), vec4(2.6, 5.2, 2., 0.), vec4(.62, 1.25, 0., .17), vec4(.46, .95, 0., .63));
void main() {
  vBoard = BOARDS[gl_InstanceID];
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 foot = gl_InstanceID == 0 ? uPipe : uFire.xyz, to = foot - uCam.xyz; to.y = 0.; to = normalize(to);
  vec3 side = vec3(-to.z, 0., to.x);
  vUV = vec2(q.x * 2. - 1., q.y);
  float up = q.y * vBoard.y;
  vPos = foot + side * vUV.x * vBoard.x + vec3(0., up, 0.);
  // The haze around the fire hangs in the air on all sides of it.
  if (vBoard.z > 1.5) vPos.y -= vBoard.y * .42;
  gl_Position = uVP * vec4(vPos, 1.);
  // It lies between us and everything around the fire, like the bloom of a lens.
  if (vBoard.z > 1.5) gl_Position.z = -.9 * gl_Position.w;
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tNoise;
uniform vec4 uFire, uWind;
flat in vec4 vBoard; in vec2 vUV; in vec3 vPos; out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  float t = uCam.w, seed = vBoard.w;
  vec3 c; float a;
  if (vBoard.z < .5) {
    // Flame. Rising air tears it: the higher, the more it wanders.
    vec2 p = vec2(vUV.x * vBoard.x, vUV.y * vBoard.y);
    vec4 slow = texture(tNoise, vec2(p.x * .42 + seed, p.y * .20 - t * .34)), fast = texture(tNoise, vec2(p.x * 1.05 - seed, p.y * .52 - t * .86)), lick = texture(tNoise, vec2(p.x * .9 + seed * 3., t * .23));
    float h = p.y / (vBoard.y * (.38 + .95 * lick.r) * uFire.w);
    p.x += ((slow.r - .5) * .95 + (fast.a - .5) * .42) * (.08 + .62 * p.y) - uWind.x * p.y * p.y * .10;
    float w = vBoard.x * .56 * sqrt(max(0., 1. - h)) * smoothstep(-.10, .22, h) * (.72 + .56 * fast.r);
    float body = 1. - abs(p.x) / max(w, .002);
    float heat = clamp(body, 0., 1.) * (1.12 - .72 * h) + (fast.r - .5) * .42 - .05;
    heat = clamp(heat, 0., 1.25) * step(0., 1. - h) * step(0., body);
    c = vec3(1.7, .30, .018) * smoothstep(.0, .30, heat) + vec3(1.5, 1.15, .07) * pow(smoothstep(.12, .80, heat), 1.5) + vec3(.6, 1.1, .85) * pow(smoothstep(.5, 1.15, heat), 2.);
    c += vec3(.02, .05, .22) * smoothstep(.16, .0, h) * smoothstep(0., .4, body);
    a = smoothstep(.0, .30, heat);
    color = vec4(finish(c) * a, a * a * .8);
    return;
  }
  if (vBoard.z < 1.5) {
    // Smoke: a thread that sways, curls and comes apart. Warm where the fire lights it, moonlit above.
    float h = vUV.y;
    float sway = uWind.x * h * h * .5 + (texture(tNoise, vec2(h * .30 - t * .020, seed)).r - .5) * 1.5 * h + (texture(tNoise, vec2(h * 1.15 - t * .052, seed + .4)).a - .5) * .55 * smoothstep(.02, .4, h);
    float w = .07 + .34 * h, x = (vUV.x - sway) / w;
    vec2 q = vec2(x * .11 + seed, h * 1.05 - t * .064);
    q += (texture(tNoise, q * 1.7 + vec2(0., t * .013)).ra - .5) * .16;
    float n = texture(tNoise, q).r * .62 + texture(tNoise, q * vec2(2.3, 2.6) - vec2(0., t * .05)).a * .38;
    a = exp(-x * x * 2.2) * smoothstep(.40, .68, n) * smoothstep(0., .07, h) * smoothstep(1., .25, h) * .52 * uFire.w;
    c = uSunCol.rgb * .3 + uUp.rgb * .6 + uLampAC.rgb * .04 * exp(-h * 7.) * step(1.5, vBoard.x);
    c = haze(c, vPos);
  } else {
    float r = length(vec2(vUV.x, vUV.y * 2. - 1.));
    a = pow(max(0., 1. - r), 2.6);
    color = vec4(uLampAC.rgb * (.085 * a * a + .028 * a), 0.);
    return;
  }
  color = vec4(finish(c) * a, a);
}`;

const EMBER_VS = `${FRAME}${PIXELS}
uniform vec4 uFire, uWind;
uniform float uStir; // seconds since somebody poked the fire
out vec3 vTint; out float vSize;
float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float id = float(gl_VertexID), a = h1(id), b = h1(id + 31.), c = h1(id + 67.), life, age;
  bool spark = gl_VertexID >= ${EMBERS};
  if (spark) { life = .7 + 1.6 * a * a; age = uStir / life - .12 * b; }
  else { life = 2.2 + 2.6 * a; age = uCam.w / life + b; c = h1(id + floor(age) * 7.); age = fract(age); }
  float t = age * life, turn = 6.2832 * c, wide = spark ? .55 + .9 * b : .10 + .16 * b;
  vec3 p = uFire.xyz + vec3(cos(turn) * .16, .16, sin(turn) * .16);
  // Hot air carries it up, slower and slower, in curls.
  p.y += (spark ? 2.4 - .7 * t : 1.35 + .5 * a - .12 * t) * t;
  p.xz += vec2(cos(turn), sin(turn)) * wide * (1. - exp(-t * 1.8));
  p.xz += .11 * t * vec2(sin(t * 3.1 + turn * 2.) + sin(t * 5.3 + id), cos(t * 2.7 + turn) + cos(t * 6.1 + id));
  p.xz += uWind.xz * t * .22;
  float left = 1. - age, on = step(0., age) * step(age, 1.) * smoothstep(0., .06, age);
  vec4 q = uVP * vec4(p, 1.);
  float want = pixels(.024 + .02 * b, q.w) * (.5 + .5 * left);
  vSize = max(want, 1.5);
  float glow = left * (.7 + .3 * sin(t * 17. + id)) * want * want / (vSize * vSize) * on;
  vTint = mix(vec3(1.6, .32, .05), vec3(3.2, 1.7, .6), left * left) * glow * uFire.w;
  gl_PointSize = vSize * 2.6;
  gl_Position = on < .5 || p.y < uRes.w ? vec4(2., 2., 2., 1.) : q;
}`;
const EMBER_FS = `${FRAME}
in vec3 vTint; in float vSize; out vec4 color;
void main() { vec2 q = (gl_PointCoord - .5) * 2.6; color = vec4(vTint * exp(-dot(q, q) * 2.6), 0.); }`;

/** A stone with flat faces and blunt corners, no two alike. */
export function stone(s: Shape, at: V3, [a, b, c]: V3, rnd: () => number) {
  const t = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, t), turn = rnd() * TAU,
    points = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map((p) => {
      const k = (0.86 + 0.3 * rnd()) / n, x = p[0] * k * a, z = p[2] * k * c;
      return [at[0] + x * cos(turn) + z * sin(turn), at[1] + p[1] * k * b, at[2] - x * sin(turn) + z * cos(turn)] as V3;
    });
  // Every face owns its corners, so light breaks at the edges as it does on stone.
  for (const f of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    s.mesh(f.map((i) => points[i]), [0, 1, 2]);
}

/** A campfire: stones, wood, flames, embers, a thread of smoke and the light it all throws. */
export class Fire {
  private boards: Program;
  private embers: Program;
  private empty: WebGLVertexArrayObject;
  private at: V3;
  private stirred = -99;
  readonly lamp: Lamp;
  /** Sand lit by the fire throws a little of its warmth back at whatever turns its side to us. */
  readonly bounce: Lamp;
  /** How high it burns. */
  power = 1;
  wind: V3 = [0.35, 0, 0.1];

  constructor(
    private engine: Engine,
    [x, z]: [number, number],
    shapes: Shape[],
    origin: V3,
    /** A stovepipe that smokes along. */
    private pipe: V3,
  ) {
    const { gl, land } = engine, y = land.height(x, z);
    this.at = [x, y + 0.03, z];
    this.lamp = { at: [x, y + 0.7, z], radius: 1.55, color: [0, 0, 0] };
    this.bounce = { at: [x + 1.5, y + 0.3, z - 3.4], radius: 1.7, color: [0, 0, 0] };
    this.boards = program(gl, VS, FS, "fire");
    this.embers = program(gl, EMBER_VS, EMBER_FS, "embers");
    this.empty = gl.createVertexArray()!;
    const put = (dx: number, dy: number, dz: number): V3 => [x + dx - origin[0], land.height(x + dx, z + dz) + dy - origin[1], z + dz - origin[2]];
    for (const things of shapes) {
      const rnd = random(31);
      // River stones, half sunk in the sand.
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU + rnd() * 0.25, r = 0.5 + rnd() * 0.05, s = 0.1 + rnd() * 0.05, tone = 0.16 + rnd() * 0.12;
        stone(things.use({ color: [tone, tone * 0.94, tone * 0.88], gloss: 0.12 }), put(cos(a) * r, s * 0.3, sin(a) * r), [s * (1.1 + rnd() * 0.4), s * 0.8, s * (0.9 + rnd() * 0.2)], rnd);
      }
      // Wood leans together over a bed of coals; its inner ends burn.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4 + rnd() * 0.3, far = 0.4 + rnd() * 0.06, top = 0.3 + rnd() * 0.1, r = 0.034 + rnd() * 0.014,
          foot = put(cos(a) * far, 0.02, sin(a) * far), head = put(-cos(a) * 0.05, top, -sin(a) * 0.05), mid = put(cos(a) * far * 0.42, top * 0.6, sin(a) * far * 0.42);
        things.use({ color: rgb(i % 2 ? "#5a3d28" : "#4a3222"), gloss: 0.1 }).tube([foot, mid], () => r, 7);
        things.use({ color: rgb("#1b1411"), gloss: 0.08 }).tube([mid, add(mid, [(head[0] - mid[0]) * 0.5, (head[1] - mid[1]) * 0.5, (head[2] - mid[2]) * 0.5])], () => r * 0.96, 7);
        things.use({ color: rgb("#ff6a1e"), glow: 0.5 }).tube([add(mid, [(head[0] - mid[0]) * 0.5, (head[1] - mid[1]) * 0.5, (head[2] - mid[2]) * 0.5]), head], (t) => r * (0.9 - 0.35 * t), 6);
      }
      for (let i = 0; i < 15; i++) {
        const a = rnd() * TAU, r = 0.27 * rnd() ** 0.6, s = 0.034 + rnd() * 0.022;
        stone(things.use({ color: i % 3 ? rgb("#ff5a16") : rgb("#251a15"), glow: i % 3 ? 0.25 + rnd() * 0.5 : 0, gloss: 0.1 }), put(cos(a) * r, s * 0.5, sin(a) * r), [s * 1.3, s, s], rnd);
      }
    }
  }

  /** Somebody pokes the coals. */
  stir(time: number) {
    this.stirred = time;
  }
  update(time: number) {
    const t = time * 7.3, since = time - this.stirred,
      // Fire breathes slowly and trembles fast; its light wanders with the flames.
      flicker = 1 + 0.07 * sin(t) + 0.05 * sin(t * 1.93 + 1) + 0.04 * sin(t * 3.7 + 2) + 0.05 * sin(time * 1.1) + 0.5 * max(0, 1 - since / 1.4) * min(1, since * 9),
      k = this.power * flicker, l = this.lamp;
    l.color = [2.1 * k, 0.98 * k, 0.25 * k];
    this.bounce.color = [0.3 * k, 0.145 * k, 0.05 * k];
    l.at = [this.at[0] + 0.07 * sin(t * 0.7), this.at[1] + 0.62 + 0.07 * sin(t * 1.1 + 1), this.at[2] + 0.07 * cos(t * 0.83)];
  }
  draw = () => {
    const { gl, frame } = this.engine, p = this.boards.use();
    gl.uniform4f(p.u("uFire"), ...this.at, this.power);
    gl.uniform4f(p.u("uWind"), ...this.wind, 0);
    gl.bindVertexArray(this.empty);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform3f(p.u("uPipe"), ...this.pipe);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 5);
    const e = this.embers.use();
    gl.uniform4f(e.u("uFire"), ...this.at, this.power);
    gl.uniform4f(e.u("uWind"), ...this.wind, 0);
    gl.uniform1f(e.u("uStir"), frame[19] - this.stirred);
    gl.drawArrays(gl.POINTS, 0, frame[19] - this.stirred < 3 ? EMBERS + SPARKS : EMBERS);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.boards.ready() && this.embers.ready();
}
