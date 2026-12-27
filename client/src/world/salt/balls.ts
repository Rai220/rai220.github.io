import { buffer, program, texture, type GL, type Program } from "../gl";
import { AIR, FRAME, LAND_UV } from "../glsl";
import { abs, hypot, PI, TAU, type V3 } from "../math";
import type { Experiment } from "./experiment";
import { COUNT, RADIUS } from "./marbles";

const R = RADIUS.toFixed(2),
  /** Metres and texels of the square map that carries shade and colour of the balls over the ground. */
  SPAN = 128,
  TEXELS = 512,
  /** Seconds a track stays in the salt. */
  LASTING = 60,
  FLOATS = 24;

// Only the half that faces the lens is drawn; its mesh always looks at the camera.
const VS = `${FRAME}${LAND_UV}
layout(location = 0) in vec2 aCap;    // share of the visible angle, angle around
layout(location = 1) in vec4 iAt;     // centre, coat: 0 black, 1 orange, 2 or 3 while the other one spreads
layout(location = 2) in vec4 iTurn;   // orientation
layout(location = 3) in vec4 iFrom;   // where on the ball the new coat began, how far it has rolled since
layout(location = 4) in vec4 iAxis;   // what it rolls about; 1 while it crushes the crust
layout(location = 5) in vec4 iNearA;  // neighbours between this ball and the sun, relative to its centre
layout(location = 6) in vec4 iNearB;
uniform sampler2D tShade;
out vec3 vPos; flat out vec3 vMid; flat out vec4 vTurn, vFrom, vAxis, vNearA, vNearB; flat out float vCoat, vLit;
void main() {
  vec3 f = uCam.xyz - iAt.xyz; float d = length(f); f /= d;
  vec3 s = normalize(cross(vec3(0., 1., 0.), f)), t = cross(f, s);
  float a = aCap.x * acos(${R} / d), wide = sin(a) * (1. + .003 * step(.99, aCap.x));
  vPos = iAt.xyz + ${R} * (cos(a) * f + wide * (cos(aCap.y) * s + sin(aCap.y) * t));
  vMid = iAt.xyz; vCoat = iAt.w; vTurn = iTurn; vFrom = iFrom; vAxis = iAxis; vNearA = iNearA; vNearB = iNearB;
  vLit = textureLod(tShade, landUV(iAt.xz), 0.).r;
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tBalls;
uniform vec4 uMap;
in vec3 vPos; flat in vec3 vMid; flat in vec4 vTurn, vFrom, vAxis, vNearA, vNearB; flat in float vCoat, vLit;
out vec4 color;
vec3 body(vec3 v) { return v + 2. * cross(-vTurn.xyz, cross(-vTurn.xyz, v) + vTurn.w * v); }
// How deep inside the freshly dyed strip a point of the ball lies, in radians.
float dyed(vec3 l) {
  vec3 a = vAxis.xyz, d = vFrom.xyz, s = cross(d, a);
  float across = asin(clamp(dot(l, a), -1., 1.)), along = atan(dot(l, s), dot(l, d));
  along += along < 0. ? 6.2832 : 0.;
  float past = min(max(0., along - vFrom.w), 6.2832 - along);
  float rag = .10 * sin(l.x * 9. + 2. * sin(l.z * 7.)) + .07 * sin(l.y * 17. + l.x * 5.);
  return mix(.30, 1.8, vFrom.w * vFrom.w / 39.5) + rag - length(vec2(across, past * cos(across)));
}
float shade(vec4 o, vec3 p) {
  if (o.w < .5) return 1.;
  vec3 q = o.xyz - p; float b = dot(q, uSun.xyz);
  return b < 0. ? 1. : smoothstep(${(RADIUS - 0.03).toFixed(2)}, ${(RADIUS + 0.03).toFixed(2)}, sqrt(max(0., dot(q, q) - b * b)));
}
void main() {
  // The exact sphere behind the coarse mesh.
  vec3 d = normalize(vPos - uCam.xyz), o = uCam.xyz - vMid; float b = dot(o, d), c2 = dot(o, o) - ${(RADIUS * RADIUS).toFixed(3)};
  vec3 q = o + d * (-b - sqrt(max(0., b * b - c2))), n = normalize(q), p = vMid + n * ${R}, v = -d, l = body(n);
  float px = fwidth(l.x) + fwidth(l.y) + fwidth(l.z);
  float belt = smoothstep(.125 + px * .5, .125 - px * .5, abs(l.y)), eye = smoothstep(.955 - px * .3, .955 + px * .3, abs(l.y));
  vec3 black = vec3(.012, .018, .030), orange = vec3(.98, .088, .010);
  bool warm = vCoat == 1. || vCoat == 3.;
  vec3 coat = warm ? orange : black;
  if (vCoat > 1.5) { float w = dyed(l); coat = mix(warm ? black : orange, coat, smoothstep(-.03, .03, w)); }
  vec3 albedo = mix(coat, vec3(.88, .78, .62), max(belt, eye));

  vec3 sun = uSunCol.rgb * vLit * shade(vNearA, p) * shade(vNearB, p);
  float nl = dot(n, uSun.xyz), nv = max(0., dot(n, v));
  // White salt throws light back up, except where the ball itself keeps it dark.
  vec4 m = texture(tBalls, (p.xz + n.xz * .9 - uMap.xy) * uMap.z);
  float low = .5 - .5 * n.y, near = smoothstep(-1.02, -.35, n.y);
  vec3 salt = (uSunCol.rgb * uSun.y * vLit + uUp.rgb) * .74;
  vec3 bounce = salt * near * mix(.35, 1., smoothstep(-.9, .5, dot(n, normalize(vec3(uSun.x, 0., uSun.z)))));
  float open = 1. - .75 * m.a * (.35 + .65 * low);
  vec3 c = albedo * (sun * max(0., nl * .93 + .07) + mix(uUp.rgb * 1.1, bounce, low) * open);
  vec3 r = reflect(-v, n), h = normalize(v + uSun.xyz);
  float f = .045 + .955 * pow(1. - nv, 5.);
  c += mix(salt * .55 * near, sky(vec3(r.x, abs(r.y), r.z)), smoothstep(-.12, .12, r.y)) * f * open * .85;
  float nh = max(0., dot(n, h));
  c += sun * step(0., nl) * (pow(nh, 900.) * 9. + pow(nh, 70.) * .16);
  color = vec4(finish(haze(c, p)), 1.);
}`;

// Four things in one small map of the ground. Red: how deep in the shade of a ball, stored as a distance
// so that the ground can draw a sharp edge. Green: orange light from the balls. Blue: crust they have
// crushed. Alpha: sky they hide. It is drawn before the frame block is filled, hence a sun of its own.
const MAP_VS = `precision highp float; precision highp int;
layout(location = 1) in vec4 iAt;
layout(location = 4) in vec4 iAxis;
layout(location = 7) in vec3 iGround;  // height under the ball and its slope
uniform vec4 uMap; uniform vec3 uTo; uniform int uLayer; // 0 light, 1 tracks, 2 wind that fills the tracks
out vec3 vAt; flat out vec3 vUp; flat out float vWarm;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float up = max(0., iAt.y - iGround.x), flatLen = length(uTo.xz), t = up * flatLen / uTo.y, tail = ${R} / uTo.y + 1.4;
  vec2 away = -uTo.xz / flatLen, side = vec2(-away.y, away.x), at = away * mix(-4.2, max(4.2, t + tail), q.x) + side * mix(-4.2, 4.2, q.y);
  if (uLayer == 1) at = (q * 2. - 1.) * iAxis.w;
  vAt = vec3(at.x, iGround.x - iAt.y + dot(iGround.yz, at), at.y); vUp = vec3(-iGround.y, 1., -iGround.z) / sqrt(1. + dot(iGround.yz, iGround.yz));
  vWarm = iAt.w == 1. || iAt.w == 3. ? 1. : 0.;
  gl_Position = vec4(uLayer == 2 ? q * 2. - 1. : (iAt.xz + at - uMap.xy) * uMap.z * 2. - 1., 0., 1.);
}`;
const MAP_FS = `precision highp float; precision highp int;
uniform vec4 uMap; uniform vec3 uTo; uniform int uLayer;
in vec3 vAt; flat in vec3 vUp; flat in float vWarm; out vec4 color;
void main() {
  if (uLayer == 1) { color = vec4(0., 0., smoothstep(1., .45, length(vAt.xz)), 0.); return; }
  if (uLayer == 2) { color = vec4(0., 0., 1. / 255., 0.); return; }
  float d = length(vAt), t = -dot(vAt, uTo), off = sqrt(max(0., d * d - t * t));
  float dark = clamp(.5 + (${R} - off) / uMap.w, 0., 1.) * smoothstep(-.3, .3, t);
  float k = max(0., ${(RADIUS * RADIUS).toFixed(3)} * max(0., -dot(vAt, vUp)) / (d * d * d) - .035);
  color = vec4(dark, vWarm * min(1., k * 1.6), 0., k);
}`;

/** Draws the balls, and before that the map of what they do to the light on the ground. */
export class Balls {
  private program: Program;
  private shades: Program;
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private data = new Float32Array(COUNT * (FLOATS + 3));
  private count: number;
  private target: WebGLFramebuffer;
  private seen: V3 = [0, 0, 0];
  private stale = false;
  /** Seconds until the wind has filled the last track, and since it last blew. */
  private worn = 0;
  private wind = 0;
  readonly map: Float32Array;

  constructor(
    private gl: GL,
    private game: Experiment,
    x: number,
    z: number,
    private level: number,
  ) {
    this.program = program(gl, VS, FS, "balls");
    this.shades = program(gl, MAP_VS, MAP_FS, "ball shades");
    this.map = new Float32Array([x - SPAN / 2, z - SPAN / 2, 1 / SPAN, 1.5]);
    const cap: number[] = [0, 0],
      index: number[] = [],
      rings = [0.34, 0.64, 0.86, 1],
      around = 28;
    rings.forEach((r, j) => {
      for (let i = 0; i < around; i++) {
        cap.push(r, (i / around) * TAU);
        const a = 1 + (j - 1) * around + i,
          b = 1 + (j - 1) * around + ((i + 1) % around),
          c = 1 + j * around + i,
          d = 1 + j * around + ((i + 1) % around);
        if (j) index.push(a, c, b, b, c, d);
        else index.push(0, c, d);
      }
    });
    this.count = index.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(cap));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.store = buffer(gl, this.data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 7; k++) {
      gl.enableVertexAttribArray(k + 1);
      gl.vertexAttribPointer(k + 1, k < 6 ? 4 : 3, gl.FLOAT, false, (FLOATS + 3) * 4, k * 16);
      gl.vertexAttribDivisor(k + 1, 1);
    }
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    const t = texture(gl, "tBalls", [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], TEXELS, TEXELS, null);
    this.target = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Packs the balls for the graphics card and redraws their map. Costs nothing while they sleep. */
  update(sun: V3, moved: boolean) {
    const gl = this.gl;
    if (!moved && hypot(sun[0] - this.seen[0], sun[1] - this.seen[1], sun[2] - this.seen[2]) < 1e-4) return;
    this.seen = [...sun];
    const { game, data } = this,
      { p, q, v, held } = game.balls,
      { coat, next, wet, from, axis, pits } = game,
      near = 4 * RADIUS * RADIUS;
    for (let i = 0; i < COUNT; i++) {
      const o = i * (FLOATS + 3),
        a = i * 3,
        drying = wet[i] < 1;
      data[o] = p[a];
      data[o + 1] = p[a + 1];
      data[o + 2] = p[a + 2];
      data[o + 3] = drying ? 2 + next[i] : coat[i];
      for (let k = 0; k < 4; k++) data[o + 4 + k] = q[i * 4 + k];
      for (let k = 0; k < 3; k++) {
        data[o + 8 + k] = from[a + k];
        data[o + 12 + k] = axis[a + k];
      }
      data[o + 11] = wet[i] * 2 * PI;
      const rolls = held[i] === 1 && v[a] ** 2 + v[a + 2] ** 2 > 1;
      data[o + 15] = rolls ? 1 : 0;
      if (rolls) this.worn = LASTING;
      // At most two neighbours can put this ball in the shade; keep the ones that cover it most.
      let first = near,
        second = near;
      data[o + 19] = data[o + 23] = 0;
      for (let m = 0, b = 0; m < COUNT; m++, b += 3) {
        const x = p[b] - p[a],
          y = p[b + 1] - p[a + 1],
          z = p[b + 2] - p[a + 2];
        if (abs(x) > 14 || abs(z) > 14 || m === i) continue;
        const t = x * sun[0] + y * sun[1] + z * sun[2];
        if (t <= 0) continue;
        const off = x * x + y * y + z * z - t * t;
        if (off >= second) continue;
        if (off < first) {
          for (let k = 0; k < 4; k++) data[o + 20 + k] = data[o + 16 + k];
          second = first;
          first = off;
          data[o + 16] = x;
          data[o + 17] = y;
          data[o + 18] = z;
          data[o + 19] = 1;
        } else {
          second = off;
          data[o + 20] = x;
          data[o + 21] = y;
          data[o + 22] = z;
          data[o + 23] = 1;
        }
      }
      pits.sample(p[a], p[a + 2]);
      data[o + 24] = this.level + pits.h;
      data[o + 25] = pits.gx;
      data[o + 26] = pits.gz;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    this.stale = true;
  }
  /** Lets the tracks fade. */
  blow(dt: number) {
    if (this.worn <= 0) return;
    this.worn -= dt;
    this.wind += dt;
  }

  /** Runs before the picture. */
  shade = () => {
    const fills = this.wind > LASTING / 255;
    if (!this.stale && !fills) return;
    const gl = this.gl,
      s = this.shades.use(),
      layer = (k: number, n: number) => {
        gl.uniform1i(s.u("uLayer"), k);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      };
    gl.uniform4fv(s.u("uMap"), this.map);
    gl.uniform3fv(s.u("uTo"), this.seen);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.viewport(0, 0, TEXELS, TEXELS);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.vao);
    if (this.stale) {
      // Shade and colour: the strongest wins. Lost sky adds up. Tracks stay from frame to frame.
      gl.colorMask(true, true, false, true);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendEquationSeparate(gl.MAX, gl.FUNC_ADD);
      layer(0, COUNT);
      gl.colorMask(false, false, true, false);
      layer(1, COUNT);
      this.stale = false;
    }
    if (fills) {
      this.wind -= LASTING / 255;
      gl.colorMask(false, false, true, false);
      gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
      layer(2, 1);
    }
    gl.colorMask(true, true, true, true);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  draw = () => {
    const gl = this.gl,
      s = this.program.use();
    gl.uniform4fv(s.u("uMap"), this.map);
    gl.bindVertexArray(this.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, COUNT);
  };
  ready = () => this.program.ready() && this.shades.ready();
}
