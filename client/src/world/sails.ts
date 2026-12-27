import { BONES, DRAPE } from "./cast";
import { buffer, program, texture, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND, LAND_UV } from "./glsl";
import type { V3 } from "./math";
import { atlas, rags, RANGE, type Spread } from "./rags";

/**
 * The word in the sand. Torn flags fly from bundles of masts, and each of them hangs at its own distance
 * along one particular ray: the evening sun. From anywhere else they are rags. Only their shadows,
 * and only at that hour, fall together into a letter.
 */
const RIGGING = `${BONES}
uniform vec3 uRay;       // the light the flags were cut for
uniform float uMast;     // first of the bones that carry the poles
uniform float uHoist[8]; // 1 with the flags spread, 0 with the cloth gathered at the poles
layout(location = 0) in vec4 aAt;   // ahead, up and across, metres towards the sun
layout(location = 1) in vec4 aHang; // place of the pole at this height, where the rag is tied (cm) + seed, letter, 1 for wood and rope, 2 for spars
layout(location = 2) in vec4 aSail; // cloth: place in the atlas, metres to the nearest tear, way down from the knot; wood: direction, radius
// How far wind and folds push the cloth along the ray. Shadows do not notice.
float belly(float s, float h, float seed, float up) {
  float t = uCam.w, r = abs(s);
  return -(.34 * r * (1.15 - .32 * r) * (.75 + .25 * sin(t * .8 + seed * 3.1)) * (.35 + .65 * h)
    + .055 * r * sin(s * 4.2 - t * 4.6 + seed * 5.) + .05 * r * sin(h * 8. + t * 3.7 + seed * 2.)) * up
    + (1. - up) * .11 * sin(s * 9. + seed * 4. + h * 2.);
}
vec3 rigged(float thin, out vec3 n) {
  float up = uHoist[int(aHang.z)], seed = fract(aHang.y), tied = floor(aHang.y) * .01 - 8., t = uCam.w, s = aAt.x - aHang.x - tied;
  vec3 at = aAt.xyz; float d = aAt.w, da = 0., dh = 0.;
  if (aHang.w < .5) {
    float h = aSail.w, e = .06, b = belly(s, h, seed, up), k = mix(.075, 1., up);
    da = (belly(s + e, h, seed, up) - b) / (e * k); dh = (belly(s, h + e, seed, up) - b) / (e * 1.6);
    // In front of its pole, or the pole would stick out of it.
    d += b - .07;
    // Loose edges tremble, so the letters breathe. Gathered in, the rag is drawn to the pole by its strongest part.
    at.x = aHang.x + tied * up * up * up + s * k + .032 * abs(s) * sin(t * 3.1 + h * 5. + seed * 7.) * up + (1. - up) * .10 * sin(t * 2.6 + seed * 9. - h * 4.) * h;
    at.y += .022 * abs(s) * sin(t * 2.3 + s * 2. + seed * 5.) * up;
  } else if (aHang.w > 1.5) at.x = aHang.x + (at.x - aHang.x) * up * up * up;
  mat4x3 m = bone(uMast + aHang.z);
  vec3 ahead = -m[2], y = m[1], p = m * vec4(at.z, at.y, -at.x, 1.) + uRay * d;
  n = normalize(cross(ahead + uRay * da, y + uRay * dh));
  if (aHang.w > .5) {
    // Sticks and ropes never get thinner than the picture can show.
    float pixel = dot(uVP * vec4(p, 1.), vec4(0., 0., 0., 1.)) * 1.3 / (uRes.y * length(vec3(uVP[0][1], uVP[1][1], uVP[2][1])));
    n = ahead * aSail.x + m[0] * aSail.y;
    p += n * max(aSail.z, pixel * thin);
  }
  return p;
}
vec4 place() { return vec4(aAt.x - aHang.x - floor(aHang.y) * .01 + 8., aAt.y, fract(aHang.y), aHang.w); }
`;
// Cloth: the letter from the atlas, eaten by wind and sand along its edges.
const CLOTH = `
uniform sampler2D tWord, tNoise;
in vec3 vPos; in vec4 vSail; in vec4 vCloth; // vCloth: metres from the knot, height, seed, wood
float cloth(float soft) {
  vec2 q = vec2(vCloth.x + vCloth.z * 7., vCloth.y);
  vec4 weave = texture(tNoise, q * vec2(.31, .11)), nick = texture(tNoise, q * vec2(.9, .35));
  float edge = (texture(tWord, vSail.xy).r - .5) * ${(2 * RANGE).toFixed(4)};
  edge += (weave.r - .56) * .030 + (nick.a - .5) * .022;
  // Tears between rags run wild: another rag at another depth covers for them.
  float tear = vSail.z + (weave.a - .5) * 1.0 + (nick.r - .5) * .5;
  return min(clamp(edge / soft + .5, 0., 1.), clamp(tear / (soft * 6.) + .5, 0., 1.));
}
`;

const VS = `${FRAME}${RIGGING}
out vec3 vPos, vNormal; out vec4 vSail, vCloth;
void main() {
  vPos = rigged(1., vNormal);
  vSail = aSail; vCloth = place();
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}${LAND_UV}${CLOTH}
uniform sampler2D tShade;
in vec3 vNormal; out vec4 color;
float fold(vec2 q, float seed) {
  float s = q.x * (1. + .10 * q.y);
  return .6 * sin(s * 5.2 + 1.3 * sin(q.y * 1.2 + seed * 9.) + seed * 6.) + .4 * sin(s * 11.7 - q.y * 1.7 + seed * 23. - uCam.w * 1.6);
}
void main() {
  if (vPos.y < uRes.w) discard;
  vec3 n = normalize(vNormal), v = normalize(uCam.xyz - vPos), l = uSun.xyz;
  float lit = smoothstep(.05, .9, texture(tShade, landUV(vPos.xz)).r), alpha = 1.;
  vec3 c;
  if (vCloth.w > .5) {
    float nl = max(0., dot(n, l));
    c = vec3(.16, .075, .035) * (uSunCol.rgb * nl * lit + mix(uDown.rgb, uUp.rgb, n.y * .5 + .5));
    c += uSunCol.rgb * lit * pow(1. - abs(dot(n, v)), 3.) * smoothstep(-.1, .8, dot(-v, l)) * .25;
  } else {
    alpha = cloth(max(fwidth(vSail.y) * .9, .004));
    if (alpha < .1) discard;
    if (dot(n, v) < 0.) n = -n;
    float f = fold(vCloth.xy, vCloth.z), e = .03, fx = (fold(vCloth.xy + vec2(e, 0.), vCloth.z) - f) / e;
    vec3 side = normalize(cross(vec3(0., 1., 0.), n));
    n = normalize(n - side * fx * .055);
    float thick = .5 - .5 * f, seam = smoothstep(.05, .02, abs(fract(vCloth.x * 1.05 + vCloth.z * 3.) - .5));
    // Rags of every age: scarlet, orange, madder, and some the sun has bleached to saffron.
    float d = fract(vCloth.z * 5.37);
    vec3 dye = mix(mix(vec3(.62, .022, .030), vec3(.90, .070, .020), smoothstep(.0, .4, d)), vec3(.95, .26, .045), smoothstep(.55, 1., d));
    // Most of what reaches the eye is sunlight that came through the cloth.
    float through = abs(dot(n, l)), glow = pow(max(0., dot(-v, l)), 3.);
    c = dye * uSunCol.rgb * lit * (.16 + .50 * through) * (.62 + .38 * glow) * mix(1.15, .42, thick);
    c += dye * .8 * mix(uDown.rgb, uUp.rgb, n.y * .5 + .5);
    c *= 1. - .35 * seam;
  }
  color = vec4(finish(haze(c, vPos)), alpha);
}`;

const SHADOW_VS = `${FRAME}${LAND}${RIGGING}${DRAPE}
out vec3 vPos; out vec4 vSail, vCloth; out float vFar;
void main() {
  vec3 n;
  vPos = drape(rigged(.8, n), vFar);
  vSail = aSail; vCloth = place();
  gl_Position = uVP * vec4(vPos, 1.);
  gl_Position.z -= .00035 * gl_Position.w;
}`;
const SHADOW_FS = `${FRAME}${AIR}${LAND_UV}${CLOTH}
uniform sampler2D tShade;
in float vFar; out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  // The sun is half a degree wide, so far from the ground a pole is only a hint of a line.
  float k = vCloth.w > .5 ? min(1., vSail.z * 180. / vFar) : cloth(max(fwidth(vSail.y), .004 + vFar * .0006));
  if (k < .03) discard;
  vec3 v = vPos - uCam.xyz; float d = length(v);
  float seen = texture(tShade, landUV(vPos.xz)).r * calm() * uSun.w * (1. - hazeAmount(vPos, v / d, d)) * (1. - uFog.w);
  // Dyed light: red gets through, blue is swallowed. Every rag has its own thickness.
  vec3 through = vCloth.w > .5 ? vec3(0.) : vec3(.36 + .16 * vCloth.z, 0., -1.1);
  color = vec4(mix(vec3(1.), shaded(vPos, through), k * seen), 1.);
}`;

export class Sails {
  private program: Program;
  private shadow: Program;
  private vao: WebGLVertexArrayObject | null = null;
  private texture: WebGLTexture | null = null;
  private stores: WebGLBuffer[] = [];
  private cloth = 0;
  private poles = 0;
  private count = 0;
  private key = "";
  readonly hoist = new Float32Array(8).fill(1);
  live = false;

  constructor(
    private gl: GL,
    private word: string,
    /** First of the bones the masts stand on, one per letter. */
    private mast: number,
    /** Direction to the sun at the hour the word can be read. */
    private ray: V3,
  ) {
    this.program = program(gl, VS, FS, "sails");
    this.shadow = program(gl, SHADOW_VS, SHADOW_FS, "sail shadows");
  }

  get made() {
    return !!this.vao;
  }
  /** Cuts the flags anew, one bite at a time. The size of the window decides how the letters are shaped. */
  *build(s: Spread) {
    const key = JSON.stringify(s);
    if (key === this.key) return;
    this.key = key;
    const { gl, word } = this,
      { data, width, height } = yield* atlas(word, s.cut),
      { vertices, cloth, poles, lines } = rags(word, s, data);
    gl.deleteTexture(this.texture);
    gl.deleteVertexArray(this.vao);
    this.stores.forEach((b) => gl.deleteBuffer(b));
    this.texture = texture(gl, "tWord", [gl.R8, gl.RED, gl.UNSIGNED_BYTE], width, height, data);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.stores = [buffer(gl, new Float32Array(vertices)), buffer(gl, new Uint16Array([...cloth, ...poles, ...lines]), gl.ELEMENT_ARRAY_BUFFER)];
    for (const at of [0, 1, 2]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 48, at * 16);
    }
    gl.bindVertexArray(null);
    this.cloth = cloth.length;
    this.poles = poles.length;
    this.count = cloth.length + poles.length + lines.length;
  }

  private bind(p: Program) {
    const gl = this.gl;
    p.use();
    gl.uniform3fv(p.u("uRay"), this.ray);
    gl.uniform1f(p.u("uMast"), this.mast);
    gl.uniform1fv(p.u("uHoist"), this.hoist);
    gl.bindVertexArray(this.vao);
    gl.disable(gl.CULL_FACE);
  }
  draw = () => {
    if (!this.live || !this.vao) return;
    const gl = this.gl;
    this.bind(this.program);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.enable(gl.CULL_FACE);
  };
  /** After the other shadows. The stencil lets every spot be shaded once, so overlapping rags leave no seams. */
  drawShadow = () => {
    if (!this.live || !this.vao) return;
    const gl = this.gl;
    this.bind(this.shadow);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    gl.enable(gl.STENCIL_TEST);
    gl.depthMask(false);
    // Solid shadows left a 1. Cloth marks its own with 255, which poles may still darken.
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.DECR_WRAP);
    gl.drawElements(gl.TRIANGLES, this.cloth, gl.UNSIGNED_SHORT, 0);
    gl.stencilFunc(gl.NOTEQUAL, 1, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.drawElements(gl.TRIANGLES, this.poles, gl.UNSIGNED_SHORT, this.cloth * 2);
    gl.depthMask(true);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  };
  ready = () => this.program.ready() && this.shadow.ready();
}
