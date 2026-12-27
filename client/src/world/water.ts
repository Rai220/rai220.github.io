import type { Engine, View } from "./engine";
import { program, UNITS, type Program } from "./gl";
import { AIR, FRAME, LAND_UV } from "./glsl";
import { ceil, clamp, max, min, random, round } from "./math";

/** The lake lies inside this rectangle: x from, x to, z from, z to. Its level is 0. */
const LAKE = [-150, 262, -1795, -1556] as const,
  RINGS = 4;

const VS = `${FRAME}
out vec3 vPos;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vPos = vec3(mix(${LAKE[0]}., ${LAKE[1]}., q.x), 0., mix(${LAKE[3]}., ${LAKE[2]}., q.y));
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tMirror, tNoise, tRelief;
uniform vec4 uRing[${RINGS}]; // x, z, age, strength
uniform float uFocal;         // height of the picture per unit of slope
in vec3 vPos; out vec4 color;
/** Undoes the tone curve, so lights keep their strength when they are smeared. */
vec3 light(vec2 q) {
  vec3 y = pow(textureLod(tMirror, clamp(q, .002, .998), 0.).rgb, vec3(2.2)) * .985;
  vec3 a = 2.51 - 2.43 * y, b = .03 - .59 * y;
  return (sqrt(b * b + .56 * a * y) - b) / (2. * a * uUp.w);
}
void main() {
  vec2 p = vPos.xz;
  float deep = -texture(tRelief, landUV(p)).r;
  if (deep < -.02) discard;
  vec3 v = uCam.xyz - vPos; float dist = length(v); v /= dist;
  // Two slow swells and a finer shiver. Far away they average out into the smear below.
  float t = uCam.w;
  vec2 s = (texture(tNoise, p * .031 + t * vec2(.0021, .0013)).ra - .5) * .55
         + (texture(tNoise, p * .118 - t * vec2(.0042, -.0051)).ar - .5) * .34
         + (texture(tNoise, p * .47 + t * vec2(.011, .016)).ra - .5) * .2 * smoothstep(60., 6., dist);
  float far = smoothstep(18., 80., dist);
  s *= .03 * (1. - .62 * far);
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRing[i];
    if (r.w <= 0.) continue;
    vec2 d = p - r.xy; float l = length(d) + 1e-3, x = l - r.z * .62;
    s += d / l * r.w * sin(x * 9.) * exp(-x * x * 2.2);
  }
  // A tilted facet looks up along the line of sight, hardly at all to the side.
  vec2 ahead = -normalize(v.xz);
  float along = dot(s, ahead), across = dot(s, vec2(-ahead.y, ahead.x));
  // Things standing at the water's edge are mirrored sharply where they touch it.
  float open = smoothstep(0., 4.5, deep);
  vec2 q = gl_FragCoord.xy / uRes.xy;
  float up = 2. * uFocal * along * (.04 + .96 * open), spread = uFocal * (.0011 + .0111 * open);
  spread *= 1. + .5 * far;
  q += vec2(across * uFocal * v.y * 2., -up);
  // Five looks along a short upright line, shifted from row to row: what is left of the gaps looks like ripples.
  vec3 seen = vec3(0.); float slide = fract(gl_FragCoord.y * .618034) - .5;
  for (int i = 0; i < 5; i++) {
    float k = float(i) - 2. + slide;
    seen += light(q + vec2(0., spread * k * .62)) * exp(-.32 * k * k);
  }
  seen *= .336;
  float c = clamp(v.y + along * .7, 0., 1.), f = .02 + .98 * pow(1. - c, 5.);
  vec3 body = (uUp.rgb * .035 + uSunCol.rgb * .006) * vec3(.32, .82, 1.) + sky(vec3(v.x, .9, v.z)) * .012;
  body = haze(body, vPos);
  // Shallow water lets the bed through; the last centimetres thin out into wet sand.
  float hide = 1. - exp(-max(deep, 0.) * 1.5), a = f + (1. - f) * hide;
  vec3 col = (veil(seen * uUp.w) / uUp.w * f + body * (1. - f) * hide) / max(a, .001);
  a *= smoothstep(-.01, .07, deep);
  color = vec4(finish(col) * a, a);
}`;

/** Still water that mirrors the world. The reflection is drawn only when the lake is in the picture. */
export class Water {
  private program: Program;
  private empty: WebGLVertexArrayObject;
  private frame: WebGLFramebuffer | null = null;
  private image: WebGLTexture | null = null;
  private depth: WebGLRenderbuffer | null = null;
  private size = [0, 0];
  private seen = false;
  private focal = 1;
  private rings = new Float32Array(RINGS * 4).fill(-1);
  private born = new Float64Array(RINGS).fill(-1e6);
  private power = new Float32Array(RINGS);
  private next = 0;
  private due = 3;
  private rnd = random(515);

  constructor(private engine: Engine) {
    this.program = program(engine.gl, VS, FS, "water");
    this.empty = engine.gl.createVertexArray()!;
  }

  /** Highest row of the picture the water reaches, 0 to 1; 0 when it is out of sight. */
  private reach() {
    const m = this.engine.vp;
    let top = -9;
    for (let j = 0; j <= 4; j++) {
      const z = LAKE[2] + ((LAKE[3] - LAKE[2]) * j) / 4;
      for (let i = 0; i <= 64; i++) {
        const x = LAKE[0] + ((LAKE[1] - LAKE[0]) * i) / 64,
          w = m[3] * x + m[11] * z + m[15];
        if (w > 0.3 && Math.abs(m[0] * x + m[8] * z + m[12]) < 1.1 * w) top = max(top, (m[1] * x + m[9] * z + m[13]) / w);
      }
    }
    return top < -1 ? 0 : clamp(top * 0.5 + 0.56, 0.05, 1);
  }
  private fit(w: number, h: number) {
    if (this.size[0] === w && this.size[1] === h) return;
    const gl = this.engine.gl;
    this.size = [w, h];
    this.frame ??= gl.createFramebuffer();
    this.image ??= gl.createTexture();
    this.depth ??= gl.createRenderbuffer();
    gl.activeTexture(gl.TEXTURE0 + UNITS.tMirror);
    gl.bindTexture(gl.TEXTURE_2D, this.image);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.image, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Something touches the surface here. */
  drop(x: number, z: number, time: number, strength = 1) {
    const i = this.next++ % RINGS;
    this.rings.set([x, z, 0, 0], i * 4);
    this.born[i] = time;
    this.power[i] = strength;
  }

  /** Runs before the main picture. */
  mirror = (view: View, time: number) => {
    const { engine } = this,
      { gl } = engine;
    engine.aim(view);
    const top = view.eye[1] > 0.05 ? this.reach() : 0;
    this.seen = top > 0;
    if (!this.seen) return;
    this.focal = 0.5 / Math.tan((view.fov * Math.PI) / 360);
    const k = 0.5 * (0.6 + 0.4 * engine.quality);
    this.fit(round(engine.width * k), round(engine.height * k));
    const [w, h] = this.size;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, w, ceil(h * top));
    engine.render(view, time, { target: this.frame, w, h, mirror: 0 });
    gl.disable(gl.SCISSOR_TEST);
    // Now and then a fish comes up for air.
    if (time > this.due) {
      this.due = time + 7 + 9 * this.rnd();
      this.drop(view.eye[0] + (this.rnd() - 0.5) * 26, view.eye[2] + 9 + this.rnd() * 22, time, 0.5 + 0.5 * this.rnd());
    }
    for (let i = 0; i < RINGS; i++) {
      const age = time - this.born[i];
      this.rings[i * 4 + 2] = age;
      this.rings[i * 4 + 3] = age < 9 ? 0.05 * this.power[i] * min(1, age * 3) * max(0, 1 - age / 9) ** 1.6 : 0;
    }
  };
  draw = (mirrored: boolean) => {
    if (mirrored || !this.seen) return;
    const { gl } = this.engine,
      p = this.program.use();
    gl.uniform4fv(p.u("uRing"), this.rings);
    gl.uniform1f(p.u("uFocal"), this.focal);
    gl.bindVertexArray(this.empty);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}
