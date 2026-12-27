import { buffer, program, texture, type GL, type Program } from "./gl";
import { AIR, FRAME, SKY } from "./glsl";
import type { V3 } from "./math";
import { CORNER, ROW, TEXELS, type Stock } from "./mosaic-build";
import { MAP } from "./mosaic-format";
import MosaicWorker from "./mosaic.worker?worker";
import planUrl from "./mosaic.bin?url";
import { AIM, FLOODS, PANEL, RECESS } from "./wall";

/** Seconds one tile needs to turn over. */
const FLIP = 0.42,
  WAVES = 4,
  STONES = 3,
  /** Metres per second at which rings spread from a stone. */
  SPEED = 7.5;

/** Lamps at the foot of the wall, for glass and concrete alike. Coordinates are those of wall.ts. */
export const LAMPLIGHT = `
uniform vec4 uHome;                      // where u = v = w = 0 stands in the world
uniform vec4 uFlood[${FLOODS.length}];   // u, v, w, power
const vec3 FLAME = vec3(1., .81, .60);
vec3 world(vec3 p) { return vec3(uHome.x - p.x, uHome.y + p.y, uHome.z - p.z); }
vec3 outward(vec3 n) { return vec3(-n.x, n.y, -n.z); }
/** Light on a surface; \`key\` is where most of it comes from, \`gloss\` a highlight of the given width. */
float floods(vec3 p, vec3 n, vec3 v, float width, out vec3 key, out float gloss) {
  float sum = 0.; gloss = 0.; key = vec3(0., 0., 1e-4);
  for (int i = 0; i < ${FLOODS.length}; i++) {
    vec4 f = uFlood[i]; vec3 d = f.xyz - p; float q = dot(d, d); vec3 l = d / sqrt(q);
    // A beam towards the top, and stray light that makes a pool on the wall behind each lamp.
    float e = f.w * (.07 + .22 * exp(-.42 * d.x * d.x - .16 * p.y * p.y) + exp(20. * (dot(-l, normalize(vec3(0., ${AIM}. - f.y, -f.z))) - 1.))) / q;
    sum += e * max(0., dot(n, l)); key += l * e;
    gloss += e * pow(max(0., dot(n, normalize(l + v))), width);
  }
  key = normalize(key);
  return sum;
}`;

const VS = `${FRAME}${SKY}${LAMPLIGHT}
precision highp isampler2D;
uniform isampler2D tTiles; uniform sampler2D tNoise;
uniform vec2 uWave[${WAVES}];    // when it started, which picture it brings (-1 is the mosaic)
uniform vec4 uStone[${STONES}];  // where a stone hit the wall, when, how hard
uniform float uNow;              // seconds
layout(location = 0) in vec3 aBox;   // corner of a tile: -1..1 across, 0..1 through
layout(location = 1) in vec3 aFace;
layout(location = 2) in float aTile;
layout(location = 3) in float aWay;  // 0 in the heap, 1 seated
out vec3 vPos, vAt;
flat out vec3 vGlass, vShine, vMortar, vKey; flat out vec4 vForm;
out vec2 vStill; flat out float vPicture;  // place in the picture on the other side, its number
#ifdef GLINT
uniform float uSize; out vec3 vStar;
#endif

vec4 bytes(int v) { return vec4((ivec4(v) << ivec4(24, 16, 8, 0)) >> 24); }
vec4 shares(int v) { return vec4((ivec4(v) >> ivec4(0, 8, 16, 24)) & 255) / 255.; }
vec4 spin(vec3 axis, float a) { return vec4(axis * sin(a * .5), cos(a * .5)); }
vec4 after(vec4 b, vec4 a) { return vec4(b.w * a.xyz + a.w * b.xyz + cross(b.xyz, a.xyz), b.w * a.w - dot(b.xyz, a.xyz)); }
vec3 rotate(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 dice(float s) { return fract(sin(s * vec3(127.1, 311.7, 74.7)) * vec3(43758.5, 22578.1, 19642.3)); }

/** Out of the heap, along with the stream of its colour, round to face the seat, and in with a click. */
vec4 fly(float t, vec3 seat, vec3 n, vec3 rest, float luck, out vec3 p) {
  vec3 r = dice(luck + .13);
  float x = min(t / .87, 1.), s = mix(x, x * x * (3. - 2. * x), .75), k = 1. - s, side = rest.x - seat.x;
  // The stream leaves the heap as a jet, swings out towards the visitor and fans out over the wall.
  vec3 dock = seat + n * .5,
    a = vec3(rest.x * .93 + 1.6 * sin(rest.x), 5.4 + seat.y * .25, rest.z + 3.4) + (r - .5) * 1.3,
    b = vec3(seat.x + side * .5, seat.y + 1.2, 5.2) + (r.yzx - .5) * 1.5;
  p = k * k * k * rest + 3. * k * k * s * a + 3. * k * s * s * b + s * s * s * dock;
  p += sin(3.1416 * s) * .22 * sin(vec3(9., 7., 8.) * t + r * 40.);
  float y = max(0., (t - .87) / .13);
  p -= n * .5 * (y < .7 ? y * y / .49 : 1. - .1 * sin((y - .7) * 10.472));
  // At rest it lies on its back at some angle; on the way it tumbles whole turns that die out.
  vec4 lie = after(spin(normalize(vec3(r.x - .5, .02, r.y - .5)), r.z * 1.1), after(spin(vec3(0., 1., 0.), r.x * 6.28), spin(vec3(1., 0., 0.), -1.5708)));
  float h = acos(clamp(lie.w, -1., 1.)), g = h * (1. - smoothstep(.1, .85, t));
  lie = vec4(lie.xyz / max(1e-4, sin(h)) * sin(g), cos(g));
  return after(spin(normalize(r.zxy - .5), 6.2832 * floor(1. + 2.99 * r.y) * (1. - smoothstep(.02, .82, t))), lie);
}

/** A room full of small lamps far behind the visitor: what a flat piece of gold flashes with. */
float spark(vec3 r, float gold) {
  float a = textureLod(tNoise, r.xy * .9 + vec2(uCam.w * .004, -uCam.w * .003), 0.).r, b = textureLod(tNoise, r.yx * 2.7 + vec2(.3, uCam.w * .005), 0.).a;
  return smoothstep(mix(.23, .13, gold), mix(.36, .29, gold), a - .5 + (b - .5) * .8);
}

void main() {
  int i = int(aTile + .5); ivec2 cell = ivec2((i & ${ROW - 1}) * ${TEXELS}, i / ${ROW});
  ivec4 A = texelFetch(tTiles, cell, 0), B = texelFetch(tTiles, cell + ivec2(1, 0), 0), C = texelFetch(tTiles, cell + ivec2(2, 0), 0);
  vec3 seat = intBitsToFloat(A.xyz), rest = intBitsToFloat(C.xyz);
  float delay = intBitsToFloat(A.w), luck = intBitsToFloat(C.w);
  vec4 lower = bytes(B.x) * ${CORNER}, upper = bytes(B.y) * ${CORNER}, form = shares(B.z), dye = shares(B.w);
  int kind = int(dye.a * 255. + .5); float gold = float(kind & 1);
  vec3 lean = vec3(bytes(B.z).xy / 127., 0.); vec3 glass = dye.rgb * dye.rgb;

  // Which side is showing? Each wave turns every tile half round, so pictures can chase each other.
  float shown = -1., next = -1., turn = 0.;
  if (kind > 1) {
    shown = uWave[0].y;
    for (int k = 1; k < ${WAVES}; k++) {
      float t = (uNow - uWave[k].x - delay) / ${FLIP};
      if (t >= 1.) shown = uWave[k].y; else if (t > 0.) { next = uWave[k].y; turn = t; }
    }
  }
  vec4 q = vec4(0., 0., 0., 1.); float lift = 0., slope = 0., stir = 0., free = 0.;  // off the wall; of a ring; moved at all; out of its seat
  if (turn > 0.) {
    float e = 1. - pow(1. - turn, 2.2); e += .09 * sin(turn * 9.42) * (1. - turn);
    if (e > .5) { shown = next; e -= 1.; }
    vec2 way = normalize(vec2(seat.x - ${(PANEL.u0 - 1.5).toFixed(2)}, (seat.y - 8.) * .8));
    q = spin(vec3(-way.y, way.x, 0.), e * 3.1416);
    lift = .13 * abs(sin(e * 3.1416)) + .16 * sin(turn * 3.1416); stir = free = 1.;
  }
  float picture = shown < -.5 ? 0. : 1.;
  lean.xy *= 1. - .8 * picture;
  for (int k = 0; k < ${STONES}; k++) {
    // Rings on water: they start high at the stone and flatten as they widen.
    float t = uNow - uStone[k].z; if (t <= 0. || t > 3.5) continue;
    vec2 d = seat.xy - uStone[k].xy; float r = length(d), x = r - ${SPEED.toFixed(1)} * t;
    float swell = uStone[k].w * exp(-t * .62) / (1. + .05 * r) * exp(-x * x * (x > 0. ? 1.2 : .11));
    lift += swell * (.5 + .5 * cos(x * 2.1)) * .95; slope += swell * sin(x * 2.1);
    q = after(spin(vec3(-d.y, d.x, 0.) / max(r, .05), swell * sin(x * 2.1) * 1.25), q); stir = max(stir, min(1., swell * 6.));
  }
  vec3 n = vec3(lean.xy, sqrt(1. - dot(lean.xy, lean.xy))), p = seat + vec3(0., 0., lift);
  if (aWay < 1.) { vec3 at; q = after(fly(aWay, seat, n, rest, luck, at), q); p = at + vec3(0., 0., lift); stir = free = 1.; }
  float away = 1. - smoothstep(.8, 1., aWay);

  // The quad is laid onto its leaning plane, then turned as a whole.
  #define ONTO(v) vec3(v, -dot(n.xy, v) / n.z)
  vec3 u = rotate(q, ONTO((lower.zw + upper.xy - lower.xy - upper.zw) * .25)), v = rotate(q, ONTO((upper.xy + upper.zw - lower.xy - lower.zw) * .25)), m = rotate(q, n);
  vec3 eye = outward(uCam.xyz - vec3(uHome.x, uHome.y, uHome.z)), view = eye - p, k = aBox, f = aFace;
  // Only three sides of a loose tile can be seen: turn the three we have towards the visitor.
  if (stir > 0.) {
    vec3 s = vec3(dot(view, u) < 0. ? -1. : 1., dot(view, v) < 0. ? -1. : 1., dot(view, m) < 0. ? -1. : 1.);
    k.xy *= s.xy; f *= s; if (s.z < 0.) k.z = 1. - k.z;
  }
  float lu = length(u), lv = length(v), top = abs(aFace.z);
  vec2 b = k.xy * (1. - free * .011 / vec2(lu, lv)) * .5 + .5, c = mix(mix(lower.xy, lower.zw, b.x), mix(upper.zw, upper.xy, b.x), b.y);
  vec3 at = p + rotate(q, ONTO(c)) + m * (k.z * .05);
  vPos = world(at); vAt = k;
  gl_Position = uVP * vec4(vPos, 1.);

  // Light is worked out once per tile: at this size a tile is one touch of colour.
  vec3 side = top > .5 ? m * f.z : normalize(abs(f.x) > .5 ? cross(v, m) * f.x : cross(m, u) * f.y), key; float gloss;
  view = normalize(view);
  float open = mix(form.z, mix(.55 + .45 * smoothstep(-.1, 1.1, rest.y + luck * .5), 1., smoothstep(0., .2, aWay)), away),
    lamp = floods(p, side, view, mix(26., 7., gold), key, gloss) * open;
  vec3 out_ = outward(side), air = mix(uDown.rgb, uUp.rgb, out_.y * .5 + .5) * (.35 + .65 * open), lit = FLAME * lamp + air;
  vec3 r = reflect(-view, side), far = outward(r);
  // What the glass mirrors: dusk above, lamplit sand below.
  float glow = uFlood[0].w + uFlood[2].w + uFlood[4].w;
  vec3 room = mix(FLAME * vec3(.0021, .0016, .0011) * glow, sky(vec3(far.x, abs(far.y), far.z)) * .9, smoothstep(-.16, .05, far.y));
  float rim = .05 + .5 * pow(1. - max(0., dot(side, view)), 5.), flash = spark(r, gold) * step(.5, top) * (1. - away);
#ifdef GLINT
  // The brightest flashes grow a star.
  flash *= gold * (1. - step(0., shown)) * open;
  vStar = vec3(aBox.xy, flash);
  vec4 o = uVP * vec4(world(p + n * .06), 1.); float s = flash > .25 ? (.35 + flash) * uSize : 0.;
  gl_Position = vec4(o.xy + aBox.xy * s * vec2(uRes.y / uRes.x, 1.) * min(o.w, 60.) * .026, o.z - .002 * o.w, o.w);
  return;
#endif
  vShine = (room * rim * (.4 + .6 * open) + FLAME * gloss * open * .09) * mix(vec3(.8), min(glass * 3.2, 1.2), .7) + (glass * 1.3 + .04) * flash * .9;
  vGlass = glass * lit;
  if (gold > .5) {
    // Leaf gold has no colour of its own but the one it mirrors.
    vGlass = glass * (room * .8 * (.4 + .6 * open) + FLAME * open * (gloss * .95 + lamp * .22) + air * .35);
    vShine = glass * flash * 3.4;
    if (top < .5) vGlass = glass * lit * vec3(.35, .3, .25);
  }
  vPicture = shown;
  if (picture > .5) {
    // Glazed on the other side, and lit from within a little, so that it reads from afar. A tile shows
    // a window onto the picture that is smaller than the tile: still one piece of glass, but legible.
    vec2 w = seat.xy + c * .6;
    vStill = vec2((w.x - ${PANEL.u0}) / ${PANEL.u1 - PANEL.u0}, (${PANEL.v1} - w.y) / ${PANEL.v1 - PANEL.v0});
    vGlass = mix(lit, vec3(1.2, 1.08, .96), .7) * (1. + 1.1 * slope); vShine = room * rim * .7 + FLAME * gloss * .02; lit *= .3;
  }
  vMortar = vec3(.030, .027, .029) * lit;
  vForm = vec4(lu, lv, free > 0. ? 0. : .0095, top);
  vKey = vec3(dot(key, u) / lu, dot(key, v) / lv, luck);
}`;

const FS = `${FRAME}${AIR}
precision highp sampler2DArray;
uniform sampler2D tNoise; uniform sampler2DArray tScreen;
in vec3 vPos, vAt; flat in vec3 vGlass, vShine, vMortar, vKey; flat in vec4 vForm;
in vec2 vStill; flat in float vPicture;
out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  vec4 n = texture(tNoise, vAt.xy * vForm.xy * 1.9 + vKey.z * 9.);
  vec3 c = vGlass * (.80 + .40 * n.r), joint = vMortar;
  if (vPicture > -.5) { c *= textureLod(tScreen, vec3(vStill, vPicture), 0.).rgb; joint += c * .2; }
  c += vShine * (.4 + 1.2 * n.a);
  if (vForm.w > .5) {
    // Metres to the edge, metres per pixel: ground edges catch the light, the joint is painted on,
    // so its edge stays smooth at any distance.
    vec2 d = (1. - abs(vAt.xy)) * vForm.xy, f = max(fwidth(vAt.xy) * vForm.xy, 1e-4), e = smoothstep(.024, .008, d - vForm.z) * sign(vAt.xy);
    c *= 1. + dot(e, vKey.xy) * .55 * min(1., .02 / max(f.x, f.y));
    vec2 k = clamp((d - vForm.z) / f + .5, 0., 1.);
    c = mix(joint, c, vForm.z > 0. ? min(k.x, k.y) : 1.);
  } else c *= .45 + .55 * vAt.z;
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

const STAR = `${FRAME}${AIR}
in vec3 vStar; out vec4 color;
void main() {
  float r = length(vStar.xy); vec2 q = abs(vStar.xy);
  float a = .5 * pow(max(0., 1. - r), 4.) + pow(max(0., 1. - q.x), 6.) * smoothstep(.07, 0., q.y) + pow(max(0., 1. - q.y), 6.) * smoothstep(.07, 0., q.x);
  color = vec4(vec3(1., .84, .58) * a * vStar.z * (1. - uFog.w), 0.);
}`;

/** Three faces are enough: the shader turns them towards the visitor. The first two triangles are the face. */
const FACES: number[][] = [
  [0, 0, 1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1],
  [1, 0, 0, 1, -1, 1, 1, -1, 0, 1, 1, 0, 1, 1, 1],
  [0, 1, 0, 1, 1, 1, 1, 1, 0, -1, 1, 0, -1, 1, 1],
];

/** Tiles waiting for one draw call: index and progress. */
interface Batch {
  vao: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  data: Uint16Array;
  count: number;
}

/** Nine thousand pieces of glass that can fly, turn over and ripple. */
export class Mosaic {
  private program: Program;
  private star: Program;
  private stock: Stock | null = null;
  /** Map of the relief under the glass, once it has arrived. */
  bed: Uint8Array | null = null;
  private way = new Float32Array(0);
  private seated!: Batch;
  private loose!: Batch;
  private gilded!: Batch;
  private dirty = true;
  /** Start and picture of the last waves, oldest first; the first entry is what lies under them. */
  private waves = new Float32Array(WAVES * 2);
  private stones = new Float32Array(STONES * 4);
  private clock = 0;
  private landed = 0;
  private airborne = 0;
  /** What the lists were made for. */
  private drawn = { level: -1, far: false };
  /** Lamps: u, v, w, power. */
  readonly floods = new Float32Array(FLOODS.flatMap((f) => [...f, 0]));
  /** How much of the wall should be laid, 0..1. */
  level = 0;
  /** Size of the stars on the gold. */
  stars = 1;
  /** Too far away for stars on the gold. */
  far = false;
  /** Loose tiles have edges. Without them they are cards: enough for slow machines, or when most of the wall is in the air. */
  thick = true;

  constructor(
    private gl: GL,
    private home: V3,
  ) {
    this.program = program(gl, VS, FS, "mosaic");
    this.star = program(gl, "#define GLINT\n" + VS, STAR, "glints");
    for (let k = 0; k < WAVES; k++) this.waves.set([-1e6, -1], k * 2);
    for (let k = 0; k < STONES; k++) this.stones[k * 4 + 2] = -1e6;
    const worker = new MosaicWorker();
    worker.onmessage = ({ data }: MessageEvent<Stock>) => {
      worker.terminate();
      this.unpack(data);
    };
    worker.onerror = () => {
      // Without its glass the wall is a wall of smooth concrete.
      worker.terminate();
      this.plaster(new Uint8Array(MAP.w * MAP.h * 4).map((_, i) => [128, 128, 255, ((RECESS + 0.025) / 1.2) * 255][i & 3]));
    };
    worker.postMessage(new URL(planUrl, location.href).href);
  }

  private plaster(bed: Uint8Array) {
    const { gl } = this;
    this.bed = bed;
    texture(gl, "tBed", [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], MAP.w, MAP.h, bed, { mips: true });
  }
  private unpack(stock: Stock) {
    const { gl } = this,
      n = stock.count;
    this.stock = stock;
    this.way = new Float32Array(n);
    texture(gl, "tTiles", [gl.RGBA32I, gl.RGBA_INTEGER, gl.INT], ROW * TEXELS, Math.ceil(n / ROW), stock.tiles, { linear: false });
    this.plaster(stock.bed);
    const points: number[] = [],
      index: number[] = [];
    FACES.forEach(([x, y, z, ...c], f) => {
      for (let k = 0; k < 12; k += 3) points.push(c[k], c[k + 1], c[k + 2], x, y, z);
      index.push(...[0, 1, 2, 0, 2, 3].map((k) => f * 4 + k));
    });
    const shape = buffer(gl, new Float32Array(points)),
      faces = new Uint16Array(index);
    const batch = (n: number): Batch => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, shape);
      for (const [at, offset] of [[0, 0], [1, 12]]) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 24, offset);
      }
      const data = new Uint16Array(n * 2),
        list = buffer(gl, data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
      for (const [at, normalized, offset] of [[2, false, 0], [3, true, 2]] as const) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 1, gl.UNSIGNED_SHORT, normalized, 4, offset);
        gl.vertexAttribDivisor(at, 1);
      }
      buffer(gl, faces, gl.ELEMENT_ARRAY_BUFFER);
      gl.bindVertexArray(null);
      return { vao, buffer: list, data, count: 0 };
    };
    this.seated = batch(n);
    this.loose = batch(n);
    // Gold never changes places, so its list is written once.
    const gold = Array.from({ length: n }, (_, i) => i).filter((i) => stock.order[i] < 1 && (stock.tiles[i * TEXELS * 4 + 7] >>> 24) & 1);
    this.gilded = batch(gold.length);
    this.gilded.data.set(gold.flatMap((i) => [i, 65535]));
    this.gilded.count = gold.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gilded.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.gilded.data);
  }

  /** Every tile is in its place, so nothing can be seen of the relief beneath. */
  get whole() {
    return this.landed > 0.985 && !this.airborne;
  }
  /** How high the finished part reaches, metres. */
  get edge() {
    const e = this.stock?.edge,
      x = this.landed * 32,
      i = Math.min(31, Math.floor(x));
    return e && x ? e[i] + (e[i + 1] - e[i]) * (x - i) : -1;
  }

  /** Puts every tile where it belongs at this level, without a flight. */
  settle(level: number) {
    if (level === this.level && !this.loose?.count) return;
    this.level = level;
    this.stock?.order.forEach((o, i) => (this.way[i] = o < level ? 1 : 0));
    this.dirty = true;
  }

  /** Advances every flight and sorts tiles into those that rest and those that move. */
  update(dt: number, clock: number) {
    // Screenshots run the clock back: whatever was under way then is over now.
    if (clock < this.clock - 0.1) {
      for (let k = 0; k < WAVES; k++) this.waves[k * 2] = -1e6;
      for (let k = 0; k < STONES; k++) this.stones[k * 4 + 2] = -1e6;
      this.dirty = true;
    }
    this.clock = clock;
    const { stock, way, waves, stones } = this;
    if (!stock) return;
    const { count, order, pace, delay } = stock,
      place = new Float32Array(stock.tiles.buffer);
    let waving = false,
      moving = 0,
      seated = 0,
      airborne = 0;
    for (let k = 1; k < WAVES; k++) waving ||= clock - waves[k * 2] < 2.2;
    // Rings that are still running: centre, and the squares of their inner and outer radius.
    const rings: number[][] = [];
    for (let k = 0; k < STONES; k++) {
      const front = (clock - stones[k * 4 + 2]) * SPEED;
      if (front < 3.5 * SPEED) rings.push([stones[k * 4], stones[k * 4 + 1], Math.max(0, front - 7.5) ** 2, (front + 2.2) ** 2]);
    }
    const { drawn, far } = this;
    if (!waving && !rings.length && !this.dirty && !this.loose.count && drawn.level === this.level && drawn.far === far) return;
    drawn.level = this.level;
    drawn.far = far;
    const a = this.seated.data,
      b = this.loose.data;
    let still = 0;
    for (let i = 0; i < count; i++) {
      const goal = order[i] < this.level ? 1 : 0;
      let w = way[i];
      if (w !== goal) way[i] = w = goal ? Math.min(1, w + dt * pace[i]) : Math.max(0, w - dt * pace[i]);
      let moves = w > 0 && w < 1;
      if (moves) airborne++;
      if (w > 0.9) seated++;
      if (w === 1 && !moves) {
        for (const [u, v, inner, outer] of rings) {
          const d = (place[i * 12] - u) ** 2 + (place[i * 12 + 1] - v) ** 2;
          moves ||= d >= inner && d < outer;
        }
        if (waving)
          for (let k = 1; k < WAVES && !moves; k++) {
            const t = clock - waves[k * 2] - delay[i];
            moves = t > -0.05 && t < FLIP + 0.05;
          }
      }
      const list = moves ? b : a,
        o = (moves ? moving++ : still++) * 2;
      list[o] = i;
      list[o + 1] = w * 65535;
    }
    this.landed = seated / count;
    this.airborne = airborne;
    this.loose.count = moving;
    this.seated.count = still;
    this.dirty = false;
    const { gl } = this;
    for (const batch of [this.seated, this.loose]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data, 0, batch.count * 2);
    }
  }

  /**
   * Turns the wall over to another picture, or back to the mosaic with -1. Call it every frame: it
   * waits until each tile has finished its last turn and the oldest wave has left the wall.
   */
  show(picture: number) {
    const w = this.waves,
      last = (WAVES - 1) * 2;
    if (w[last + 1] === picture || this.clock - w[last] < FLIP + 0.08 || this.clock - w[2] < 1.6) return;
    w.copyWithin(0, 2);
    w.set([this.clock, picture], last);
  }
  /** Changes the picture at once, for visitors who asked for less motion. */
  replace(picture: number) {
    if (this.waves[WAVES * 2 - 1] === picture) return;
    for (let k = 0; k < WAVES; k++) this.waves.set([-1e6, picture], k * 2);
  }

  /** A stone thrown at the wall. */
  hit(u: number, v: number, strength = 1) {
    this.stones.copyWithin(0, 4);
    this.stones.set([u, v, this.clock, strength], (STONES - 1) * 4);
  }

  /** Lamps and place of the wall, for every program that stands in this light. */
  light(p: Program) {
    this.gl.uniform4f(p.u("uHome"), ...this.home, 0);
    this.gl.uniform4fv(p.u("uFlood[0]"), this.floods);
  }

  private use(p: Program) {
    const { gl } = this;
    p.use();
    this.light(p);
    gl.uniform2fv(p.u("uWave[0]"), this.waves);
    gl.uniform4fv(p.u("uStone[0]"), this.stones);
    gl.uniform1f(p.u("uNow"), this.clock);
  }
  /** Stars on the gold, added to the finished picture. */
  glint = () => {
    if (!this.stock || !this.whole || this.far) return;
    const { gl } = this,
      p = this.star;
    this.use(p);
    gl.uniform1f(p.u("uSize"), this.stars);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.gilded.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, this.gilded.count);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  draw = () => {
    if (!this.stock) return;
    const { gl } = this;
    this.use(this.program);
    gl.disable(gl.CULL_FACE);
    for (const [batch, points] of [[this.loose, this.thick && this.loose.count < 6000 ? 18 : 6], [this.seated, 6]] as const) {
      if (!batch.count) continue;
      gl.bindVertexArray(batch.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, points, gl.UNSIGNED_SHORT, 0, batch.count);
    }
    gl.enable(gl.CULL_FACE);
  };
  ready = () => !!this.bed && this.program.ready() && this.star.ready();
}
