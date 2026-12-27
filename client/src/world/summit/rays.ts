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
  vec2 step_ = (vUV - uSun) / 40.;
  float lod = max(.8, log2(length(step_ * vec2(${W}., ${H}.))) - .3), seen = 0., all = 0.;
  // March out from the sun, so the decay only needs to be computed once.
  float decay = exp(-3.75 * length(step_ * uShape)), w = 1.;
  for (int i = 0; i < 40; i++) {
    vec2 q = uSun + step_ * (float(i) + .5);
    seen += textureLod(tRays, q, lod).r * w; all += w; w *= decay;
  }
  // Scattering, extinction, light near the sun and warmth across the sky. Bake
  // the falloffs here. Only the drifting dust and its bearing change each frame.
  vec2 d = (vUV - uSun) * uShape, edge = min(vUV, 1. - vUV);
  float r = length(d), air = smoothstep(0., .14, min(edge.x, edge.y));
  float pass = smoothstep(.2, .78, seen / all), low = 1. - smoothstep(-.28, .025, d.y);
  float open = textureLod(tRays, vUV, 2.).r;
  float k = pass * air * (.31 + .69 * open) * mix(.14, .94, low) * exp(-r * 2.1);
  float shade = .21 * air * (1. - pass) * low * open;
  float glow = air * (.18 + .82 * pass) * (.38 + .62 * open) * exp(-r * 12.) * (.90 - .52 * smoothstep(-.02, .08, d.y));
  color = vec4(k, shade, glow, smoothstep(-.02, .38, d.x));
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
  vec4 beam = texture(tRays, vUV);
  // Ice crystals catch light in the gaps. In shadow, the same air reflects the cool sky.
  vec4 n = texture(tNoise, d / max(r, 1e-4) * .53 + vec2(.37, .61) + uCam.w * .0011);
  float k = beam.r * (.52 + .94 * smoothstep(.34, .66, n.r) + .68 * (n.a - .5));
  float glow = beam.b * (.48 + 1.56 * n.g * n.g);
  vec3 c = mix(vec3(1., .86, .61), vec3(1., .58, .37), beam.a) * k + vec3(.18, .25, .42) * beam.g;
  c += vec3(1., .92, .81) * glow;
  float fog = beam.g + .83 * k + .58 * glow;
  color = vec4(c + (grain(gl_FragCoord.xy) - .5) / 200. * step(.002, fog), fog) * uPower;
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
    this.mask = texture(gl, "tRays", [gl.R8, gl.RED, gl.UNSIGNED_BYTE], W, H, null, { mips: true });
    // The penumbra is soft enough to draw straight into the half-size image we will sample.
    this.light = texture(gl, "tRays", [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], W / 2, H / 2, null);
    this.target = gl.createFramebuffer()!;
  }
  /** `sun` is its place on the picture plane of `eye`. */
  bake(letters: Letters, eye: V3, sun: [number, number]) {
    const gl = this.gl,
      into = (t: WebGLTexture, scale: number) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.viewport(0, 0, W * scale, H * scale);
      },
      hold = (t: WebGLTexture) => {
        gl.activeTexture(gl.TEXTURE0 + UNITS.tRays);
        gl.bindTexture(gl.TEXTURE_2D, t);
      };
    this.box = [sun[0], sun[1] + DROP, ...HALF];
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    hold(this.light);
    into(this.mask, 1);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0); // others count on the default
    letters.silhouette(eye, this.box);
    hold(this.mask);
    gl.generateMipmap(gl.TEXTURE_2D);
    into(this.light, 0.5);
    const p = this.spread.use();
    gl.uniform2f(p.u("uSun"), 0.5, 0.5 - DROP / HALF[1] / 2);
    gl.uniform2f(p.u("uShape"), HALF[0] * 2, HALF[1] * 2);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    hold(this.light);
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
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  ready = () => this.spread.ready() && this.program.ready();
}
