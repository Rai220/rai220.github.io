import { program, texture, UNITS, type GL, type Program } from "../gl";
import { AIR, FRAME, SKY } from "../glsl";
import type { Letters } from "../letters";
import type { V3 } from "../math";

/** Part of the picture plane the light is worked out for, measured from the sun. */
const HALF = [0.92, 0.5] as const,
  DROP = -0.12,
  W = 640,
  H = 352;

const FULL = `precision highp float; out vec2 vUV;
void main() { vUV = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUV * 2. - 1., 0., 1.); }`;
/** Share of the sun that is still visible along the way from each point of the picture towards it. */
const SPREAD = `precision highp float; precision highp sampler2D;
uniform sampler2D tRays; uniform vec2 uSun, uShape; in vec2 vUV; out vec4 color;
void main() {
  vec2 step_ = (uSun - vUV) / 64.;
  float lod = max(0., log2(length(step_ * vec2(${W}., ${H}.))) + .5), seen = 0., all = 0.;
  for (int i = 0; i < 64; i++) {
    vec2 q = vUV + step_ * (float(i) + .5);
    float w = exp(-3.4 * length((q - uSun) * uShape)) * (1. - float(i) * .005);
    seen += textureLod(tRays, q, lod).r * w; all += w;
  }
  color = vec4(seen / all);
}`;

const VS = `${FRAME}${SKY}
uniform vec4 uBox; // centre and half size on the picture plane
out vec2 vUV, vAt;
void main() {
  vUV = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = uBox.xy + (vUV * 2. - 1.) * uBox.zw;
  // Beyond the crag, so the wanderer stands dark in front of the light.
  gl_Position = uVP * vec4(uCam.xyz + vec3(vAt, -1.) * 60., 1.);
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tRays, tNoise; uniform float uPower;
in vec2 vUV, vAt; out vec4 color;
void main() {
  vec2 d = vAt - uDisc.xy / max(-uDisc.z, .2); float r = length(d);
  float seen = smoothstep(.20, .86, textureLod(tRays, vUV, 1.4).r);
  // Slow unevenness around the sun, as if dust drifted through the beams.
  float n = texture(tNoise, d / max(r, 1e-4) * .33 + vec2(.37, .61) + uCam.w * .0011).r, below = smoothstep(.05, -.35, d.y);
  float k = seen * (.92 * exp(-r * 7.5) + mix(.27, .70, below) * exp(-r * mix(3.4, 2.5, below))) * mix(.62, 1.45, smoothstep(.36, .64, n))
    * mix(1., .45, smoothstep(.04, .14, d.y)) * smoothstep(0., .12, min(min(vUV.x, 1. - vUV.x), min(vUV.y, 1. - vUV.y))) * uPower;
  vec3 c = mix(vec3(1., .82, .54), mix(vec3(.86, .88, .66), vec3(1., .60, .42), smoothstep(-.30, .35, d.x)), smoothstep(.05, .6, r)) * k;
  color = vec4(min(c + (grain(gl_FragCoord.xy) - .5) / 180. * step(.002, k), vec3(.92)), 1.);
}`;

/** The sun bursting through the name. Worked out once per layout, then one lookup per pixel. */
export class Rays {
  private spread: Program;
  private program: Program;
  private empty: WebGLVertexArrayObject;
  private mask: WebGLTexture;
  private light: WebGLTexture;
  private target: WebGLFramebuffer;
  private box: [number, number, number, number] = [0, 0, 1, 1];
  constructor(private gl: GL) {
    this.spread = program(gl, FULL, SPREAD, "ray spread");
    this.program = program(gl, VS, FS, "rays");
    this.empty = gl.createVertexArray()!;
    const make = () => texture(gl, "tRays", [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], W, H, null, { mips: true });
    this.mask = make();
    this.light = make();
    this.target = gl.createFramebuffer()!;
  }
  /** `sun` is its place on the picture plane of `eye`. */
  bake(letters: Letters, eye: V3, sun: [number, number]) {
    const gl = this.gl,
      into = (t: WebGLTexture) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.viewport(0, 0, W, H);
      },
      hold = (t: WebGLTexture) => {
        gl.activeTexture(gl.TEXTURE0 + UNITS.tRays);
        gl.bindTexture(gl.TEXTURE_2D, t);
      };
    this.box = [sun[0], sun[1] + DROP, ...HALF];
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    hold(this.light);
    into(this.mask);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0); // others count on the default
    letters.silhouette(eye, this.box);
    hold(this.mask);
    gl.generateMipmap(gl.TEXTURE_2D);
    into(this.light);
    const p = this.spread.use();
    gl.uniform2f(p.u("uSun"), 0.5, 0.5 - DROP / HALF[1] / 2);
    gl.uniform2f(p.u("uShape"), HALF[0] * 2, HALF[1] * 2);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    hold(this.light);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }
  draw(power: number) {
    if (power < 0.004) return;
    const gl = this.gl,
      p = this.program.use();
    gl.uniform4fv(p.u("uBox"), this.box);
    gl.uniform1f(p.u("uPower"), power);
    gl.bindVertexArray(this.empty);
    gl.enable(gl.BLEND);
    // Screen blending: light adds up without ever burning out.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  ready = () => this.spread.ready() && this.program.ready();
}
