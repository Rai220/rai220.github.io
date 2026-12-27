import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, SKY } from "./glsl";
import glyphs from "./letters.json";
import { clamp, cos, hypot, max, min, PI, sqrt, type V3 } from "./math";

type Glyph = [advance: number, outlines: number[][], faces: number[]];
export type Cut = keyof typeof glyphs;

const PLACE = `
uniform vec4 uRow[2];   // centre x, foot, z, width of one unit
uniform vec4 uSize[2];  // height, depth, facing: -1 turns the name round, mist at the foot
uniform float uRise;
vec3 place(vec3 p, vec2 info) {
  int r = int(info.x); vec4 size = uSize[r];
  // One letter after another breaks through the cloud and settles.
  float t = clamp(uRise * 2.1 - info.y * .07 - (1. - info.x) * .3, 0., 1.); t = 1. - pow(1. - t, 3.);
  return uRow[r].xyz + vec3(p.x * uRow[r].w * size.z, (p.y - (1. - t) * 1.12) * size.x, p.z * size.y * size.z);
}`;
const VS = `${FRAME}${SKY}${PLACE}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aInfo; // row, letter
uniform float uEcho[20]; flat out float vEcho;
out vec3 vPos, vNormal, vShade, vSoft, vRim, vMist, vGlow; out vec4 vFoot; flat out vec3 vTint;
void main() {
  int r = int(aInfo.x);
  vec4 size = uSize[r];
  vEcho = uEcho[r * 10 + int(aInfo.y)];
  vPos = place(aPos, aInfo);
  vNormal = normalize(aNormal / vec3(uRow[r].w, size.x, size.y)); vNormal.xz *= size.z;
  vec3 v = normalize(vPos - uCam.xyz); float d = distance(vPos, uCam.xyz), white = clouded(vPos.y, d);
  // Height above the foot, mist, metres in one unit, and how much of the stone the white leaves to see.
  vFoot = vec4((vPos.y - uRow[r].y) / size.x, size.w, uRow[r].w, 1. - white);
  vec3 deep = shown(deepShade(v));
  // The far name has more air in front of it.
  vSoft = softShade(v); vShade = (.95 - .085 * uStage.y) * mix(deep, vSoft, .47 * smoothstep(1700., 2600., abs(vPos.z - uCam.z)));
  vRim = vapourRim(v, d); vMist = vapourRim(v, 2400.);
  // At night the cloud below is the brightest thing around and lights the faces from their feet up.
  float night = smoothstep(.5, 1., uDown.w);
  vGlow = night > 0. ? shown(cloudLit(v) * (3.1 - 1.1 * smoothstep(0., 1.05, vFoot.x))) : vec3(0.);
  // Down in the valley the haze lies between us and the name.
  float hazy = hazeAmount(vPos, v, d) * (1. - uStage.y);
  if (hazy > 0.) { vec3 air = shown(sky(vec3(v.x, max(v.y, 0.) * .6 + .004, v.z))); vShade = mix(vShade, air, hazy); vSoft = mix(vSoft, air, hazy); vRim = mix(vRim, air, hazy); vMist = mix(vMist, air, hazy); vGlow = mix(vGlow, air, hazy); }
  if (white > 0.) { vec3 fog = shown(inside(v)); vShade = mix(vShade, fog, white); vSoft = mix(vSoft, fog, white); vRim = mix(vRim, fog, white); vMist = mix(vMist, fog, white); vGlow = mix(vGlow, fog, white); }
  vTint = veilTint();
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tNoise;
flat in float vEcho;
in vec3 vPos, vNormal, vShade, vSoft, vRim, vMist, vGlow; in vec4 vFoot; flat in vec3 vTint; out vec4 color;
void main() {
  // What has not come up through the cloud yet is still inside it.
  if (vFoot.x < -.004 || vPos.y < uRes.w) discard;
  vec3 n = normalize(vNormal), v = normalize(vPos - uCam.xyz);
  float face = smoothstep(.9, .99, abs(n.z)), chamfer = smoothstep(.3, .72, abs(n.z)) * (1. - face), unit = vFoot.z;
  // Bedding planes run level through the whole name; rain has drawn streaks across them.
  vec2 q = mix(vPos.zy, vPos.xy, face) / unit;
  vec4 beds = texture(tNoise, q * vec2(.11, .78)), fine = texture(tNoise, q * vec2(.22, 2.6) + .37), rain = texture(tNoise, vPos.xy / unit * vec2(.46, .065) + .31),
    pits = texture(tNoise, vPos.xy / unit * vec2(.86, 1.));
  float strata = (beds.r - .5) * 1.1 + (fine.a - .5) * .8, soft = beds.a - .5;
  float seam = smoothstep(.57, .61, fine.r) * (1. - smoothstep(.61, .70, fine.r));
  // The side in shade is deep and saturated, and opens up towards the mist at its foot.
  vec3 c = mix(vShade, vSoft, smoothstep(1.05, 0., vFoot.x) * .66 + soft * .3);
  c *= 1. + (strata * .24 + (rain.r - .5) * .22 + (pits.a - .5) * .12 - seam * .10) * vFoot.w;
  // Flanks and chamfers turned to the sun. At dawn it hangs just behind the name.
  vec3 sun = mix(uSun.xyz, normalize(uCam.xyz + uDisc.xyz * 4600. - vPos), uStage.y);
  float lit = smoothstep(-.02, .42, dot(n, sun)) * (1. - face) * (1. - chamfer);
  c = mix(c, vRim, lit * clamp(.92 + strata * .5, 0., 1.) * uStage.z);
  vec2 towards = normalize(uDisc.xy / max(-uDisc.z, .2) - v.xy / max(-v.z, .2) + 1e-4);
  float edge = mix(smoothstep(-.1, .55, dot(n, normalize(uSun.xyz + vec3(0., .55, 0.)))), smoothstep(-.35, .9, dot(normalize(n.xy + 1e-4), towards)), uStage.y);
  c = mix(c, vRim, chamfer * edge * .85 * uStage.z);
  c = mix(c, vGlow * (1. + strata * .12), smoothstep(.5, 1., uDown.w) * (face * .9 + chamfer * .4));
  float mist = exp(-max(vFoot.x + soft * .28 + strata * .05, 0.) * vFoot.y);
  c = mix(c, vMist, clamp(mist * .92 + .04, 0., 1.));
  // Light spills round the edges of whatever stands before the sun.
  float glare = exp(-13. * sqrt(max(0., 2. - 2. * dot(v, uDisc.xyz)))) * .5 * uStage.z * vFoot.w;
  c = 1. - (1. - c) * (1. - vec3(1., .80, .50) * glare);
  // A note travels up through the rock and catches the bevel.
  if (vEcho > 0.) {
    float wave = 1. - smoothstep(.0, .46, abs(vFoot.x + strata * .08 - 1.5 * (1. - vEcho)));
    c = mix(c, vec3(1., .86, .56), vEcho * (.25 + .47 * wave + .26 * chamfer));
  }
  color = vec4(paint(c, vTint), 1.);
}`;
/** Black silhouettes on the picture plane of one fixed eye, for the light that finds its way between the letters. */
const MASK_VS = `precision highp float; precision highp int;${PLACE}
layout(location = 0) in vec3 aPos; layout(location = 2) in vec2 aInfo;
uniform vec3 uEye; uniform vec4 uBox; // centre and half size on the plane
void main() {
  vec3 p = place(aPos, aInfo) - uEye;
  gl_Position = vec4((p.xy / -p.z - uBox.xy) / uBox.zw, 0., 1.);
}`;
const MASK_FS = `precision mediump float; out vec4 color; void main() { color = vec4(0., 0., 0., 1.); }`;

/** The name as two rows of monoliths, extruded from the display typeface. */
export class Letters {
  private program: Program;
  private mask: Program;
  private vao: WebGLVertexArrayObject | null = null;
  private stores: WebGLBuffer[] = [];
  private count = 0;
  private key = "";
  row = new Float32Array(8);
  size = new Float32Array(8);
  /** Row widths in cap heights. */
  widths = [1, 1];
  /** Width of the slanted edge round every face, in cap heights. */
  bevel = 0;
  /** Left and right edge of every letter along its row, in cap heights from the middle. */
  edges: [number, number][][] = [[], []];
  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "letters");
    this.mask = program(gl, MASK_VS, MASK_FS, "letter mask");
  }

  /** `track` is extra room between letters, in cap heights. */
  build(words: [string, string], cut: Cut, track = 0) {
    const key = cut + words.join() + track;
    if (key === this.key) return;
    this.key = key;
    const gl = this.gl,
      set = glyphs[cut] as unknown as Record<string, Glyph>,
      data: number[] = [],
      index: number[] = [],
      B = (this.bevel = cut === "wide" ? 0.024 : 0.018),
      D = 1;
    words.forEach((word, row) => {
      const total = [...word].reduce((s, c) => s + set[c][0] / 1000 + track, 0);
      this.widths[row] = total;
      this.edges[row] = [];
      let x = -total / 2;
      [...word].forEach((char, n) => {
        const [advance, outlines, faces] = set[char];
        const put = (px: number, py: number, pz: number, nx: number, ny: number, nz: number) =>
          data.push(x + px, py, pz, nx, ny, nz, row, n) / 8 - 1;
        const front: [number, number][] = [];
        let left = 9,
          right = -9;
        for (const o of outlines) {
          const m = o.length / 2,
            p = (i: number) => [o[((i + m) % m) * 2] / 1000, o[((i + m) % m) * 2 + 1] / 1000] as const,
            normal = (i: number) => {
              const [ax, ay] = p(i),
                [bx, by] = p(i + 1),
                l = hypot(bx - ax, by - ay) || 1;
              return [(by - ay) / l, (ax - bx) / l] as const;
            },
            // Round letters are drawn as short straight pieces: share the normal where two of them nearly line up.
            shared = (i: number, side: number) => {
              const a = normal(i),
                b = normal(i + side);
              if (a[0] * b[0] + a[1] * b[1] < cos((34 * PI) / 180)) return a;
              const l = hypot(a[0] + b[0], a[1] + b[1]);
              return [(a[0] + b[0]) / l, (a[1] + b[1]) / l] as const;
            };
          const inner = Array.from({ length: m }, (_, i) => {
            const a = normal(i - 1),
              b = normal(i),
              mx = a[0] + b[0],
              my = a[1] + b[1],
              k = min(2.2, 2 / max(0.25, mx * mx + my * my)) * B,
              q = p(i);
            left = min(left, q[0]);
            right = max(right, q[0]);
            return [q[0] - mx * k, q[1] - my * k] as [number, number];
          });
          front.push(...inner);
          const s = 1 / sqrt(2);
          for (let i = 0; i < m; i++) {
            const [ax, ay] = p(i),
              [bx, by] = p(i + 1),
              u = shared(i, -1),
              v = shared(i, 1),
              a = inner[i],
              b = inner[(i + 1) % m];
            const w = put(ax, ay, -B, u[0], u[1], 0);
            put(bx, by, -B, v[0], v[1], 0);
            put(bx, by, -D, v[0], v[1], 0);
            put(ax, ay, -D, u[0], u[1], 0);
            index.push(w, w + 2, w + 1, w, w + 3, w + 2);
            const c = put(a[0], a[1], 0, u[0] * s, u[1] * s, s);
            put(b[0], b[1], 0, v[0] * s, v[1] * s, s);
            put(bx, by, -B, v[0] * s, v[1] * s, s);
            put(ax, ay, -B, u[0] * s, u[1] * s, s);
            index.push(c, c + 2, c + 1, c, c + 3, c + 2);
          }
        }
        this.edges[row].push([x + left, x + right]);
        const base = data.length / 8;
        for (const [px, py] of front) put(px, py, 0, 0, 0, 1);
        for (let i = 0; i < faces.length; i += 3) {
          const [a, b, c] = [front[faces[i]], front[faces[i + 1]], front[faces[i + 2]]],
            turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          index.push(base + faces[i], base + faces[i + (turn > 0 ? 1 : 2)], base + faces[i + (turn > 0 ? 2 : 1)]);
        }
        x += advance / 1000 + track;
      });
    });
    if (this.vao) gl.deleteVertexArray(this.vao);
    this.stores.forEach((b) => gl.deleteBuffer(b));
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.stores = [buffer(gl, new Float32Array(data))];
    for (const [at, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 32, offset);
    }
    this.stores.push(buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER));
    gl.bindVertexArray(null);
    this.count = index.length;
  }
  /** Metres a letter still has to rise, the same curve as in the shader. */
  sunk(row: number, letter: number, rise: number) {
    const t = clamp(rise * 2.1 - letter * 0.07 - (1 - row) * 0.3);
    return (1 - t) ** 3 * 1.12 * this.size[row * 4];
  }
  echo = new Float32Array(20);
  draw(rise: number) {
    const p = this.program.use();
    this.gl.uniform1fv(p.u("uEcho[0]"), this.echo);
    this.submit(p, rise);
  }
  /** Draws only silhouettes into whatever is bound, as seen from `eye`. `box` is a centre and half size on the picture plane. */
  silhouette(eye: V3, box: [number, number, number, number]) {
    const gl = this.gl,
      p = this.mask.use();
    gl.uniform3fv(p.u("uEye"), eye);
    gl.uniform4fv(p.u("uBox"), box);
    this.submit(p, 1);
  }
  private submit(p: Program, rise: number) {
    if (!this.vao) return;
    const gl = this.gl;
    gl.uniform4fv(p.u("uRow"), this.row);
    gl.uniform4fv(p.u("uSize"), this.size);
    gl.uniform1f(p.u("uRise"), rise);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }
  ready = () => this.program.ready() && this.mask.ready();
}
