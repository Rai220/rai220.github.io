import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND_UV } from "./glsl";
import { add, clamp, cos, cross, exp, hypot, norm, PI, random, sin, sub, type V3 } from "./math";
import { LAMPLIGHT, type Mosaic } from "./mosaic";
import { MAP } from "./mosaic-format";
import { Shape } from "./shape";
import { AIM, DEPTH, flame, FLOODS, FRIEZE, PANEL, RECESS, SLAB, SUN, type Box } from "./wall";

/** What a surface is made of. */
enum Stuff { Concrete, Bed, Mortar }

const VS = `${FRAME}${LAMPLIGHT}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aStuff;
out vec3 vPos, vWall, vNormal; flat out float vStuff;
void main() {
  vWall = aPos; vPos = world(aPos); vNormal = aNormal; vStuff = aStuff;
  gl_Position = uVP * vec4(vPos, 1.);
}`;

const FS = `${FRAME}${AIR}${LAMPLIGHT}${LAND_UV}
uniform sampler2D tNoise, tBed, tShade; uniform float uEdge;
in vec3 vPos, vWall, vNormal; flat in float vStuff;
out vec4 color;
float hash(float x) { return fract(sin(x * 127.1) * 43758.5); }
/** A line of the given half width that fades out before it can alias. */
float seam(float x, float width) { float f = fwidth(x); return (1. - smoothstep(width, width + f * 1.5, abs(x))) * min(1., width * 2. / f); }
void main() {
  if (vPos.y < uRes.w) discard;
  if (vStuff > 1.5) { color = vec4(finish(haze(uUp.rgb * .02, vPos)), 1.); return; }
  vec3 n = normalize(vNormal), p = vWall, albedo; float open;
  vec2 t = abs(n.z) > .6 ? p.xy : abs(n.x) > .6 ? p.zy + 7. : p.xz + 3.;
  vec4 a = texture(tNoise, t * .09), b = texture(tNoise, t * .8);
  if (vStuff > .5) {
    // The relief under the glass. Dark mortar is spread just ahead of the tiles.
    vec4 m = texture(tBed, (p.xy - vec2(${MAP.left}, ${MAP.foot})) / vec2(${(MAP.w * MAP.cell).toFixed(1)}, ${(MAP.h * MAP.cell).toFixed(1)}));
    n = vec3((m.xy * 2. - 1.004) * 1.5, 0.); n.z = sqrt(max(.12, 1. - dot(n, n))); n = normalize(n + (b.rag - .5) * .05); open = m.z * m.z;
    albedo = mix(vec3(.30, .288, .28) * (.72 + .3 * b.r + .25 * a.r), vec3(.030, .027, .029), smoothstep(.3, .1, p.y - uEdge - 1.1 - (a.r - .5) * 2.2) * step(0., uEdge));
  } else {
    // Shuttering: panels with seams and the holes of the ties, faint marks of the boards in them.
    vec2 size = vec2(1.9, 1.55), panel = floor(t / size), q = (fract(t / size) - .5) * size;
    float tone = hash(panel.x * 7. + panel.y * 13.), board = hash(floor(t.y / .19) + panel.x * 3.), run = texture(tNoise, vec2(t.x * .45, t.y * .022)).r;
    float seams = max(seam(size.x * .5 - abs(q.x), .009), seam(size.y * .5 - abs(q.y), .009));
    float hole = smoothstep(.045, .025, length(abs(q) - size * vec2(.32, .30))) * min(1., .06 / fwidth(t.x));
    albedo = vec3(.40, .385, .375) * (.55 + .62 * a.r + .30 * (b.r - .5) + .16 * (tone - .5) + .07 * (board - .5));
    // Rain has drawn dark runs from the top edge, dust has settled on whatever faces up.
    albedo *= 1. - .62 * smoothstep(.46, .72, run) * smoothstep(-4., 14., p.y) * (1. - abs(n.y));
    albedo = mix(albedo, vec3(.55, .36, .22), smoothstep(.5, 1., n.y) * (.15 + .75 * b.a * a.a));
    albedo *= (1. - .5 * seams) * (1. - .75 * hole);
    // Steps are darker towards the riser behind them.
    open = mix(1., .35 + .65 * smoothstep(0., .9, abs(p.z) + max(0., p.y - .5)), step(.7, n.y));
    n = normalize(n + (vec3(b.r, a.a, b.a) - .5) * .22);
  }
  vec3 eye = outward(uCam.xyz - vec3(uHome.x, uHome.y, uHome.z)), v = normalize(eye - p), key, o = outward(n); float gloss;
  float lamp = floods(p, n, v, 9., key, gloss) * open;
  // The ends of the block face the glow on the horizon at an angle.
  vec3 dusk = sky(normalize(o + uDisc.xyz * .75 + vec3(0., .25, 0.))) * .55;
  vec3 air = (mix(uDown.rgb, uUp.rgb, o.y * .5 + .5) * .7 + dusk) * (.3 + .7 * open);
  float lit = texture(tShade, landUV(vPos.xz)).r;
  vec3 c = albedo * (FLAME * lamp + air + uSunCol.rgb * max(0., dot(o, uSun.xyz)) * mix(1., lit, uSun.w) + lamps(vPos, o));
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

/** Sand the wind has piled up against the stele: metres above the bare plaza. */
export function drift(u: number, w: number) {
  const pile = (a: number, b: number, h: number, ru: number, rw: number) => h * exp(-(((u - a) / ru) ** 2) - ((w - b) / rw) ** 2),
    wave = 0.55 + 0.3 * sin(u * 0.9 + 0.6) + 0.2 * sin(u * 2.3 + 2);
  return (
    pile(-13.2, 0.4, 1.25, 2.9, 2.6) + pile(-16, -1.5, 0.7, 3.2, 3) + pile(12.6, 0.2, 0.75, 2, 2.4) +
    0.4 * wave * exp(-(((w - 2) / 1.3) ** 2)) * clamp((13.5 - Math.abs(u)) / 2) * (0.75 - 0.03 * u)
  );
}

/** Everything of concrete: one mesh, one draw call. */
export class Stele {
  private program: Program;
  private vao: WebGLVertexArrayObject | null = null;
  /** Indices of the bare block, and of everything. */
  private block = 0;
  private count = 0;
  constructor(
    private gl: GL,
    private mosaic: Mosaic,
    private detail: () => number,
  ) {
    this.program = program(gl, VS, FS, "stele");
  }

  /** `bed` is the map the worker made; `detail` 0..1 thins out the relief under the tiles. */
  private build(bed: Uint8Array, detail: number) {
    const data: number[] = [],
      index: number[] = [];
    let stuff = Stuff.Concrete;
    const put = (p: V3, n: V3) => data.push(...p, ...n, stuff) / 7 - 1;
    const quad = (a: V3, b: V3, c: V3, d: V3, n = norm(cross(sub(b, a), sub(c, a)))) => {
      const k = put(a, n);
      put(b, n);
      put(c, n);
      put(d, n);
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };

    // Outline of the slab, counter-clockwise, with corners knocked off and edges worn.
    const rnd = random(31),
      { u0, u1, v0, v1 } = SLAB,
      sharp: [number, number][] = [],
      worn: [number, number][] = [];
    const bites: [number, number, number][] = [[u1, v1, 1.15], [u0, 9.4, 0.42], [u0, v1, 0.4], [u1, 5.2, 0.36], [u1 - 3.4, v1, 0.3], [u0, 2.2, 0.34]];
    const side = (a: [number, number], b: [number, number]) => {
      const n = Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.38);
      for (let i = 0; i < n; i++) {
        const p: [number, number] = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n],
          inward: [number, number] = [-Math.sign(p[0]) * +(Math.abs(p[0]) > u1 - 0.01), p[1] > v1 - 0.01 ? -1 : 0];
        let deep = 0.022 * rnd();
        for (const [u, v, r] of bites) deep = Math.max(deep, (r - hypot(p[0] - u, p[1] - v)) * (0.55 + 0.3 * rnd()));
        sharp.push(p);
        worn.push([p[0] + inward[0] * deep, p[1] + inward[1] * deep]);
      }
    };
    side([u0, v0], [u1, v0]);
    side([u1, v0], [u1, v1]);
    side([u1, v1], [u0, v1]);
    side([u0, v1], [u0, v0]);
    const hole: Box = { ...FRIEZE, v1: PANEL.v1 },
      into = (b: Box, [u, v]: [number, number], w: number): V3 => [clamp(u, b.u0, b.u1), clamp(v, b.v0, b.v1), w];
    worn.forEach((p, i) => {
      const j = (i + 1) % worn.length,
        q = worn[j],
        inset = ([u, v]: [number, number]): V3 => [u - 0.05 * Math.sign(u) * +(Math.abs(u) > u1 - 1.2), v - 0.05 * +(v > v1 - 1.2), 0];
      quad(inset(p), inset(q), into(hole, q, 0), into(hole, p, 0), [0, 0, 1]);
      quad([...p, -0.05], [...q, -0.05], inset(q), inset(p));
      const half = (k: number): V3 => [(worn[k][0] + sharp[k][0] * 2) / 3, (worn[k][1] + sharp[k][1] * 2) / 3, -0.85];
      quad(half(i), half(j), [...q, -0.05], [...p, -0.05]);
      quad([...sharp[i], -DEPTH], [...sharp[j], -DEPTH], half(j), half(i));
    });
    quad([hole.u0, FRIEZE.v1, 0], [hole.u1, FRIEZE.v1, 0], [hole.u1, PANEL.v0, 0], [hole.u0, PANEL.v0, 0]);
    for (const b of [PANEL, FRIEZE]) {
      const c: [number, number][] = [[b.u0, b.v0], [b.u1, b.v0], [b.u1, b.v1], [b.u0, b.v1]];
      c.forEach(([u, v], i) => {
        const [x, y] = c[(i + 1) % 4];
        quad([u, v, 0], [x, y, 0], [x, y, -RECESS - 0.05], [u, v, -RECESS - 0.05]);
      });
    }

    // The crown: flames in concrete behind the glass ones.
    const base = SLAB.v1 - 0.12,
      step = (2 * PI) / SUN.flames,
      tips: [number, number][] = [];
    for (let k = 0; k < SUN.flames / 2; k++)
      for (const f of [0.5 - 0.43, 0.5, 0.5 + 0.43]) {
        const a = (k + f) * step,
          tall = SUN.v + sin((k + 0.5) * step) * flame((k + 0.5) * step) > SLAB.v1 + 0.2,
          r = tall ? flame(a, 0.15) : SUN.r + 0.1;
        if (sin(a) * r > base - SUN.v) tips.push([SUN.u + cos(a) * r, SUN.v + sin(a) * r]);
      }
    tips.forEach((p, i) => {
      if (!i) return;
      const q = tips[i - 1],
        foot = ([u, v]: [number, number]): V3 => [SUN.u + ((u - SUN.u) * (base - SUN.v)) / (v - SUN.v), base, -0.006];
      quad(foot(q), [...q, -0.006], [...p, -0.006], foot(p), [0, 0, 1]);
      quad([...q, -0.006], [...q, -1.1], [...p, -1.1], [...p, -0.006]);
    });

    // Steps, two of them cracked, and a block that fell off the corner.
    const blocks = new Shape();
    for (const [w, h, d] of [[25.4, 0.17, 2.9], [24.6, 0.34, 2.15], [23.8, 0.51, 1.4]])
      blocks.box(w, h + 0.2, d + DEPTH + 0.4, 0.03, { at: [0, h / 2 - 0.1, (d - DEPTH - 0.4) / 2] }, { n: 1 });
    blocks.box(0.95, 0.6, 0.8, 0.09, { at: [12.9, 0.16, 2.7], turn: [0.35, 0.5, -0.28] }, { n: 1, taper: 0.8 });
    blocks.box(0.5, 0.34, 0.42, 0.06, { at: [12, 0.12, 3.5], turn: [-0.2, 1.1, 0.4] }, { n: 1, taper: 0.75 });
    const first = data.length / 7;
    for (let i = 0; i < blocks.data.length; i += 12) put(blocks.data.slice(i, i + 3) as V3, blocks.data.slice(i + 3, i + 6) as V3);
    index.push(...blocks.index.map((i) => first + i));
    // Behind the relief lies plain mortar: all there is between the tiles once the wall is whole.
    stuff = Stuff.Mortar;
    for (const { u0: a, u1: b, v0: c, v1: d } of [PANEL, FRIEZE])
      quad([a, c, -RECESS - 0.045], [b, c, -RECESS - 0.045], [b, d, -RECESS - 0.045], [a, d, -RECESS - 0.045]);
    this.block = index.length;

    // The relief that carries the glass. Its shader takes the normals from the map.
    stuff = Stuff.Bed;
    const size = detail > 0.5 ? 0.27 : 0.4;
    for (const { u0: left, u1: right, v0: foot, v1: top } of [PANEL, FRIEZE]) {
      const nx = Math.ceil((right - left) / size),
        ny = Math.ceil((top - foot) / size),
        start = data.length / 7;
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const u = left + ((right - left) * i) / nx,
            v = foot + ((top - foot) * j) / ny,
            x = clamp(Math.floor((u - MAP.left) / MAP.cell), 0, MAP.w - 1),
            y = clamp(Math.floor((v - MAP.foot) / MAP.cell), 0, MAP.h - 1);
          put([u, v, (bed[(y * MAP.w + x) * 4 + 3] / 255) * 1.2 - RECESS - 0.025], [0, 0, 1]);
          const k = start + j * (nx + 1) + i;
          if (i && j) index.push(k - nx - 2, k - nx - 1, k, k - nx - 2, k, k - 1);
        }
    }

    const { gl } = this;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(data));
    for (const [at, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, offset);
    }
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    this.count = index.length;
  }

  draw = () => {
    if (!this.vao) return;
    const { gl } = this,
      p = this.program.use();
    this.mosaic.light(p);
    gl.uniform1f(p.u("uEdge"), this.mosaic.edge);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.mosaic.whole ? this.block : this.count, gl.UNSIGNED_SHORT, 0);
  };
  /** The mesh needs the relief, so it is built as soon as the worker has delivered it. */
  ready = () => {
    if (!this.vao && this.mosaic.bed) this.build(this.mosaic.bed, this.detail());
    return !!this.vao && this.program.ready();
  };
}

/** Iron on the stele: rods in the broken corner, an orbit of steel with a satellite on it. */
export function ironwork(s: Shape) {
  const steel = { color: [0.36, 0.33, 0.32] as V3, gloss: 0.85 },
    rust = { color: [0.23, 0.09, 0.045] as V3, gloss: 0.15 };
  const { u, v } = SUN,
    r = 6.35,
    from = Math.asin((SLAB.v1 - v - 0.1) / r),
    arc = Array.from({ length: 41 }, (_, i): V3 => {
      const a = from + ((PI - 2 * from) * i) / 40;
      return [u + cos(a) * r, v + sin(a) * r, -0.5];
    });
  s.use(steel).tube(arc, () => 0.055, 8);
  const a = 1.02,
    at: V3 = [u + cos(a) * r, v + sin(a) * r, -0.5];
  s.use({ color: [0.75, 0.52, 0.24], gloss: 0.95 }).ball(0.4, { at }, 12);
  s.use(steel).ring(0.405, 0.022, { at, turn: [0.5, 0, 0.4] }, 24, 6);
  for (const [x, y, z] of [[0.86, 0.32, 0.3], [0.9, -0.2, 0.32], [0.86, 0.3, -0.34], [0.9, -0.22, -0.3]] as V3[]) {
    const d = norm([x, y - 0.35, z]);
    s.tube([add(at, d, 0.36), add(at, d, 1.4), add(at, [d[0], d[1] - 0.03, d[2]], 2.5)], (t) => 0.024 - 0.014 * t, 5);
  }
  s.use(rust);
  for (const [x, y, z, l] of [[SLAB.u1 - 0.5, SLAB.v1 - 0.75, -0.3, 0.75], [SLAB.u1 - 0.75, SLAB.v1 - 0.45, -0.62, 0.62], [SLAB.u1 - 0.32, SLAB.v1 - 1, -0.55, 0.5]])
    s.tube([[x, y, z], [x + l * 0.4, y + l * 0.55, z + 0.02], [x + l * 0.95, y + l * 0.8, z + 0.12]], () => 0.017, 5);
  return s;
}

/** A floodlight on the sand: a drum with cooling ribs in a fork, bolted to a concrete foot. */
export function floodlight(s: Shape) {
  const [, v, w] = FLOODS[0],
    paint = { color: [0.085, 0.095, 0.066] as V3, gloss: 0.35 };
  s.use({ color: [0.2, 0.19, 0.185], gloss: 0.08 }).box(0.86, 0.3, 0.8, 0.05, { at: [0, 0.06, 0.02], turn: [0.02, 0, 0.02] }, { n: 1, taper: 0.92 });
  s.group({ at: [0, v, 0], turn: [PI / 2 + Math.atan2(AIM - v, w), 0, 0] }, () => {
    s.use(paint).lathe([[0.001, -0.08], [0.31, -0.1], [0.33, -0.24], [0.36, -0.24], [0.35, -0.08], [0.24, 0.2], [0.18, 0.28], [0.001, 0.31]], {}, 26);
    for (const y of [0.02, 0.11]) s.ring(0.33 - y * 0.4, 0.02, { at: [0, y, 0] }, 18, 4);
    s.use({ color: [0.9, 0.75, 0.5], gloss: 1 }).drum(0.315, 0.02, 0.006, { at: [0, -0.12, 0] }, 18);
  });
  for (const x of [-1, 1]) s.use(paint).tube([[x * 0.2, 0.2, 0], [x * 0.41, 0.3, 0], [x * 0.41, v, 0], [x * 0.33, v, 0]], () => 0.026, 5);
  s.use({ color: [0.02, 0.02, 0.022], gloss: 0.2 }).tube([[0.1, 0.2, -0.3], [0.25, 0.02, -0.7], [0.1, 0.015, -2], [0.3, 0.02, -3.4]], () => 0.018, 4);
  return s;
}
