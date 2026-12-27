import { buffer, program, texture, UNITS, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND, LAND_UV, WEATHER } from "./glsl";
import type { M4 } from "./math";
import { DECK } from "./places";
import { CLOTH } from "./ribbon";
import type { Shape } from "./shape";

const WIDTH = 32, // bones per row, three texels each
  ROWS = 24;
/** Rows in the texture of printed labels: one for every project, a few to spare, and the last one for the speaker in the valley. */
export const LABELS = 12;

/** Bone matrices for anything that rides on the cast. */
export const BONES = `
uniform sampler2D tBones;
mat4x3 bone(float i) {
  ivec2 p = ivec2(int(i) % ${WIDTH} * 3, int(i) / ${WIDTH});
  return transpose(mat3x4(texelFetch(tBones, p, 0), texelFetch(tBones, p + ivec2(1, 0), 0), texelFetch(tBones, p + ivec2(2, 0), 0)));
}
`;
const RIG = `${BONES}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aNormal; // w: corner of a printed label, 0 for none
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 aExtra; // glow, bone, distance to a seam, open sky; for cloth: points, bone, 0, woven bands
layout(location = 4) in vec4 aActor; // first bone, highlight, alpha of the shadow, row of its label
/**
 * A strip of cloth runs through consecutive bones, one per point of the simulation. Here it gets back what the
 * simulation leaves out: a smooth curve between the points, creases that fan out of the knot and ripples that run
 * down the strip. aPos is place along (in points), place across (metres), sag of the fringe; aNormal is place across, -1..1, and half the width.
 */
vec3 weave(float first, float u, float across, out vec3 out_) {
  float n = aExtra.x, s = min(u, n - 1.), k = min(floor(s), n - 2.), f = s - k;
  mat4x3 a = bone(first + k), b = bone(first + k + 1.);
  vec3 p = k > 0. ? bone(first + k - 1.)[3] : 2. * a[3] - b[3], q = k < n - 2. ? bone(first + k + 2.)[3] : 2. * b[3] - a[3];
  vec3 c = .5 * (2. * a[3] + (b[3] - p) * f + (2. * p - 5. * a[3] + 4. * b[3] - q) * f * f + (3. * a[3] - p - 3. * b[3] + q) * f * f * f);
  // The fringe goes on where the cloth ends.
  c += (b[3] - a[3]) * max(0., u - n + 1.);
  vec3 side = mix(a[1], b[1], f), face = normalize(mix(a[0], b[0], f)); vec2 air = mix(a[2].xy, b[2].xy, f); // phase of the ripples, liveliness
  float t = min(u / (n - 1.), 1.), v = across * .5, l = u * .14, w = length(side), seed = a[2].z;
  float gather = 1. - smoothstep(0., .42, t), free = smoothstep(0., .3, t);
  // Squares by hand: pow() of a negative number is undefined, and some GPUs answer with nonsense.
  float wa = sin(v * 7.6 + l * 1.1 + seed), wb = sin(v * 3.1 + l * 3.4 - air.x + seed), fan = 1. - 2. * sqrt(wa * wa + .14), run = 1. - 2. * sqrt(wb * wb + .16);
  float fold = .023 * gather * fan + free * (.35 + .65 * air.y) * (.031 * run + .007 * sin(v * 6.5 - l * 7.6 + air.x * 2.3 + seed))
    + free * air.y * v * (.034 * sin(l * 8.3 - air.x * 2.1) + .16 * v * sin(l * 2.7 - air.x * .66 + seed));
  out_ = face;
  // Plain sheets are larger and stiffer than the woven scarf.
  return c + side * aPos.y + face * (fold * w * (aExtra.w > .5 ? 1. : .35) + aPos.z);
}
vec3 place(float first) {
  vec3 n; if (aExtra.z < .5) return weave(first + aExtra.y, aPos.x, aNormal.x, n);
  return bone(first + aExtra.y) * vec4(aPos, 1.);
}
`;

const VS = `${FRAME}${RIG}
out vec3 vPos, vNormal, vLocal; out vec4 vColor, vFine, vGlow; // glow, highlight, place on the sheet of labels
void main() {
  vLocal = aPos; vColor = aColor; vGlow = vec4(0., aActor.y, -1., -1.);
  if (aExtra.z < .5) {
    float first = aActor.x + aExtra.y; vec3 n, e; vPos = weave(first, aPos.x, aNormal.x, n);
    // The slope of the folds from two close neighbours.
    vec3 along = weave(first, aPos.x + .06, aNormal.x, e) - vPos, wide = weave(first, aPos.x, aNormal.x + .12, e) - vPos + bone(first + min(floor(aPos.x), aExtra.x - 2.))[1] * .12 * aNormal.y;
    vNormal = normalize(cross(wide, along)); vNormal *= dot(vNormal, n) < 0. ? -1. : 1.;
    vFine = vec4(aNormal.x, aPos.x / (aExtra.x - 1.), aExtra.w / 255., -1.);
  } else {
    mat4x3 m = bone(aActor.x + aExtra.y);
    vPos = m * vec4(aPos, 1.);
    vNormal = mat3(m) * aNormal.xyz;
    vFine = vec4((aExtra.z - 1.) / 254. * .03, aExtra.w / 255., 0., 1.);
    vGlow.x = aExtra.x / 255.;
    float corner = floor(aNormal.w * 127. + .5) - 1.;
    if (corner >= 0.) vGlow.zw = vec2(mod(corner, 2.), (aActor.w + floor(corner / 2.)) / ${LABELS}.);
  }
  gl_Position = uVP * vec4(vPos, 1.);
}`;

const FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tShade, tNoise, tPrint;
${WEATHER}
in vec3 vPos, vNormal, vLocal; in vec4 vColor, vFine, vGlow;
/** Scene light that finish() turns into the given colour on the screen. */
vec3 unshown(vec3 y) { vec3 a = 2.51 - 2.43 * y, b = .59 * y - .03; return (b + sqrt(b * b + .56 * a * y)) / (2. * a * uUp.w); }
out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  vec3 n = normalize(vNormal), v = normalize(uCam.xyz - vPos), l = uSun.xyz;
  if (!gl_FrontFacing) n = -n;
  // The nap follows the rolling yarn. The cross-strip tangent comes from the
  // cloth itself, so these finer pleats keep their direction as it twists.
  bool woven = vFine.z > .5;
  vec3 side = vec3(0.);
  if (woven) {
    side = dFdx(vPos) * dFdy(vFine.y) - dFdy(vPos) * dFdx(vFine.y);
    side *= inversesqrt(max(1e-18, dot(side, side)));
    float crease = sin(vFine.x * 7.6 + vFine.y * 19. + sin(vFine.y * 13.));
    n = normalize(n + .24 * side * crease * smoothstep(.03, .35, abs(dot(n, v))));
    if (dot(n, v) < 0.) n = -n;
  }
  // The summit rises above the valley shadow map. That map can still hold
  // the light of the lake when the visitor takes a shortcut to the summit.
  float daylight = vPos.y > ${DECK} ? 1. : smoothstep(.05, .9, texture(tShade, landUV(vPos.xz)).r);
  float gloss = vColor.a, lit = daylight * overcast(vPos), open = 1.;
  vec3 albedo = vColor.rgb * vColor.rgb;
  if (vGlow.z >= 0.) albedo = mix(albedo, vec3(.018, .016, .022), texture(tPrint, vGlow.zw).r);
  float nl = dot(n, l), sun = max(0., nl * .92 + .08) * lit, nv = clamp(dot(n, v), 0., 1.);
  // A gloss of nothing at all is the scarf too, where it is wound round his neck.
  bool strip = vFine.w < 0., cloth = strip || gloss < .002; float through = 0.;
  if (cloth) {
    float across = vFine.x, t = vFine.y, thin = strip ? mix(.8, .4, smoothstep(.88, .96, abs(across))) : .3;
    if (!strip) open = vFine.y;
    if (woven) {
      // Gold bands near the end, and a weave that shows from close by.
      float b = abs(t - .905), w = max(.0015, .5 * fwidth(t));
      float band = 2. - smoothstep(.008 - w, .008 + w, b) - smoothstep(.004 - w, .004 + w, abs(b - .029));
      vec2 yarn = vec2(across * 12., t * 163.), fw = fwidth(yarn);
      albedo = mix(albedo * mix(1., .72, smoothstep(.3, 1., t) * .6), vec3(.80, .50, .19), min(band, 1.) * .9 * min(1., .007 / w));
      vec2 thread = sin(yarn * 6.283) * (1. - smoothstep(.1, .55, fw));
      albedo *= 1. + .14 * thread.x + .055 * thread.y - .31 * smoothstep(.83, .94, abs(across));
      open = mix(.55, 1., smoothstep(0., .1, t));
    }
    // Thin cloth scatters light, so it never goes dark all at once, and glows when the sun stands behind it.
    sun = clamp(nl * .8 + .2, 0., 1.) * .78 * lit;
    through = (pow(max(0., -nl), 3.) * thin + pow(1. - nv, 3.) * smoothstep(-.1, .8, dot(-v, l)) * .2) * open * lit;
  } else {
    open = vFine.y;
    // Older cloth without folds glows a little too.
    sun += (1. - smoothstep(.04, .1, gloss)) * max(0., -nl) * .55 * lit;
    if (gloss > .5) {
      // Joints between panels, and enamel that has chipped along them.
      float d = abs(vFine.x), w = fwidth(vFine.x) + 1e-5, line = (1. - smoothstep(.0009, .0009 + w * 1.2, d)) * min(1., .0022 / w);
      vec4 a = texture(tNoise, vLocal.xy * 2.3 + vLocal.z * 1.7 + vec2(.31, .58)), b = texture(tNoise, vLocal.yz * 9. + vLocal.x * 5. + .23);
      float chip = smoothstep(.735, .75, a.a * .5 + b.r * .5 + .14 * exp(-d * 200.) * step(d, .029)) * smoothstep(.01, .002, w) * smoothstep(.68, .72, gloss);
      albedo = mix(albedo * (.93 + .14 * a.r), vec3(.10, .095, .09), chip);
      gloss = mix(gloss, .35, chip); albedo *= 1. - line * .82; gloss *= 1. - line;
    }
  }
  // The sky is brighter on the side of the sun; undersides and corners sit in their own shade.
  vec3 amb = mix(uDown.rgb * .8, uUp.rgb, n.y * .5 + .5) * (1. + .22 * dot(n, normalize(vec3(uDisc.x, 0., uDisc.z) + 1e-4))) * open;
  vec3 day = uSunCol.rgb * sun * mix(.35, 1., open) + amb * (1.05 + 1.3 * smoothstep(.5, 1., uDown.w)), warm = lamps(vPos, n), c;
  vec3 h = normalize(v + l); float nh = max(0., dot(n, h));
  bool lake = vPos.z < -1600. && uDown.w > .99;
  if (cloth) {
    if (lake) {
      // The lamp shines through the scarf where folds turn away from it.
      vec3 toLamp = uLampB.xyz - vPos;
      float slope = .48 + (.89 * n.y + .79 * n.x) * smoothstep(.0, .35, nv);
      float folded = .076 + .5 * (slope + sqrt(slope * slope + .063));
      c = albedo * (warm * .18 + vec3(.57, .24, .085) * folded + .078 * uLampBC.rgb / (.8 + dot(toLamp, toLamp)));
    } else {
      // The scarf is the one colour everybody remembers: light decides how bright it is, hardly ever its hue.
      vec3 light = day + warm + uSunCol.rgb * through; float e = max(dot(light, vec3(.3, .5, .2)), 1e-4), k = 1.1 * pow(1. - exp(-(.95 + .4 * uStage.y) * e * uUp.w), 1.45);
      // Crests lean towards gold, folds towards red, as silk does.
      c = unshown(min(albedo * mix(vec3(1., .72, .6), vec3(1.04, 1.1, 1.1), k) * pow(light / e, vec3(.15)) * k, .96));
    }
    if (woven) {
      // A soft directional highlight along the fibres and a backlit selvage.
      float d = dot(cross(n, side), h), silk = exp2(-8. * d * d) * pow(nh, 4.);
      float hem = smoothstep(.91, 1., abs(vFine.x));
      c += vec3(.68, .204, .042) * open * (.84 * silk + .24 * hem + through * mix(.20, .038, uDown.w));
    }
  } else {
    c = moonlit(albedo, .74) * day + albedo * warm;
    if (lake) c += albedo * vec3(.105, .18, .29) * open * (.56 + .44 * n.x + .12 * n.y);
    float power = exp2(3. + 7. * gloss);
    float shine = lit * step(0., nl) * pow(nh, power) * (power + 8.) * .0085 * gloss * open;
    c += uSunCol.rgb * shine / (1. + .48 * shine);
    float f = .04 + .96 * pow(1. - nv, 5.);
    vec3 r = reflect(-v, n);
    c += mix(uDown.rgb * .5, sky(vec3(r.x, abs(r.y), r.z)) * .8, smoothstep(-.25, .2, r.y)) * f * gloss * .8 * open;
    // The sky breaks along the enamel. The lantern catches in polished joints.
    if (gloss > .25) {
      float edge = (1. - nv) * (1. - nv) * smoothstep(-.4, .72, n.x + n.y);
      c += vec3(.28, .51, .67) * gloss * open * (edge + .15 * exp2(-10. * abs(r.y - .29)));
      if (uLampBC.r > 0.) {
        vec3 p = uLampB.xyz - vPos;
        float d = dot(p, p) + .0001;
        c += uLampBC.rgb * (.12 * gloss * open) * pow(max(0., dot(r, p) * inversesqrt(d)), 56.) / (1. + 3. * d);
      }
    }
    // Tinted glass catches a ribbon of sky above the two warm LEDs.
    if (gloss > .99 && vColor.g > vColor.r) {
      vec3 eye = vec3(abs(vLocal.x), vLocal.yz) - vec3(.052, .174, -.11);
      c = c * .53 + vec3(.11, .042, .006) * exp2(-2100. * dot(eye, eye));
      c += vec3(.12, .25, .36) * exp2(-14. * abs(r.y + r.x * .23 - .39));
    }
    // Backlight wraps the outline.
    c += uSunCol.rgb * lit * pow(1. - nv, 3.) * smoothstep(-.1, .8, dot(-v, l)) * smoothstep(-.75, -.1, n.y) * .30 * open;
  }
  c += vColor.rgb * vGlow.x * 3.2 + albedo * vGlow.y;
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

/** Every vertex slides along the light until it meets the ground, so shadows drape over dunes. */
export const DRAPE = `
vec3 drape(vec3 p, out float t) {
  float k = .62 / max(uSun.y, .09); t = 0.;
  for (int i = 0; i < 7; i++) { vec3 q = p - uSun.xyz * t; t = max(0., t + (q.y - land(q.xz)) * k); }
  vec3 q = p - uSun.xyz * t;
  return vec3(q.x, land(q.xz) + .025, q.z);
}
`;
const SHADOW_VS = `${FRAME}${LAND}${LAND_UV}${RIG}${DRAPE}
uniform sampler2D tShade;
out vec3 vPos; out float vFade;
void main() {
  float t; vec3 p = place(aActor.x); vPos = drape(p, t);
  // What stands in the shade itself has none to give.
  vFade = aActor.z * exp(-t * .035) * smoothstep(.1, .6, textureLod(tShade, landUV(p.xz), 0.).r);
  gl_Position = uVP * vec4(vPos, 1.);
  gl_Position.z -= .00035 * gl_Position.w;
}`;
const SHADOW_FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tShade, tNoise; uniform float uShade;
${WEATHER}
in vec3 vPos; in float vFade; out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  vec3 v = vPos - uCam.xyz; float d = length(v);
  float lit = texture(tShade, landUV(vPos.xz)).r * overcast(vPos) * calm();
  color = vec4(mix(vec3(1.), shaded(vPos, vec3(0.)), lit * vFade * uShade * uSun.w * (1. - hazeAmount(vPos, v / d, d)) * (1. - clouded(vPos.y, d))), 1.);
}`;

// The same with the first lamp: shadows fan out from the campfire and dance with its flame.
const GLARE_VS = `${FRAME}${LAND}${RIG}
out vec3 vPos;
void main() {
  vec3 p = place(aActor.x), l = uLampA.xyz, d = p - l;
  // Whatever stands higher than the flame throws its shadow out to the edge of the light.
  d.y = min(d.y, -.055 * length(d.xz) - .02);
  float t = 1.;
  for (int i = 0; i < 6; i++) { vec3 q = l + d * t; t = max(1., t + (q.y - land(q.xz)) / (.04 - d.y) * .8); }
  vec3 q = l + d * t;
  vPos = vec3(q.x, land(q.xz) + .03, q.z);
  gl_Position = uVP * vec4(vPos, 1.);
  gl_Position.z -= .0004 * gl_Position.w;
}`;
const GLARE_FS = `${FRAME}${AIR}
uniform float uShade;
in vec3 vPos; out vec4 color;
void main() {
  vec3 a = uLampA.xyz - vPos; float d = length(a);
  vec3 fire = uLampAC.rgb * (.75 * a.y / d + .25) / (1. + d * d / (uLampA.w * uLampA.w));
  vec3 rest = mix(uDown.rgb, uUp.rgb, .92) + uSunCol.rgb * uSun.y + max(vec3(0.), lamps(vPos, vec3(0., 1., 0.)) - fire);
  color = vec4(mix(vec3(1.), pow(rest / (rest + fire), vec3(1. / 2.2)), .82 * uShade * exp(-d * .10)), 1.);
}`;
// Seen from the sun: covered or not, and how far along the light. Averages of both make soft shadows.
const PROFILE_VS = `precision highp float; precision highp int; precision highp sampler2D;${RIG}
uniform mat4 uLight; out float vDepth;
void main() {
  gl_Position = uLight * vec4(place(aActor.x), 1.);
  vDepth = gl_Position.z * .5 + .5;
}`;
const PROFILE_FS = `precision highp float; in float vDepth; out vec4 color; void main() { color = vec4(1., vDepth, 0., 1.); }`;

interface Mesh {
  vao: WebGLVertexArrayObject;
  count: number;
}
export interface Model extends Mesh {
  actors: Float32Array;
  buffer: WebGLBuffer;
  live: number;
  /** The same thing with fewer faces: for shadows, reflections and the distance. */
  lite?: Mesh;
  /** How many of the actors throw a shadow in the light of the first lamp too. */
  byFire?: number;
  /** Only the shadow is drawn: the thing itself has a shader of its own, or a finer model. */
  unseen?: boolean;
  /** Something coarser throws the shadow. */
  airy?: boolean;
  /** Only a few pixels tall: the light mesh will do. */
  tiny?: boolean;
  /** Too far from the water to be worth drawing upside down. */
  dry?: boolean;
}

/** Draws every jointed thing: one bone texture, one draw call per model. */
export class Cast {
  private program: Program;
  private shadow: Program;
  private glare: Program;
  private outline: Program;
  private bones = new Float32Array(WIDTH * 3 * ROWS * 4);
  private texture: WebGLTexture;
  private used = 0;
  models: Model[] = [];
  /** Strength of cast shadows. Too small to see from afar, they fade out and cost nothing. */
  shade = 1;

  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "cast");
    this.shadow = program(gl, SHADOW_VS, SHADOW_FS, "shadow");
    this.outline = program(gl, PROFILE_VS, PROFILE_FS, "profile");
    this.glare = program(gl, GLARE_VS, GLARE_FS, "glare");
    this.texture = texture(gl, "tBones", [gl.RGBA32F, gl.RGBA, gl.FLOAT], WIDTH * 3, ROWS, this.bones, {
      linear: false,
    });
    texture(gl, "tPrint", [gl.R8, gl.RED, gl.UNSIGNED_BYTE], 1, 1, new Uint8Array(1));
  }
  /** Reserves bones for one performer and returns the first index. */
  reserve(n: number) {
    const at = this.used;
    this.used += n;
    if (this.used > WIDTH * ROWS) throw Error("Too many bones");
    return at;
  }
  set(bone: number, m: M4) {
    const o = (((bone / WIDTH) | 0) * WIDTH + (bone % WIDTH)) * 12,
      b = this.bones;
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) b[o + r * 4 + c] = m[c * 4 + r];
  }
  add(shape: Shape, actors: number, lite?: Shape): Model {
    const gl = this.gl,
      data = new Float32Array(actors * 4),
      store = buffer(gl, data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW),
      model: Model = { ...this.mesh(shape, store), actors: data, buffer: store, live: actors, lite: lite && this.mesh(lite, store) };
    this.models.push(model);
    return model;
  }
  private mesh(shape: Shape, actors: WebGLBuffer): Mesh {
    const gl = this.gl,
      n = shape.data.length / 12,
      bytes = new ArrayBuffer(n * 24),
      floats = new Float32Array(bytes),
      signed = new Int8Array(bytes),
      whole = new Uint8ClampedArray(bytes),
      { data: d, fine, labels } = shape;
    for (let i = 0; i < n; i++) {
      const o = i * 12,
        b = i * 24;
      for (let k = 0; k < 3; k++) {
        floats[i * 6 + k] = d[o + k];
        signed[b + 12 + k] = Math.round(d[o + 3 + k] * 127);
        // Colours are stored as square roots: more precision in the darks.
        whole[b + 16 + k] = Math.sqrt(d[o + 6 + k]) * 255;
      }
      signed[b + 15] = labels.get(i) ?? 0;
      whole[b + 19] = d[o + 9] * 255;
      whole[b + 20] = d[o + 10] * 255;
      whole[b + 21] = d[o + 11];
      // 0 marks cloth. Seams further than 3 cm away do not matter.
      const seam = fine[i * 2] ?? 1;
      whole[b + 22] = seam === CLOTH ? 0 : 1 + Math.min(1, Math.abs(seam) / 0.03) * 254;
      whole[b + 23] = (fine[i * 2 + 1] ?? 1) * 255;
    }
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    buffer(gl, bytes);
    const attribute = (at: number, size: number, type: number, normalized: boolean, offset: number) => {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, normalized, 24, offset);
    };
    attribute(0, 3, gl.FLOAT, false, 0);
    attribute(1, 4, gl.BYTE, true, 12);
    attribute(2, 4, gl.UNSIGNED_BYTE, true, 16);
    attribute(3, 4, gl.UNSIGNED_BYTE, false, 20);
    gl.bindBuffer(gl.ARRAY_BUFFER, actors);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(4, 1);
    buffer(gl, n > 65535 ? new Uint32Array(shape.index) : new Uint16Array(shape.index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao, count: shape.index.length };
  }
  upload() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + UNITS.tBones);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    const rows = Math.ceil(this.used / WIDTH);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDTH * 3, rows, gl.RGBA, gl.FLOAT, this.bones);
    for (const m of this.models) {
      if (!m.live) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.actors);
    }
  }
  /** `among` says how many actors of a model take part. */
  private each(lite: boolean, among: (m: Model) => number) {
    const gl = this.gl;
    for (const m of this.models) {
      const n = Math.min(m.live, among(m));
      if (!n) continue;
      const { vao, count } = ((lite || m.tiny) && m.lite) || m;
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, n);
    }
  }
  draw(mirrored = false) {
    this.program.use();
    this.each(mirrored, (m) => (m.unseen || (mirrored && m.dry) ? 0 : m.live));
  }
  /**
   * Multiplies the ground by the shaded colour. One bit of the stencil per light keeps
   * overlapping parts from darkening twice.
   */
  drawShadows(fire = false) {
    if (this.shade < 0.01) return;
    const gl = this.gl,
      pass = (p: Program, bit: number, among: (m: Model) => number) => {
        gl.uniform1f(p.use().u("uShade"), this.shade);
        gl.stencilMask(bit);
        gl.stencilFunc(gl.NOTEQUAL, bit, bit);
        this.each(true, among);
      };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    pass(this.shadow, 1, (m) => (m.airy ? 0 : m.live));
    if (fire) pass(this.glare, 2, (m) => m.byFire ?? 0);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.stencilMask(255);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
  }
  /** Draws everything as the light sees it, into whatever is bound. */
  profile(light: M4) {
    this.gl.uniformMatrix4fv(this.outline.use().u("uLight"), false, light);
    this.each(true, (m) => (m.airy ? 0 : m.live));
  }
  /** With land under everybody's feet there are shadows on it. */
  ready = (land: boolean) => this.program.ready() && (land ? this.shadow : this.outline).ready();
}
