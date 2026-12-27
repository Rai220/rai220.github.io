import type { Cast } from "../cast";
import { texture, UNITS, type GL } from "../gl";
import { cross, dot, mat4, norm, type M4, type V3 } from "../math";

const W = 512,
  H = 384;
/**
 * A live shadow that is crisp at the boots and softens with distance. The sun sees the wanderer once per
 * frame; small versions of that picture tell how far away the shade comes from and stand in for the blur.
 */
export const SHADOW = `
uniform sampler2D tCast; uniform mat4 uLight; uniform vec3 uReach; // texels per metre, metres along the light, size of the sun
float unshaded(vec3 p) {
  vec3 q = (uLight * vec4(p, 1.)).xyz * .5 + .5;
  if (q.x < .01 || q.x > .99 || q.y < .01 || q.y > .99) return 1.;
  vec2 near = textureLod(tCast, q.xy, 4.6).rg;
  if (near.r < .004) return 1.;
  float gap = (q.z - near.g / near.r) * uReach.y, lod = log2(max(gap, 0.) * uReach.z * uReach.x + 1.);
  // Four taps hide the square grain of the small versions.
  vec2 e = exp2(lod) * .45 / vec2(${W}., ${H}.); float s = 0.;
  s += textureLod(tCast, q.xy + e * vec2(.9, .3), lod).r + textureLod(tCast, q.xy + e * vec2(-.3, .9), lod).r;
  s += textureLod(tCast, q.xy + e * vec2(-.9, -.3), lod).r + textureLod(tCast, q.xy + e * vec2(.3, -.9), lod).r;
  return 1. - s * .25 * smoothstep(-.04, .03, gap);
}`;

export class Shadow {
  private texture: WebGLTexture;
  private target: WebGLFramebuffer;
  readonly matrix: M4 = mat4();
  readonly reach: V3;
  /** Covers `half` metres left, right, up and down of `centre`, and `depth` along the light both ways. */
  constructor(
    private gl: GL,
    sun: V3,
    centre: V3,
    half: [number, number],
    depth: number,
    size = 0.045,
  ) {
    const x = norm(cross([0, 1, 0], sun)),
      y = cross(sun, x),
      m = this.matrix;
    for (let i = 0; i < 3; i++) {
      m[i * 4] = x[i] / half[0];
      m[i * 4 + 1] = y[i] / half[1];
      m[i * 4 + 2] = -sun[i] / depth;
    }
    m[12] = -dot(x, centre) / half[0];
    m[13] = -dot(y, centre) / half[1];
    m[14] = dot(sun, centre) / depth;
    this.reach = [W / half[0] / 2, depth * 2, size];
    this.texture = texture(gl, "tCast", [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], W, H, null, { mips: true });
    this.target = gl.createFramebuffer()!;
    const depths = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depths);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depths);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  draw(cast: Cast) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    cast.profile(this.matrix);
    gl.enable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0 + UNITS.tCast);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
}
