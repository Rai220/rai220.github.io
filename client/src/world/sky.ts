import galaxyUrl from "./galaxy.webp?url";
import { buffer, program, texture, UNITS, type GL, type Program } from "./gl";
import { AIR, FRAME, SKY } from "./glsl";
import { spare, type Job } from "./idle";
import { abs, add, cos, exp, floor, max, min, norm, PI, polar, random, sin, smooth, sqrt, type V3 } from "./math";
import { BAND, GALAXY, STAR_BYTES, starfield } from "./stars";

const VS = `${FRAME}${SKY}
uniform mat4 uRay;
out vec3 vDir; flat out vec3 vTint;
void main() {
  vTint = veilTint();
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  vec4 q = uRay * vec4(p, 1., 1.);
  vDir = q.xyz / q.w - uCam.xyz;
  gl_Position = vec4(p, 1., 1.);
}`;

const vec = (v: V3) => `vec3(${v.map((c) => c.toFixed(6)).join()})`;
/** Radius of the moon in radians. A little larger than life, as everybody remembers it. */
const MOON = 0.0185;

const FS = `${FRAME}${AIR}
uniform sampler2D tNoise, tGalaxy, tMoon;
uniform vec4 uMeteor[2]; // head and brightness, end of the trail
in vec3 vDir; flat in vec3 vTint;
out vec4 color;
/** The Milky Way, painted offline in its own coordinates. */
vec3 galaxy(vec3 d) {
  vec3 g = d * mat3(${GALAXY.map(vec).join()});
  if (abs(g.z) > .37) return vec3(0.);
  float l = atan(g.y, g.x) * 57.29578, b = asin(g.z) * 57.29578;
  vec2 q = vec2((l - ${BAND.from}.) / ${BAND.length}., .5 - b / ${BAND.half * 2}.);
  if (q.x <= 0. || q.x >= 1.) return vec3(0.);
  vec3 c = textureLod(tGalaxy, q, 0.).rgb;
  return c * c;
}
/** Lit from below the horizon, where the sun is; the rest glows faintly in the light of the earth. */
vec3 moon(vec3 d) {
  vec3 m = uMoon.xyz, side = normalize(cross(vec3(0., 1., 0.), m)), up = cross(m, side);
  vec2 q = vec2(-dot(d, side), dot(d, up)) / ${MOON};
  float r = dot(q, q);
  if (r > 1.2) return vec3(0.);
  float z = sqrt(max(0., 1. - r));
  float ground = textureLod(tMoon, q * .5 + .5, .7).r;
  vec3 l = normalize(vec3(-dot(uDisc.xyz, side), dot(uDisc.xyz, up), -.50));
  float lit = smoothstep(-.04, .30, dot(vec3(q, z), l));
  vec3 c = vec3(1.5, 1.38, 1.18) * lit * ground + vec3(.030, .044, .058) * (.35 + .65 * ground) * (.55 + .45 * z);
  return c * smoothstep(1.04, .92, r);
}
vec3 day(vec3 d) {
  vec3 c = sky(d);
  float s = max(0., dot(d, uDisc.xyz));
  float halo = uGlow.w * (.55 * pow(s, 700.) + .20 * pow(s, 60.) + .05 * pow(s, 9.));
  c = 1. - (1. - min(c, 1.)) * (1. - min(uGlow.rgb * halo, 1.)) + max(c - 1., 0.);
  c += uSunCol.w * vec3(3.2, 3., 2.5) * smoothstep(.99962, .99974, s) * smoothstep(-.012, .004, d.y);
  if (uDown.w > .001 && d.y > -.02) {
    float m = max(0., dot(d, uMoon.xyz)), thick = smoothstep(.0, .26, d.y);
    // Air near the horizon swallows the faint light, the blue part first.
    vec3 band = galaxy(d) * mix(vec3(.34, .22, .13), vec3(1.), thick) * pow(uDown.w, 4.);
    c += band * .24 * (1. - .8 * uMoon.w * pow(m, 60.));
    c += uMoon.w * vec3(.20, .30, .44) * (.16 * pow(m, 900.) + .075 * pow(m, 90.) + .035 * pow(m, 14.));
    if (m > .9994) c += moon(d) * uMoon.w;
    if (uMeteor[0].w > 0.) {
      vec3 a = uMeteor[0].xyz, trail = uMeteor[1].xyz - a;
      float t = clamp(dot(d - a, trail) / dot(trail, trail), 0., 1.), w = length(d - a - trail * t);
      c += uDown.w * uMeteor[0].w * vec3(.85, .95, 1.) * (1. - t) * (1. - t) * exp(-w * w * mix(1.6e6, 6e6, t));
    }
  }
  // High thin cloud, lit from the sun side.
  if (d.y > .015) {
    vec2 p = d.xz / (d.y + .16);
    float a = texture(tNoise, p * vec2(.13, .055) + uCam.w * .0006).r, b = texture(tNoise, p * vec2(.43, .16) - uCam.w * .0009).a;
    float w = smoothstep(.50, .80, a * .66 + b * .44) * smoothstep(.02, .25, d.y) * (1. - .8 * uDown.w);
    c = mix(c, mix(c * 1.12, cloudLit(d), .45), w * .42);
  }
  if (uFog.w > 0.) {
    // Above us the cloud is a ceiling that runs out into the clear strip over the horizon.
    float below = uRes.z - uCam.y, white = below > 0. ? exp(-.0045 * below / max(d.y, .001)) : d.y < 0. ? 1. - exp(.085 * below / -d.y) : 1.;
    c = mix(c, inside(d), uFog.w * white);
  }
  return c;
}
/** The sunrise above the clouds, painted on the picture plane: a large disc, its glow, and high ice cloud fanning out of it. */
vec3 sunrise(vec3 d) {
  vec2 t = d.xy / max(-d.z, .2), sun = uDisc.xy / max(-uDisc.z, .2), s = t - sun;
  float r = length(s), near = smoothstep(.62, 0., r);
  vec3 c = shown(sky(d));
  // Streaks are straight in polar coordinates around a point below the sun; noise bends and tears them.
  vec2 o = (t - vec2(sun.x + .05, -.1)) * vec2(1., 1.25), q = vec2(atan(o.y, o.x), log(length(o) + .05));
  vec4 bend = texture(tNoise, q * vec2(.62, .36) + vec2(.3, uCam.w * .0004)) - .5;
  q += bend.ar * vec2(.05, .45);
  float a = texture(tNoise, vec2(q.x * 1.9 + .5, q.y * .375)).r, b = texture(tNoise, q * vec2(3.5, .7)).a,
    ahead = texture(tNoise, vec2(q.x * 1.9 + .5, q.y * .375 - .035)).r;
  float ice = smoothstep(-.04, .52, (a - .5) * 1.3 + bend.r * 1.2 + .03) * (.42 + .6 * b) * smoothstep(.02, .2, t.y);
  vec3 lit = mix(vec3(1., .77, .60), vec3(1., .95, .80), near),
    shade = mix(c * mix(vec3(.80, .84, .94), vec3(.84, .70, .82), smoothstep(0., .3, s.x)), vec3(.93, .70, .60), (.30 + .25 * near) * smoothstep(.35, 0., s.x));
  c = mix(c, mix(shade, lit, smoothstep(.36, .72, .5 + (a - ahead) * 3. + near * .12)), clamp(ice, 0., 1.) * .72);
  float glow = exp(-r * 7.) * .62 + exp(-r * 2.6) * .16;
  c = 1. - (1. - c) * (1. - mix(vec3(1., .52, .30), vec3(1., .88, .62), uStage.z) * glow * (.5 + .5 * uStage.z));
  c *= mix(vec3(1.), vec3(.60, .70, .78), smoothstep(.04, .14, t.y - sun.y));
  float soft = .0035 + fwidth(r);
  // Low, it glows like an ember through the dimness of the early sky.
  vec3 disc = mix(vec3(1., .56, .30), vec3(1., .988, .93), uStage.z) / first(vec3(1.));
  c = mix(c, disc, smoothstep(.052 + soft, .052 - soft, r));
  return uFog.w > 0. ? mix(c, shown(inside(d)), uFog.w) : c;
}
void main() {
  vec3 d = normalize(vDir), c = vec3(0.);
  if (uStage.y < 1.) c = finish(day(d));
  if (uStage.y > 0.) c = mix(c, paint(sunrise(d), vTint), uStage.y);
  color = vec4(c, 1.);
}`;

// Every star is a small soft spot, never narrower than the pixel grid can hold, so nothing
// sparkles or crawls when the camera moves. What a spot gains in width it loses in light.
const STAR_VS = `${FRAME}
layout(location = 0) in vec3 aDir;
layout(location = 1) in vec4 aStar; // brightness, size, warmth, seed
uniform float uGrain; // picture elements per CSS pixel
out vec3 vTint; out float vSigma, vReach;
void main() {
  float low = max(0., aDir.y), seed = aStar.w * 61.;
  // Dusk lets the bright ones through first.
  float light = max(0., aStar.x * 3.4 - (1. - uDown.w) * 1.15) * smoothstep(0., .5, uDown.w) * smoothstep(-.005, .16, low) * (1. - uFog.w);
  float restless = .05 + .22 * exp(-low * 7.);
  light *= 1. + restless * (sin(uCam.w * (2.1 + aStar.w * 3.) + seed) + .6 * sin(uCam.w * (5.3 + aStar.w * 2.) + seed * 2.3));
  float want = aStar.y * 2. * uGrain, s = max(want, .58);
  light *= want * want / (s * s);
  vec3 tint = aStar.z < .3 ? mix(vec3(.62, .77, 1.), vec3(.96, .97, 1.), aStar.z / .3) : mix(vec3(1., .96, .9), vec3(1., .66, .38), (aStar.z - .3) / .7);
  vTint = tint * light * mix(vec3(1., .78, .56), vec3(1.), smoothstep(.02, .3, low));
  vSigma = s;
  vReach = s * (light > 1. ? 7. : 3.2) + 1.;
  gl_PointSize = 2. * vReach;
  gl_Position = light < .012 ? vec4(2., 2., 2., 1.) : (uVP * vec4(uCam.xyz + aDir * 900., 1.)).xyww;
}`;
const STAR_FS = `${FRAME}${AIR}
in vec3 vTint; in float vSigma, vReach; out vec4 color;
void main() {
  vec2 q = (gl_PointCoord - .5) * 2. * vReach;
  float r = dot(q, q), s = vSigma * vSigma, bright = max(vTint.r, vTint.b);
  // Bright ones carry a faint glow around the core.
  float spot = exp(-.5 * r / s) + (bright > 1. ? .035 * exp(-.055 * r / s) : 0.);
  color = vec4(vTint * spot * (1. - .8 * veiled()), 1.);
}`;

/** Seas of the near side: longitude, latitude, radius in degrees, darkness. */
const SEAS = [
  [-16, 33, 17, 1], [17, 27, 10, 1], [31, 8.5, 12, 1], [59, 17, 7, 1], [51, -8, 11, 0.8], [35, -15, 5, 0.85], [-17, -21, 10, 0.75], [-38, -24, 6, 0.95], [-57, 18, 15, 0.85], [-48, 2, 13, 0.75], [-30, 7, 9, 0.7], [-23, -10, 6, 0.7], [4, 13, 5, 0.6], [-28, 56, 8, 0.6], [2, 57, 8, 0.6], [28, 56, 7, 0.5],
];
/** Brightness of the moon as we see it from here: dark seas, bright rays around three young craters. */
function moonTexture(gl: GL) {
  const N = 80, data = new Uint8Array(N * N), D = PI / 180,
    at = (lon: number, lat: number): V3 => [sin(lon * D) * cos(lat * D), sin(lat * D), cos(lon * D) * cos(lat * D)],
    seas = SEAS.map(([lon, lat, r, k]) => [at(lon, lat), r * D, k] as const),
    craters = [[-11, -43, 0.42, 0.3], [-20, 10, 0.13, 0.2], [-38, 8, 0.09, 0.16]].map(([lon, lat, reach, k]) => [at(lon, lat), reach, k] as const);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1, z = sqrt(max(0, 1 - x * x - y * y)),
        far = (c: V3) => sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2),
        ragged = 0.12 * sin(x * 13 + 2 * sin(y * 9)) + 0.1 * sin(y * 21 + 3 * sin(x * 11));
      let light = 0;
      for (const [c, size, k] of seas) light = min(light, -0.4 * k * smooth(1.35, 0.45, far(c) / size - ragged));
      for (const [c, reach, k] of craters) {
        const a = Math.atan2(y - c[1], x - c[0]);
        light += k * exp(-far(c) / reach) * (0.45 + 0.55 * max(0, sin(a * 9 + 2 * sin(a * 4))) ** 2);
      }
      data[j * N + i] = 255 * min(1, 0.74 + light);
    }
  texture(gl, "tMoon", [gl.R8, gl.RED, gl.UNSIGNED_BYTE], N, N, data, { mips: true });
}

export class Sky {
  private program: Program;
  private points: Program;
  private empty: WebGLVertexArrayObject;
  private stars: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private count = 0;
  private meteor = new Float32Array(8);
  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "sky");
    this.points = program(gl, STAR_VS, STAR_FS, "stars");
    this.empty = gl.createVertexArray()!;
    this.stars = gl.createVertexArray()!;
    gl.bindVertexArray(this.stars);
    this.store = buffer(gl, 4);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, STAR_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, STAR_BYTES, 8);
    gl.bindVertexArray(null);
    moonTexture(gl);
    spare(this.night());
  }
  /** The Milky Way and the stars. Nobody sees them before dusk. */
  private *night(): Job {
    const gl = this.gl,
      band = texture(gl, "tGalaxy", [gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE], 1, 1, new Uint8Array(4)),
      image = new Image();
    let state = "loading";
    image.src = galaxyUrl;
    image.decode().then(() => (state = "there"), () => (state = "lost"));
    while (state === "loading" || !this.points.ready()) yield true;
    if (state === "lost") return yield* this.scatter(null);
    gl.activeTexture(gl.TEXTURE0 + UNITS.tGalaxy);
    gl.bindTexture(gl.TEXTURE_2D, band);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    yield;
    const small = document.createElement("canvas"), c = small.getContext("2d", { willReadFrequently: true })!;
    small.width = 220;
    small.height = 110;
    c.drawImage(image, 0, 0, small.width, small.height);
    const map = c.getImageData(0, 0, small.width, small.height);
    yield;
    yield* this.scatter(map);
  }
  private *scatter(map: ImageData | null): Job {
    const gl = this.gl, { bytes, count } = yield* starfield(map);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    this.count = count;
  }
  /** About twice a minute something small burns up over the valley. */
  private fall(time: number) {
    const EVERY = 27, turn = floor(time / EVERY), rnd = random(turn * 7919 + 13);
    rnd();
    const since = time - turn * EVERY - 6 - rnd() * 16, life = 0.75 + rnd() * 0.5, m = this.meteor;
    m[3] = 0;
    if (since < 0 || since > life) return;
    const azimuth = 158 + rnd() * 44, from = polar(azimuth, 20 + rnd() * 12), way = polar(azimuth + (rnd() - 0.5) * 30, 2 + rnd() * 8),
      t = since / life, head = norm(add(from, add(way, from, -1), t * 0.62)), tail = norm(add(from, add(way, from, -1), max(0, t - 0.34) * 0.62));
    m.set([...head, 2.2 * sin(PI * min(1, t * 1.15)) ** 0.7, ...tail, 0]);
    if (abs(t - 1) < 0.02) m[3] *= 0.3;
  }
  /** `grain`: how many picture elements one CSS pixel has. */
  draw(ray: Float32Array, time: number, stars: number, grain: number) {
    const gl = this.gl,
      p = this.program.use();
    this.fall(time);
    gl.uniformMatrix4fv(p.u("uRay"), false, ray);
    gl.uniform4fv(p.u("uMeteor"), this.meteor);
    gl.bindVertexArray(this.empty);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.CULL_FACE);
    if (stars > 0.01 && this.count) {
      gl.uniform1f(this.points.use().u("uGrain"), grain);
      gl.bindVertexArray(this.stars);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, this.count);
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
  }
  ready = () => this.program.ready();
}
