import { program, texture, UNITS, type GL, type Program } from "../gl";

const SIZE = 1024,
  STRIPS = 16;
/** Metres covered by one tile of the texture. */
export const TILE = 23;

const VS = `out vec2 vUV;
void main() { vUV = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUV * 2. - 1., 0., 1.); }`;
const FS = `precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tNoise;
in vec2 vUV; out vec4 color;
vec2 hash(vec2 i, vec2 n) {
  vec3 p = fract(mod(i, n).xyx * vec3(.1031, .1030, .0973) + n.x * .017); p += dot(p, p.yzx + 33.33);
  return fract((p.xx + p.yz) * p.zy);
}
vec2 seed(vec2 i, vec2 n) { return i + vec2(mod(i.y, 2.) * .5 - .25, 0.) + .5 + (hash(i, n) - .5) * .56; }
// Distance to the nearest joint between plates, in plates, and a number for the plate.
vec2 plates(vec2 p, vec2 n) {
  vec2 i = floor(p), at = vec2(0.), to = vec2(0.); float d = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = i + vec2(x, y), r = (seed(g, n) - p) * vec2(1., .87); float l = dot(r, r);
    if (l < d) { d = l; at = g; to = r; }
  }
  float e = 9.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = at + vec2(x, y), r = (seed(g, n) - p) * vec2(1., .87), k = r - to;
    if (dot(k, k) > 1e-4) e = min(e, dot(.5 * (r + to), normalize(k)));
  }
  return vec2(e, hash(at, n).x);
}
// Height of the crust: salt squeezed up along the joints, finer cracks inside some plates, grains.
vec3 crust(vec2 uv) {
  vec4 slow = texture(tNoise, uv * 2.), quick = texture(tNoise, uv * 5.), grain = texture(tNoise, uv * 11.);
  vec2 warp = (slow.ra - .5) * .05 + (quick.ra - .5) * .018;
  vec2 big = plates((uv + warp) * vec2(10., 12.), vec2(10., 12.)), small = plates((uv + warp * 1.3) * vec2(27., 32.), vec2(27., 32.));
  float w = .085 + .07 * slow.g, ridge = 1. - smoothstep(.0, w, big.x);
  ridge *= .45 + .9 * smoothstep(.3, .7, quick.r);
  float fine = (1. - smoothstep(.0, .11, small.x)) * smoothstep(.35, .75, big.y * .5 + slow.r * .5);
  return vec3(ridge + fine * .22 + (grain.r - .5) * .3 + (quick.a - .5) * .25, ridge + fine * .3, big.y);
}
void main() {
  vec2 e = vec2(1.2 / ${SIZE}., 0.);
  vec3 c = crust(vUV);
  float x = crust(vUV + e.xy).x - crust(vUV - e.xy).x, y = crust(vUV + e.yx).x - crust(vUV - e.yx).x;
  // A ridge stands six centimetres high; slopes up to 1 fit the texture.
  color = vec4(vec2(x, y) / (2. * e.x * ${TILE}.) * .055 * .5 + .5, clamp(c.y, 0., 1.), c.z);
}`;

/**
 * The raised polygons of a dry salt lake. They come from arithmetic, so nothing is
 * downloaded, and are drawn once into a tiling texture, so nothing flickers in the distance.
 */
export class Crust {
  private program: Program;
  private map: WebGLTexture | null = null;
  private strip = 0;
  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "crust");
  }
  /** Draws the texture as soon as the program is there, a strip each time it is asked: all at once would make a small phone stop. */
  ready = () => {
    if (this.strip < STRIPS && this.program.ready()) this.bake();
    return this.strip === STRIPS;
  };
  private bake() {
    const gl = this.gl,
      map = (this.map ??= texture(gl, "tSalt", [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], SIZE, SIZE, null, { wrap: gl.REPEAT, mips: true, aniso: 8 })),
      target = gl.createFramebuffer();
    this.program.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
    gl.viewport(0, 0, SIZE, SIZE);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, (SIZE / STRIPS) * this.strip++, SIZE, SIZE / STRIPS);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    if (this.strip < STRIPS) return;
    gl.activeTexture(gl.TEXTURE0 + UNITS.tSalt);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
}

/** What the lake bed adds to the ground: crust, pigment, contour lines and the shade of the balls. */
export const SALT = `
uniform sampler2D tSalt, tBalls;
uniform vec4 uMap; // corner x, z of the map the balls are drawn into, 1 / its size, metres per step of shade
struct Bed { vec3 albedo; float open, sky, line; vec3 spill; };
Bed bed(vec2 xz, vec3 dip, vec3 rim, vec4 mid, vec4 fine, float salt, inout vec3 n) {
  Bed b;
  vec2 uv = (xz - uMap.xy) * uMap.z;
  vec4 m = clamp(uv, 0., 1.) == uv ? texture(tBalls, uv) : vec4(0.);
  vec4 s = texture(tSalt, xz / ${TILE}.), l = texture(tSalt, mat2(.8, .6, -.6, .8) * xz / ${(TILE * 4.3).toFixed(1)});
  float deep = dip.x, inside = smoothstep(.0, 1.6, deep);
  // Pressed salt is smoother than the crust around it, and so is a track.
  float crisp = salt * mix(1., .3, inside) * (1. - .85 * m.b);
  n.xz -= ((s.rg - .5) * 3. * crisp + (l.rg - .5) * 1.4 * salt * (1. - inside));
  b.albedo = mix(vec3(.80, .82, .83), vec3(1., .985, .955), clamp(.45 + s.b * .8 * crisp + (mid.r - .5) * .5 + (l.a - .5) * .3, 0., 1.));
  b.albedo *= (1. - .09 * (s.a - .5) * crisp) * mix(vec3(1.), vec3(.84, .90, .95), m.b * (1. - inside));
  // Light that sinks into thick salt comes back blue, the deeper the bluer.
  b.albedo *= mix(vec3(1.), vec3(.36, .66, .78), 1. - exp(-deep * .2));
  // Loose pigment on the edge of every pit; whatever rolls in is dyed by it.
  float d = rim.x, dust = smoothstep(-.30, .0, d) * mix(smoothstep(.45, .3, d), 1., .62 * smoothstep(1.9, .1, d + (fine.r - .5) * 1.6 - s.b * .5));
  vec3 dye = rim.y > rim.z ? vec3(.95, .13, .015) : vec3(.035, .045, .065);
  b.albedo = mix(b.albedo, dye, dust * .92 * max(rim.y, rim.z));
  // Contour lines engraved every metre, always about as wide as a ski track.
  float h = deep, slope = length(dip.yz), px = max(length(dFdx(xz)), length(dFdy(xz))) * .5;
  float off = abs(fract(h - .5) - .5) / max(slope, .04), wide = .11;
  b.line = (1. - smoothstep(wide - px, wide + px, off)) * smoothstep(.45, .7, h) * smoothstep(.05, .16, slope) * min(1., wide / px);
  // The balls: their shade with an edge as sharp as the screen, the sky they hide, the colour they lend.
  float w = clamp(fwidth(m.r) * .7, .03, .5);
  b.open = 1. - smoothstep(.5 - w, .5 + w, m.r);
  b.sky = 1. - .85 * m.a;
  b.spill = vec3(1., .20, .03) * m.g;
  return b;
}
`;
