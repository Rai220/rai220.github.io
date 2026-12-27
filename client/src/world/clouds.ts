import atlas from "./clouds.json";
import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, SKY } from "./glsl";
import { hypot, type V3 } from "./math";
import { sheet } from "./sheet";

/**
 * Cumulus as real volumes: scripts baked each shape once with light arriving from the
 * right (red), from above (green) and from the left (blue). Any sun can be mixed from
 * those three, so a cloud costs one texture lookup. Distant peaks are baked the same way:
 * from dark crevice to skylit snow in red, sunlight in green.
 */
export interface Puff {
  /** Centre of the base. */
  at: V3;
  width: number;
  height: number;
  /** 0 bank, 1 tower, 2 rolling swell, 3 long back, 4 small lobes, 5 veil; peaks: 6 range, 7 massif, 8 horn, 9 flank, 10 cliff, 11 wood */
  kind: number;
  flip?: boolean;
  alpha?: number;
  /** Metres per second to the right. */
  drift?: number;
  /** How well the sun finds it, 1 by default. For peaks: how far the air has taken them, 0 to 1. */
  sun?: number;
  /** Peaks only: 1 keeps them dark, for woods and bare rock close by. */
  dark?: number;
}
/** Something between the clouds and the sun: left, right, bottom, top and how much of it is solid. */
export interface Screen {
  z: number;
  box: [number, number, number, number];
  solid: number;
}

const KINDS = atlas.tiles.length,
  /** Seconds a cloud drifts before it dissolves and returns to where it started. */
  LIFE = 900;

const VS = `${FRAME}${SKY}
layout(location = 0) in vec4 aAt;    // centre of the base, width
layout(location = 1) in vec4 aShape; // height, tile, flip, alpha
layout(location = 2) in vec4 aMove;  // drift, seed, sun, dark
uniform vec4 uGroup;                 // offset, opacity
uniform vec4 uTile[${KINDS}], uHull[${KINDS * 4}];
uniform vec4 uCalm;                  // quiet part of the picture behind text: centre, 1 / radius
uniform vec2 uCalmK;                 // its strength, and 1 for a fixed bank
uniform vec4 uBlock[2]; uniform vec4 uBlockZ; // what stands before the sun: box; depth, depth, solidity, solidity
// At sunrise: colours of its own shade, of edges with the sun behind, of shoulders under the sky, and the share of each.
// By day: shaded and sunlit cloud, the air in front; light from the right, from the left, from above, share of the air.
out vec2 vUV; out vec3 vBody, vRim, vTop; out vec4 vMix; out float vAlpha; flat out vec3 vTint;
float blocked(vec3 p, vec4 box, float z, float solid) {
  float k = (z - p.z) / min(uDisc.z, -.05);
  if (solid <= 0. || k <= 0.) return 1.;
  vec2 q = p.xy + uDisc.xy * k; float soft = k * .06 + 6.;
  vec2 side = smoothstep(box.xz - soft, box.xz + soft, q) * smoothstep(box.yw + soft, box.yw - soft, q);
  return 1. - solid * side.x * side.y;
}
void main() {
  int kind = int(aShape.y), corner = kind * 8 + gl_VertexID;
  vec4 pair = uHull[corner >> 1]; vec2 q = (corner & 1) == 0 ? pair.xy : pair.zw;
  vec3 base = aAt.xyz + uGroup.xyz;
  // Drift is so slow that a cloud can dissolve and start again without anyone noticing.
  float age = fract(uCam.w / ${LIFE}. + aMove.y), whole = aMove.x == 0. ? 1. : smoothstep(0., .07, age) * smoothstep(1., .93, age);
  base.x += aMove.x * (age - .5) * ${LIFE}.;
  vec3 to = base - uCam.xyz; float d = length(to);
  // Its bearing decides which flank the sun finds. Free cards turn that way too; those of a fixed bank stand
  // parallel to the lens, so none cuts into its neighbours or into the letters behind it.
  vec3 bearing = vec3(-to.z, 0., to.x) / max(length(to.xz), .001);
  vec3 side = normalize(mix(bearing, vec3(-uVP[2][3], 0., uVP[0][3]), uCalmK.y));
  vec3 up = mix(vec3(0., 1., 0.), normalize(cross(side, to)), uCalmK.y);
  float peak = step(6., aShape.y), breathe = 1. + (1. - peak) * .025 * sin(uCam.w * .21 + aMove.y * 40.);
  vec3 p = base + side * (q.x - .5) * aAt.w * aShape.z + up * q.y * aShape.x * breathe;
  vUV = uTile[kind].xy + q * uTile[kind].zw;
  gl_Position = uVP * vec4(p, 1.);
  vTint = veilTint();

  vec3 v = normalize(p - uCam.xyz), sun = normalize(vec3(uSun.x, 0., uSun.z));
  // Air in front of it, and the white of the cloud the camera itself is in.
  float hazy = clamp(hazeAmount(p, v, d) * .85, 0., 1.), right = dot(sun, bearing);
  // Seen from below, clouds melt into the ceiling they hang from.
  float white = uCam.y > uRes.z ? clouded(p.y, d) * (uStage.y > .5 ? 1. : .8) : uFog.w * smoothstep(-22., 12., p.y - uRes.z);
  vec3 air = sky(vec3(v.x, max(v.y, 0.) * .6 + .004, v.z)), fog = inside(v);
  if (uStage.y > .5) {
    float az = (turn(v) - .5) * 6.2831853, low = max(0., -v.y / max(length(v.xz), .05));
    vBody = vapour(v, d); vRim = vapourRim(v, d); vTop = vapourTop(v, d);
    if (peak < .5) {
      vec2 c = (gl_Position.xy / gl_Position.w - uCalm.xy) * uCalm.zw;
      float calm = uCalmK.x * smoothstep(1., .25, length(c)) * step(0., gl_Position.w);
      // The road of light below the sun, and the glare around it.
      float road = az / (.055 + .30 * low); road = exp(-road * road) * step(0., uDisc.y);
      float glare = exp(-7. * sqrt(max(0., 2. - 2. * dot(v, uDisc.xyz))));
      // Low sunlight only reaches the crest. The underside catches cool light from the valley.
      float crest = smoothstep(.12, .86, q.y), near = 1. - smoothstep(330., 2100., d);
      vec3 blue = mix(vec3(1.), vec3(.40, .59, .83), near * (1. - crest * .91));
      vBody = mix(vBody * blue * (1. - .34 * calm), vRim, .48 * glare + road * .12);
      vTop = mix(vTop * blue * (1. - .34 * calm), vRim, max(glare * .55, road * .25));
      vRim = mix(vRim, vec3(1., .86, .55), road * .5) * vec3(1.15, 1.04, .93);
      // Which flank faces the light, and how directly the light comes through from behind.
      float k = clamp(right * 3.2, -1., 1.) * aShape.z, through = (.5 + .55 * exp(-abs(az) * 3.6) + .85 * road) * (1. - .75 * calm) * aMove.z;
      through *= mix(.3, 1., blocked(p, uBlock[0], uBlockZ.x, uBlockZ.z) * blocked(p, uBlock[1], uBlockZ.y, uBlockZ.w)) * uStage.z * (.95 + .95 * crest);
      vMix = vec4((.5 + .5 * k) * through, (.5 - .5 * k) * through, .6 * (1. - .62 * calm), 0.);
    } else {
      vec3 deep = shown(deepShade(v)), far = mix(vapourTop(v, d * 1.1), vRim, .16);
      vBody = mix(mix(mix(deep, softShade(v), .55), vBody, .32 + aMove.z * .6), deep * .62, aMove.w);
      vTop = mix(vRim, far, aMove.z); vRim = mix(vapourTop(v, d * .62), far, aMove.z); vBody = mix(vBody, far, aMove.z);
      hazy = max(hazy, .31 * (1. - smoothstep(.05, .64, q.y)));
      vMix = vec4(1., .9 * (1. - aMove.z) * (1. - white), uStage.z, 1.);
    }
    // All three colours pass through the same air. Interpolate the two
    // differences directly, saving the subtractions on every overlapping puff.
    float clear = (1. - hazy) * (1. - white);
    vRim = (vRim - vBody) * clear; vTop = (vTop - vBody) * clear;
    vBody = mix(vBody, shown(air), hazy); fog = shown(fog);
  } else {
    vBody = cloudDim(v); vRim = cloudLit(v); vTop = air;
    float k = clamp(right * 1.6, -1., 1.) * aShape.z, through = .62 + .75 * pow(max(0., dot(v, uDisc.xyz)), 9.);
    vMix = vec4((.5 + .5 * k) * through, (.5 - .5 * k) * through, .5 + .3 * uSun.y, hazy);
    vRim = mix(vRim, fog, white); vTop = mix(vTop, fog, white);
  }
  vBody = mix(vBody, fog, white);
  // Thin out what comes close enough to brush the lens, and what has drowned in the white.
  vAlpha = aShape.w * uGroup.w * whole * smoothstep(6., 60., d) * (1. - smoothstep(.7, 1., white));
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tCloud;
in vec2 vUV; in vec3 vBody, vRim, vTop; in vec4 vMix; in float vAlpha; flat in vec3 vTint; out vec4 color;
void main() {
  vec4 a = texture(tCloud, vUV);
  if (uStage.y > .5) {
    // The first channel of a peak is folded: below the middle it is darker than the rock, above it sees the sky.
    float low = max(0., a.a - a.r * 2.) * vMix.w, high = mix(a.r, max(0., a.r * 2. - a.a), vMix.w);
    vec3 c = vBody * (a.a - low * vMix.y) + vRim * (high * vMix.x + a.b * vMix.y) + vTop * a.g * vMix.z;
    c = first(mix(c, vTint * a.a, veiled())) + (grain(gl_FragCoord.xy) - .5) / 180. * a.a;
    // Only the near ridges touch the bottom of the atlas. Lose their feet
    // in the mist even when the drifting banks leave a gap.
    color = vec4(c, a.a) * (vAlpha * smoothstep(.008, .072, vUV.y));
  } else {
    vec3 l = a.rgb / max(a.a, .004);
    vec3 c = vBody + (vRim - vBody) * (min(1., l.r * vMix.x + l.b * vMix.y) + (1. - vMix.x * l.r) * .42 * l.g * vMix.z);
    color = vec4(finish(mix(c, vTop, vMix.w)), 1.) * a.a * vAlpha;
  }
}`;

export class Clouds {
  private program: Program;
  private loaded = false;
  /** Their picture did not come: the sky stays clear. */
  private lost = false;
  /** Part of the picture where clouds keep quiet behind text: centre and 1 / radius in clip space, strength. */
  calm: [number, number, number, number, number] = [0, 0, 1, 1, 0];
  /** Up to two things that keep the sun from the clouds in front of them. */
  screens: Screen[] = [];
  constructor(
    private gl: GL,
    url: string,
  ) {
    this.program = program(gl, VS, FS, "clouds");
    // Sky light and coverage in full, both sides at half the size.
    const at = (y: number, h: number, x = 0, w = 1) => [x, y / 2.5, w, h / 2.5] as const;
    sheet(gl, "tCloud", url, atlas.size, [at(2, 0.5, 0, 0.5), at(0, 1), at(2, 0.5, 0.5, 0.5), at(1, 1)], { cut: true }).then(
      () => (this.loaded = true),
      () => (this.lost = true),
    );
  }
  /** With `fixed` the order is settled once, for cameras that only ever look down the valley. `seed` deals out how far each cloud has drifted. */
  bank(puffs: Puff[], fixed = false, seed = 0.13) {
    return new Bank(this.gl, puffs, fixed, seed);
  }
  draw(bank: Bank, eye: V3, opacity: number, offset: V3 = [0, 0, 0]) {
    if (!this.loaded || opacity <= 0.003) return;
    const gl = this.gl,
      p = this.program.use(),
      [a, b] = this.screens,
      none = [0, 0, 0, 0];
    gl.uniform4f(p.u("uGroup"), offset[0], offset[1], offset[2], opacity);
    gl.uniform4fv(p.u("uTile"), TILES);
    gl.uniform4fv(p.u("uHull"), HULLS);
    gl.uniform4f(p.u("uCalm"), this.calm[0], this.calm[1], this.calm[2], this.calm[3]);
    gl.uniform2f(p.u("uCalmK"), this.calm[4], bank.fixed ? 1 : 0);
    gl.uniform4fv(p.u("uBlock"), [...(a?.box ?? none), ...(b?.box ?? none)]);
    gl.uniform4f(p.u("uBlockZ"), a?.z ?? 0, b?.z ?? 0, a?.solid ?? 0, b?.solid ?? 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    bank.draw([eye[0] - offset[0], eye[1] - offset[1], eye[2] - offset[2]]);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  ready = () => (this.loaded || this.lost) && this.program.ready();
}

const TILES = new Float32Array(atlas.tiles.flat()),
  /** Eight points around what a tile really covers: far fewer pixels to blend than a rectangle. */
  HULLS = new Float32Array(atlas.hulls.flat(2)),
  FLOATS = 12;

export class Bank {
  private vao: WebGLVertexArrayObject;
  private data: Float32Array;
  private sorted: Float32Array;
  private store: WebGLBuffer;
  private order: number[];
  private last: V3 = [1e9, 0, 0];
  constructor(
    private gl: GL,
    puffs: Puff[],
    readonly fixed: boolean,
    seed: number,
  ) {
    // Seeds go by the order of the list, so whatever is added at its end leaves the rest of the sky as it was.
    const rows = puffs.map((p) => {
      seed = (seed * 7.31 + 0.377) % 1;
      return [...p.at, p.width, p.height, p.kind, p.flip ? -1 : 1, p.alpha ?? 1, p.drift ?? 0, seed, p.sun ?? 1, p.dark ?? 0];
    });
    if (fixed) rows.sort((a, b) => a[2] - b[2]);
    this.data = new Float32Array(rows.flat());
    this.sorted = fixed ? this.data : new Float32Array(this.data.length);
    this.order = fixed ? [] : puffs.map((_, i) => i);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.store = buffer(gl, this.data, gl.ARRAY_BUFFER, fixed ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
    for (const at of [0, 1, 2]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, FLOATS * 4, at * 16);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
  }
  draw(eye: V3) {
    const gl = this.gl,
      d = this.data;
    // Back to front, refreshed only when the camera has really moved.
    if (!this.fixed && hypot(eye[0] - this.last[0], eye[1] - this.last[1], eye[2] - this.last[2]) > 1.5) {
      this.last = [...eye];
      const far = this.order.map((_, i) => (d[i * FLOATS] - eye[0]) ** 2 + (d[i * FLOATS + 2] - eye[2]) ** 2);
      this.order.sort((a, b) => far[b] - far[a]);
      this.order.forEach((k, i) => this.sorted.set(d.subarray(k * FLOATS, (k + 1) * FLOATS), i * FLOATS));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sorted);
    }
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_FAN, 0, 8, d.length / FLOATS);
  }
}
