import { buffer, program, texture, UNITS, type GL, type Program } from "./gl";
import { ALPINE } from "./alpine";
import { AIR, FRAME, LAND, LAND_UV, WEATHER } from "./glsl";
import { EAST, HX, HZ, LX, LZ, NORTH, type Field } from "./field";
import { spare, type Job } from "./idle";
import { abs, floor, max, min, norm, sqrt, type M4, type V3 } from "./math";
import { BENDS, CAMP, FLAT } from "./places";
import { SALT } from "./salt/crust";
import { DENTS, Pits } from "./salt/pits";
import { TILE } from "./scree";

const CELLS = 16,
  LEVELS = 8,
  FINEST = 16; // metres covered by the smallest patch
const fold = (i: number, n: number) => {
  const q = i & (2 * n - 1);
  return q < n ? q : 2 * n - 1 - q;
};

const VS = `${FRAME}${LAND}
layout(location = 0) in vec2 aGrid;
layout(location = 1) in vec4 aNode; // x, z, spacing, switch distance
out vec3 vPos, vDip; out vec4 vRim; // depth in a pit and slope; distance from a rim, its two pigments, lift
void main() {
  // Half a metre on, where the map keeps its values: so the ground that is drawn is the ground that boots are put on.
  vec2 p = aNode.xy + aGrid * aNode.z + .5;
  float d = distance(vec3(p.x, bedrock(p), p.y), uCam.xyz);
  // Odd vertices slide onto their even neighbours before the next, coarser patch takes over.
  p -= fract(aGrid * .5) * 2. * aNode.z * clamp((d / aNode.w - .72) / .23, 0., 1.);
  vec3 lift, rim; float depth; dents(p, lift, depth, rim);
  vPos = vec3(p.x, bedrock(p) + lift.x, p.y); vDip = vec3(depth, lift.yz); vRim = vec4(rim, lift.x);
  gl_Position = uVP * vec4(vPos, 1.);
}`;

/**
 * The ground has several faces, and each is a shader of its own: ROCK under the lens or far away, SALT with
 * its pits, SAND under the lens or far away, the CAMP with its lamps, and a plain MIRRORED one for the lake.
 * Together in one shader they would all be paid for everywhere: some drivers run both sides of every branch.
 */
type Face = "ROCK" | "SALT" | "SAND" | "CAMP" | "MIRRORED";
const surface = (...faces: Face[]) => `${faces.map((f) => `#define ${f}\n`).join("")}${FRAME}${AIR}${LAND_UV}
uniform sampler2D tNormal, tShade, tNoise;
in vec3 vPos, vDip; in vec4 vRim;
out vec4 color;
${faces.includes("SALT") ? DENTS + SALT : ""}${WEATHER}${ALPINE}
#ifdef CAMP
uniform vec4 uPool[5];  // glowing tents and a screen: where they stand, their radius
uniform vec3 uGleam[5]; // and the light they give
#endif
void main() {
#ifdef MIRRORED
  // Mirrored ground is coarser than the real shore: a hand's breadth under water closes the gap between them.
  if (vPos.y < uRes.w - .4) discard;
#endif
  vec2 xz = vPos.xz, uv = landUV(xz);
  vec4 t = texture(tNormal, uv);
  vec3 n = vec3(t.x * 2. - 1., 0., t.y * 2. - 1.);
  if ((int(floor(uv.x)) & 1) == 1) n.x = -n.x;
  if ((int(floor(uv.y)) & 1) == 1) n.z = -n.z;
  float ao = t.z;
  vec3 v = uCam.xyz - vPos; float dist = length(v); v /= dist;

  vec4 broad = texture(tNoise, xz / 173.), mid = texture(tNoise, xz / 31.), fine = texture(tNoise, xz / 4.7);
  float z = vPos.z + (broad.r - .5) * 90.;
  float sand = smoothstep(-900., -955., z), shore = smoothstep(4.5, .6, vPos.y + (mid.r - .5) * 1.6) * sand;
  // The lake dried up level, so its salt ends where the shore rises.
  float shoreline = max(0., vPos.y - vRim.w - ${FLAT[1].toFixed(1)}) + (broad.g - .42) * 2.2 + (mid.r - .5) * 1.1;
  float salt = (1. - smoothstep(.5, 2.6, shoreline)) * smoothstep(-560., -640., vPos.z);
  // Grass and gravel take over from the sand on the way down to the lake.
  float bank_ = smoothstep(-1466., -1520., vPos.z + (broad.a - .5) * 60.);
  float near = 1. - smoothstep(14., 95., dist), blown = 0.;
#ifdef SAND
  // Wind ripples lie across the wind and never on slip faces. Large ones carry small ones; both fade before they alias.
  if (sand > 0.) {
    float loose = sand * (1. - shore) * (1. - .8 * bank_) * (1. - smoothstep(.2, .42, length(n.xz)));
    float w = dot(xz, vec2(.9, 5.2)) + (mid.r - .5) * 22. + (fine.r - .5) * 2.6, u = dot(xz, vec2(9., 37.)) + (mid.a - .5) * 70. + (fine.r - .5) * 11.;
    vec2 wind = vec2(.024, .125) * sin(w + .55 * sin(w)) * near + vec2(.028, .105) * sin(u + .5 * sin(u)) * (1. - smoothstep(7., 24., dist));
    wind *= mix(.4, 1.05, smoothstep(.36, .62, mid.g + broad.a * .3 - .12));
    n.xz += loose * wind;
    // Gusts drive thin veils of sand over the open ground.
    blown = loose * smoothstep(.55, .82, texture(tNoise, vec2(xz.x * .034 + mid.r * .10, xz.y * .0075 + uCam.w * .05)).r) * (1. - smoothstep(90., 260., dist));
  }
#endif
  // Bare mountain above the salt and the sand.
  float bare = (1. - sand) * (1. - salt);
  Alp alp = Alp(vec3(0.), 0., 0., 0.);
  if (bare > 0.) {
    vec3 m = vec3(n.x, sqrt(max(.04, 1. - dot(n.xz, n.xz))), n.z);
    alp = alpine(vPos, dist, ao, t.w, broad, mid, fine, m);
    n.xz = mix(n.xz, m.xz, bare);
  }
#ifdef SALT
  Bed b = bed(xz, vDip, vRim.xyz, mid, fine, salt * (1. - sand) * uField.w, n);
  n.xz -= vDip.yz;
#endif
  n.y = sqrt(max(.04, 1. - min(dot(n.xz, n.xz), .96)));
  n = normalize(n);
  vec3 dune = mix(vec3(.80, .43, .20), vec3(.92, .60, .33), broad.r * .8 + mid.r * .3);
  dune = mix(dune, vec3(.34, .245, .165) * (.72 + .56 * mid.g + .3 * (fine.r - .5)), bank_ * .86);
  dune = mix(dune, vec3(.26, .17, .125), shore);
  dune *= 1. - .42 * bank_ * smoothstep(1.4, 4.5, vPos.y);
#ifdef CAMP
#ifndef MIRRORED
  // Close by, and only while somebody camps here: gravel, a wet rim along the water, the footpath.
  float close = bank_ * (1. - smoothstep(10., 42., dist)), grit = texture(tNoise, xz * 1.31).b, pebble = texture(tNoise, xz * .73).a;
  dune *= 1. + close * (.55 * (grit - .5) + .5 * (fine.g - .45) - .5 * smoothstep(.80, .84, pebble));
  dune *= 1. - .52 * sand * smoothstep(.16, .02, vPos.y + (mid.a - .5) * .12);
  // The curve of trailX in places.ts. Feet have worn a shallow lane into the slope; the last to come down it left his prints.
  float u = vPos.z - (${BENDS[0].toFixed(1)}), bend = .12 - 2.47 * cos(u * .19), turn = 1. / sqrt(1. + bend * bend), d = (vPos.x - (42. - 13. * sin(u * .19) + .12 * u)) * turn;
  float there = sand * smoothstep(0., 5., u) * smoothstep(72., 66., u), edge = d + (fine.r - .5) * .5 + (grit - .5) * .16;
  float trod = smoothstep(.62, .2, abs(edge)), verge = exp(-(abs(edge) - .55) * (abs(edge) - .55) * 22.);
  dune *= 1. + there * (.10 * verge - .40 * trod);
  vec2 way = vec2(bend, 1.) * turn, side = vec2(way.y, -way.x);
  n.xz -= there * verge * .16 * sign(d) * side;
  float crisp = there * (1. - smoothstep(16., 34., dist));
  if (crisp > 0. && abs(d) < .4) {
    // Distance walked along the bends, as the first terms of a series, then the nearest step and the boot that made it.
    float at = (u + d * way.x) * .19, walked = 10.158 * at - .69 * sin(at) + 2.126 * sin(2. * at) - .116 * sin(4. * at), k = floor(walked / .66 + .5);
    vec2 boot = vec2(walked - k * .66, d - (mod(k, 2.) - .5) * .23) / vec2(.155, .062);
    boot.y /= 1. - .22 * boot.x - .28 * smoothstep(.5, .0, abs(boot.x - .15));
    float l = length(boot), rim = smoothstep(.45, .9, l) * smoothstep(1.25, 1., l);
    dune *= 1. - crisp * .34 * smoothstep(1.1, .8, l);
    n.xz -= crisp * rim * .55 * (way * boot.x + side * boot.y) / max(l, .01);
  }
#endif
#endif
  vec3 plain = mix(vec3(.80, .79, .765), vec3(.90, .895, .885), mid.r * .5 + .2);
#ifdef SALT
  vec3 flat_ = mix(plain, b.albedo, uField.w);
#else
  vec3 flat_ = plain;
#endif
  vec3 albedo = mix(mix(alp.albedo, dune, sand), flat_, salt * (1. - sand));
  float snowy = alp.snow * bare;

  float lit = texture(tShade, uv).r;
#if defined(SAND) || defined(CAMP)
  lit *= calm();
#else
  lit *= overcast(vPos);
#endif
  float nl = dot(n, uSun.xyz);
  float sun = max(0., mix(nl, nl * .8 + .2, sand * .5)) * mix(1., lit, uSun.w);
  vec3 amb = mix(uDown.rgb, uUp.rgb, n.y * .5 + .5) * ao;
#ifdef SALT
  sun *= b.open; amb = amb * b.sky + b.spill * uSunCol.rgb * .22;
#endif
#if defined(SAND) || defined(CAMP)
  // Only here is it ever dark enough for lamps and moonlight.
  vec3 warm = lamps(vPos, n);
#ifdef CAMP
  for (int i = 0; i < 5; i++) {
    vec3 a = uPool[i].xyz - vPos; float q = dot(a, a), r = uPool[i].w * uPool[i].w;
    warm += uGleam[i] * r / (q + r * .4) * (.3 + .7 * max(0., dot(n, a) / sqrt(q)));
  }
#endif
  vec3 c = moonlit(albedo, .95) * (uSunCol.rgb * sun + amb) + albedo * warm;
#else
  vec3 c = albedo * (uSunCol.rgb * sun + amb);
#endif

  // Grazing light skims over sand and snow.
  float rim = pow(1. - max(0., dot(n, v)), 4.);
  c += uSunCol.rgb * lit * (rim * (.05 + .16 * sand) * max(0., dot(-v, uSun.xyz) * .5 + .5) + blown * vec3(.105, .075, .05));
#if (defined(SAND) || defined(ROCK)) && !defined(MIRRORED)
  float sparkle = texture(tNoise, xz * 1.9).b * texture(tNoise, xz * .83 + v.xz * .35).b;
  c += uSunCol.rgb * lit * uStyle.w * (sand + snowy) * near * smoothstep(.76, .92, sparkle) * pow(max(0., dot(n, normalize(v + uSun.xyz))), 6.) * 1.6;
#endif
#ifdef SALT
  // Salt turns blue as soon as the light leaves it, long before it is dark.
  c *= mix(vec3(1.), vec3(.84, .97, 1.12), salt * (1. - sand) * smoothstep(0., .4, 1. - sun / uSun.y));
  c *= mix(vec3(1.), vec3(.30, .44, .53), b.line * .8);
  // Hot air over the far shore mirrors the sky: the lake that is not there.
  float heat = salt * (1. - sand) * smoothstep(.062, .022, v.y) * (.72 + .28 * sin(vPos.x * .31 + uCam.w * 1.3) * sin(vPos.z * .23 - uCam.w * .9 + vPos.x * .07));
  c = mix(c, sky(vec3(-v.x, .16 + v.y, -v.z)), heat * .8);
#endif
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

// Marches from each texel towards the sun and stores how much of it is visible.
const SHADE_VS = `layout(location = 0) in vec2 aGrid; out vec2 vUV;
void main() { vUV = aGrid; gl_Position = vec4(aGrid * 2. - 1., 0., 1.); }`;
const SHADE_FS = `precision highp float; precision highp sampler2D;
uniform sampler2D tRelief; uniform vec3 uDir; uniform float uSoft;
in vec2 vUV; out vec4 color;
void main() {
  float h = texture(tRelief, vUV).r + .35, open = 1., t = 3.;
  float flatLen = max(1e-3, length(uDir.xz));
  vec2 step_ = vec2(uDir.x / 1024., -uDir.z / 2048.) / flatLen; float rise = uDir.y / flatLen;
  for (int i = 0; i < 40; i++) {
    float over = h + rise * t - texture(tRelief, vUV + step_ * t).r;
    open = min(open, .5 + over / (uSoft * t + .6));
    if (open <= 0.) break;
    t *= 1.145; t += .9;
  }
  color = vec4(smoothstep(0., 1., open));
}`;

/** The texels of the map are two metres wide. Without this their corners would show along every shadow. */
const SMOOTH_FS = `precision highp float; precision highp sampler2D;
uniform sampler2D tRaw; in vec2 vUV; out vec4 color;
void main() {
  vec2 e = vec2(1.1 / ${LX}., 1.1 / ${LZ}.);
  color = vec4((texture(tRaw, vUV).r * 2. + texture(tRaw, vUV + e).r + texture(tRaw, vUV - e).r + texture(tRaw, vUV + vec2(e.x, -e.y)).r + texture(tRaw, vUV + vec2(-e.x, e.y)).r) / 6.);
}`;
const STRIPS = 16;

export class Terrain {
  private faces = new Map<string, Program>();
  private last: Program | null = null;
  private shader: Program;
  private smoother: Program;
  private vao: WebGLVertexArrayObject;
  private quad: WebGLVertexArrayObject;
  private nodes = new Float32Array(4 * 1400);
  private nodeBuffer: WebGLBuffer;
  private target: WebGLFramebuffer;
  private raw: WebGLFramebuffer;
  private bounds: { lo: Float32Array; hi: Float32Array; w: number; h: number }[] = [];
  private count = 0;
  /** Direction of the light each strip of the shadow map was drawn for, and the far one that was drawn last. */
  private drawn: V3[] = Array.from({ length: STRIPS }, () => [9, 9, 9]);
  private turn = 0;
  /** How far each level of detail reaches, in patch sizes. */
  reach = 7;
  /** Scenes that draw the land twice, for a reflection, ask for less of it. */
  detail = 1;
  /** Soft light around the tents of the camp and the screen of a laptop. */
  pool = new Float32Array(20);
  gleam = new Float32Array(15);
  /** Dents pressed into the ground; a scene that has some hands them over and calls `press`. */
  pits = new Pits();
  private dents: WebGLBuffer;
  /** Corner and scale of the map with the shadows of the balls. */
  map = new Float32Array(4);

  /** Heights and slopes. They take a while to unpack; until then there is only air. */
  private data!: Field;
  constructor(private gl: GL) {
    this.shader = program(gl, SHADE_VS, SHADE_FS, "shade");
    this.smoother = program(gl, SHADE_VS, SMOOTH_FS, "smooth shade");
    texture(gl, "tScree", [gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE], 1, 1, new Uint8Array([128, 128, 128, 128]));
    [this.raw, this.target] = (["tRaw", "tShade"] as const).map((unit) => {
      const map = texture(gl, unit, [gl.R8, gl.RED, gl.UNSIGNED_BYTE], LX, LZ, null, { wrap: gl.MIRRORED_REPEAT }),
        target = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
      return target;
    });
    // Where there is no land there are no shadows.
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.dents = buffer(gl, this.pits.block.byteLength, gl.UNIFORM_BUFFER, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.dents);
    this.press();

    const grid: number[] = [],
      index: number[] = [];
    for (let j = 0; j <= CELLS; j++)
      for (let i = 0; i <= CELLS; i++) grid.push(i, j);
    for (let j = 0; j < CELLS; j++)
      for (let i = 0; i < CELLS; i++) {
        const a = j * (CELLS + 1) + i,
          b = a + CELLS + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(grid));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.nodeBuffer = buffer(gl, this.nodes.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    buffer(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  /** Here comes the land. */
  fill(data: Field) {
    const { gl } = this;
    this.data = data;
    texture(gl, "tHeight", [gl.R32F, gl.RED, gl.FLOAT], HX, HZ, data.height, { linear: false });
    texture(gl, "tRelief", [gl.R16F, gl.RED, gl.FLOAT], LX, LZ, data.relief, { wrap: gl.MIRRORED_REPEAT });
    texture(gl, "tNormal", [gl.RGB10_A2, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV], HX, HZ, data.normal, {
      mips: true,
      wrap: gl.MIRRORED_REPEAT,
      aniso: 4,
    });
    this.pyramid();
    spare(this.foresee());
  }

  /** The tile of broken stone arrives a moment after the first picture. */
  pave(tile: Uint8Array) {
    const gl = this.gl;
    texture(gl, "tScree", [gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE], TILE, TILE, tile, { mips: true, wrap: gl.REPEAT, aniso: 4 });
  }

  /** Lowest and highest ground per patch, for every level, to cull what the camera cannot see. */
  private pyramid() {
    let w = HX / FINEST,
      h = HZ / FINEST;
    let lo = new Float32Array(w * h).fill(1e9),
      hi = new Float32Array(w * h).fill(-1e9);
    const step = FINEST / 2;
    for (let j = 0; j < LZ; j++)
      for (let i = 0; i < LX; i++) {
        const o = floor(j / step) * w + floor(i / step),
          v = this.data.relief[j * LX + i];
        lo[o] = min(lo[o], v - 2);
        hi[o] = max(hi[o], v + 2);
      }
    this.bounds.push({ lo, hi, w, h });
    while (w > 1) {
      const a = this.bounds[this.bounds.length - 1];
      w /= 2;
      h /= 2;
      lo = new Float32Array(w * h).fill(1e9);
      hi = new Float32Array(w * h).fill(-1e9);
      for (let j = 0; j < a.h; j++)
        for (let i = 0; i < a.w; i++) {
          const o = (j >> 1) * w + (i >> 1);
          lo[o] = min(lo[o], a.lo[j * a.w + i]);
          hi[o] = max(hi[o], a.hi[j * a.w + i]);
        }
      this.bounds.push({ lo, hi, w, h });
    }
  }

  /** Ground height in metres, the same interpolation the vertex shader uses. */
  height(x: number, z: number) {
    const u = x + EAST - 0.5,
      v = NORTH - 0.5 - z,
      i = floor(u),
      j = floor(v),
      f = u - i,
      g = v - j,
      h = this.data.height;
    const a = fold(j, HZ) * HX,
      b = fold(j + 1, HZ) * HX,
      c = fold(i, HX),
      d = fold(i + 1, HX);
    return (
      (h[a + c] * (1 - f) + h[a + d] * f) * (1 - g) + (h[b + c] * (1 - f) + h[b + d] * f) * g +
      (this.pits.near(x, z) ? this.pits.sample(x, z) : 0)
    );
  }
  /** Shows the dents to the shaders after they have moved. */
  press() {
    const gl = this.gl;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.dents);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.pits.block);
  }
  normal(x: number, z: number, e = 0.6): V3 {
    return norm([
      this.height(x - e, z) - this.height(x + e, z),
      2 * e,
      this.height(x, z - e) - this.height(x, z + e),
    ]);
  }

  /** Heaps more ground onto a small area, once, before the first picture. `by` gives metres. */
  raise(x0: number, z0: number, x1: number, z1: number, by: (x: number, z: number) => number) {
    const { gl } = this,
      { height, normal } = this.data,
      i0 = floor(x0 + EAST),
      j0 = floor(NORTH - z1),
      w = floor(x1 - x0),
      h = floor(z1 - z0),
      part = <T extends Float32Array | Uint32Array>(from: T, to: T) => {
        for (let j = 0; j < h; j++) to.set(from.subarray((j0 + j) * HX + i0, (j0 + j) * HX + i0 + w), j * w);
        return to;
      };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) height[(j0 + j) * HX + i0 + i] += by(i0 + i + 0.5 - EAST, NORTH - 0.5 - j0 - j);
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        const o = (j0 + j) * HX + i0 + i,
          [x, , z] = norm([height[o - 1] - height[o + 1], 2, height[o + HX] - height[o - HX]]),
          ten = (v: number) => floor((v * 0.5 + 0.5) * 1022.5) & 1023;
        normal[o] = ((normal[o] & 0xfff00000) | (ten(z) << 10) | ten(x)) >>> 0;
      }
    gl.activeTexture(gl.TEXTURE0 + UNITS.tHeight);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, w, h, gl.RED, gl.FLOAT, part(height, new Float32Array(w * h)));
    gl.activeTexture(gl.TEXTURE0 + UNITS.tNormal);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, w, h, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, part(normal, new Uint32Array(w * h)));
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** Something tall that is not terrain but throws its shadow on it: a box from (x0, z0) to (x1, z1) up to `top`. */
  block(x0: number, z0: number, x1: number, z1: number, top: number) {
    const { gl } = this,
      i = floor((x0 + EAST) / 2),
      j = floor((NORTH - z1) / 2),
      w = max(1, floor((x1 + EAST) / 2) - i),
      h = max(1, floor((NORTH - z0) / 2) - j);
    gl.activeTexture(gl.TEXTURE0 + UNITS.tRelief);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i, j, w, h, gl.RED, gl.FLOAT, new Float32Array(w * h).fill(top));
  }

  /** Chooses patches: fine near the camera, coarse far away, none outside the picture. */
  select(eye: V3, vp: M4, reach = this.reach) {
    const planes: number[][] = [];
    for (let k = 0; k < 5; k++) {
      const s = k & 1 ? -1 : 1,
        r = k >> 1;
      planes.push([0, 1, 2, 3].map((c) => vp[c * 4 + 3] + s * vp[c * 4 + r]));
    }
    this.count = 0;
    const visit = (x: number, z: number, level: number) => {
      const size = FINEST << level,
        b = this.bounds[min(level, this.bounds.length - 1)];
      // Node corner (x, z) is its smallest corner; rows of the map count from the north.
      const i = floor((x + EAST) / size),
        j = floor((NORTH - z - size) / size);
      const inside = level < this.bounds.length && i >= 0 && j >= 0 && i < b.w && j < b.h,
        lo = inside ? b.lo[j * b.w + i] - 14 : -12,
        hi = inside ? b.hi[j * b.w + i] : 385;
      for (const [a, bb, c, d] of planes)
        if (
          a * (a > 0 ? x + size + 0.5 : x) + bb * (bb > 0 ? hi : lo) + c * (c > 0 ? z + size + 0.5 : z) + d < 0
        )
          return;
      const dx = max(x - eye[0], 0, eye[0] - x - size),
        dy = max(lo - eye[1], 0, eye[1] - hi),
        dz = max(z - eye[2], 0, eye[2] - z - size),
        dist = sqrt(dx * dx + dy * dy + dz * dz);
      // Round pits need a fine mesh from any distance they are looked at.
      const fine = dist < 195 && this.pits.touches(x, z, size);
      if (level > 0 && (fine || dist < size * 0.5 * reach)) {
        const h = size / 2;
        // Near children first, so hidden ground behind them is rejected early.
        const flipX = eye[0] > x + h ? 1 : 0,
          flipZ = eye[2] > z + h ? 1 : 0;
        for (let q = 0; q < 4; q++)
          visit(x + ((q & 1) ^ flipX) * h, z + ((q >> 1) ^ flipZ) * h, level - 1);
        return;
      }
      if (this.count >= 1400) return;
      this.nodes.set([x, z, size / CELLS, fine ? 1e6 : size * reach], this.count++ * 4);
    };
    const root = FINEST << (LEVELS - 1),
      rx = floor((eye[0] + EAST) / root - 0.5) * root - EAST,
      rz = floor((eye[2] - NORTH) / root - 0.5) * root + NORTH;
    // The far end of the valley closes the view from the first step on, instead of rising out of nothing half way.
    for (let z = rz + root; z >= NORTH - 2 * root; z -= root) for (let i = 0; i < 2; i++) visit(rx + i * root, z, LEVELS - 1);
  }

  /**
   * Recomputes the shadows of the land. While the sun moves, the strips around the reader follow it in every
   * frame and those far away one at a time, so nothing near ever jerks. The whole map only when asked.
   */
  shade(sun: V3, softness: number, eye: V3, all = false) {
    const { gl, drawn } = this,
      stale = (k: number) => abs(sun[0] - drawn[k][0]) + abs(sun[1] - drawn[k][1]) + abs(sun[2] - drawn[k][2]) > 0.002,
      here = ((NORTH - eye[2]) / (2 * LZ)) * STRIPS - 0.5,
      list: number[] = [];
    for (let k = 0; k < STRIPS; k++) if (all || (abs(k - here) < 3.4 && stale(k))) list.push(k);
    if (!all)
      for (let i = 1; i <= STRIPS; i++) {
        const k = (this.turn + i) % STRIPS;
        if (!stale(k) || list.includes(k)) continue;
        list.push(k);
        this.turn = k;
        break;
      }
    if (!list.length) return;
    gl.viewport(0, 0, LX, LZ);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.bindVertexArray(this.quad);
    this.shader.use();
    gl.uniform3fv(this.shader.u("uDir"), sun);
    gl.uniform1f(this.shader.u("uSoft"), softness);
    // First the bare map, then the same strips once more with its grid smoothed away.
    for (const target of [this.raw, this.target]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      if (target === this.target) this.smoother.use();
      for (const k of list) {
        gl.scissor(0, (LZ / STRIPS) * k, LX, LZ / STRIPS);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        drawn[k] = sun;
      }
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Starts to compile a face, or finds it. */
  private face(...faces: Face[]) {
    const key = faces.join();
    let p = this.faces.get(key);
    if (!p) this.faces.set(key, (p = program(this.gl, VS, surface(...faces), `terrain ${key}`)));
    return p;
  }
  /** What the ground looks like from a place, with everything that is going on there. */
  private pick(eye: V3, mirrored: boolean) {
    const camp = this.pool[3] > 0;
    if (mirrored) return camp ? this.face("CAMP", "MIRRORED") : this.face("MIRRORED");
    if (this.pits.field[3] > 0) return eye[2] > -700 ? this.face("ROCK", "SALT") : this.face("SALT");
    if (camp) return this.face("SAND", "CAMP");
    return eye[2] > -790 ? this.face("ROCK") : this.face("SAND");
  }
  /** Compiles whatever the way down will need, so that no place makes the reader wait. */
  private *foresee(): Job {
    for (const faces of [["ROCK"], ["ROCK", "SALT"], ["SALT"], ["SAND"], ["SAND", "CAMP"], ["CAMP", "MIRRORED"]] as Face[][]) {
      this.face(...faces);
      yield;
    }
  }

  draw(eye: V3, mirrored = false) {
    const gl = this.gl;
    let p = this.pick(eye, mirrored);
    // If a driver turns a face down, the one that can do everything takes over, and after it the plainest.
    const others = [() => this.face("ROCK", "SALT", "SAND", "CAMP"), () => this.face("ROCK")];
    while (p.ready() && p.refused()) {
      const next = others.shift();
      if (!next) throw Error("No face for the ground");
      p = next();
    }
    // A face that is still being compiled is stood in for by the one before.
    if (!p.ready() && this.last && !mirrored) p = this.last;
    if (!mirrored) this.last = p;
    p.use();
    gl.uniform4fv(p.u("uPool"), this.pool);
    gl.uniform3fv(p.u("uGleam"), this.gleam);
    gl.uniform4fv(p.u("uMap"), this.map);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nodeBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.nodes, 0, this.count * 4);
    gl.drawElementsInstanced(gl.TRIANGLES, CELLS * CELLS * 6, gl.UNSIGNED_SHORT, 0, this.count);
  }
  get triangles() {
    return this.count * CELLS * CELLS * 2;
  }
  /** The lights on the far shore are set by the first update. Prepare both
   * views of that shore before the first draw, including its reflection. */
  ready(eye: V3) {
    const faces = eye[2] < CAMP[2] ? [this.face("SAND", "CAMP"), this.face("CAMP", "MIRRORED")] : [this.pick(eye, false)];
    return [...faces, this.shader, this.smoother].map((p) => p.ready()).every(Boolean);
  }
}
