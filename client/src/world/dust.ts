import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND, LAND_UV } from "./glsl";
import { hypot, type V3 } from "./math";

const STRIDE = 12,
  ROWS = 8; // so that sand on a slope can follow the ground

const VS = `${FRAME}${LAND}
layout(location = 0) in vec4 aAt;    // place, half width
layout(location = 1) in vec4 aShape; // direction of the width (x, z), height, kind: 0 puff, 1 plume over a crest, 2 sand running down a slope
layout(location = 2) in vec4 aLook;  // opacity, seed, height of the ground
out vec2 vQ; out vec3 vPos; out vec4 vLook; out float vKind;
void main() {
  vQ = vec2(gl_VertexID & 1, float(gl_VertexID >> 1) / ${ROWS}.) * 2. - 1.;
  vec3 p = aAt.xyz, side = vec3(aShape.x, 0., aShape.y), up = vec3(0., 1., 0.);
  if (aShape.w < .5) {
    vec3 v = normalize(p - uCam.xyz);
    side = normalize(vec3(-v.z, 0., v.x)); up = cross(side, v);
    p += (side * vQ.x + up * vQ.y) * aAt.w;
  } else if (aShape.w < 1.5) p += side * vQ.x * aAt.w + up * (vQ.y * .5 + .5) * aShape.z;
  else {
    p += side * vQ.x * aAt.w + vec3(side.z, 0., -side.x) * (.5 - vQ.y * .5) * aShape.z;
    p.y = land(p.xz) + .05;
  }
  vPos = p; vLook = aLook; vKind = aShape.w;
  gl_Position = uVP * vec4(p, 1.);
  // From afar the ground is drawn more coarsely than it is.
  if (aShape.w > 1.5) gl_Position.z -= .0004 * gl_Position.w;
}`;
const FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tNoise, tShade;
in vec2 vQ; in vec3 vPos; in vec4 vLook; in float vKind; out vec4 color;
void main() {
  float a, t = uCam.w, seed = vLook.y;
  if (vKind < .5) {
    float d = max(0., 1. - dot(vQ, vQ));
    a = d * d * smoothstep(.30, .75, texture(tNoise, vQ * .11 + seed * 7. + t * .01).r + d * .28) * smoothstep(-.02, .16, vPos.y - vLook.z);
  } else {
    // Streaks travel with the gusts. Over a crest they thin out upwards, on a slope they run dry on the way down.
    float x = vQ.x, y = vKind < 1.5 ? vQ.y * .5 + .5 : .5 - vQ.y * .5;
    float gust = smoothstep(.40, .66, texture(tNoise, vec2(seed + t * .013, seed * 3.1)).r);
    vec4 n = texture(tNoise, vKind < 1.5 ? vec2(x * .23 + seed + t * .035, y * .10 - t * .11) : vec2(x * .55 + seed, y * .06 - t * .09));
    a = smoothstep(.42, .80, n.r * .7 + n.a * .45) * pow(1. - y, vKind < 1.5 ? 1.7 : 1.2) * smoothstep(0., .18, y) * smoothstep(1., .5, abs(x)) * (.25 + .75 * gust);
  }
  a *= vLook.x;
  if (a < .004) discard;
  vec3 v = normalize(vPos - uCam.xyz);
  // Airborne sand is lit through and through, even above ground that already lies in shade.
  // What runs down a slope has no light of its own.
  float sun = texture(tShade, landUV(vPos.xz)).r, lit = vKind < .5 ? sun : vKind < 1.5 ? 1. : mix(.12, 1., sun);
  vec3 c = vec3(1.25, 1.08, .98) * (uSunCol.rgb * lit * (.26 + .55 * pow(max(0., dot(v, uDisc.xyz)), 5.)) + uUp.rgb * .7);
  color = vec4(finish(haze(c, vPos)) * a, a);
}`;

/** Everything the wind lifts: soft sprites in one draw call. */
export class Dust {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private data: Float32Array;
  /** Sprites from here on are free for the caller, refreshed every frame. */
  private fixed = 0;
  private count = 0;
  live = false;
  constructor(
    private gl: GL,
    private room: number,
  ) {
    this.program = program(gl, VS, FS, "dust");
    this.data = new Float32Array(room * STRIDE);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.store = buffer(gl, this.data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    for (const at of [0, 1, 2]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, STRIDE * 4, at * 16);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
  }
  private put(...v: number[]) {
    if (this.count < this.room) this.data.set(v, this.count++ * STRIDE);
  }
  /** Sand blown off a crest. `way` points along it, with the lee side on the right. */
  plume(at: V3, way: [number, number], half: number, high: number, opacity: number, seed: number) {
    this.put(...at, half, ...way, high, 1, opacity, seed, 0, 0);
    this.fixed = this.count;
  }
  /** Sand running down a slip face. */
  run(at: V3, way: [number, number], half: number, long: number, opacity: number, seed: number) {
    this.put(...at, half, ...way, long, 2, opacity, seed, 0, 0);
    this.fixed = this.count;
  }
  /** Forgets the puffs of the last frame. */
  begin() {
    this.count = this.fixed;
  }
  /** A small cloud. It never shows below `floor`, the height of the ground. */
  puff(at: V3, size: number, opacity: number, seed: number, floor: number) {
    this.put(...at, size, 1, 0, 0, 0, opacity, seed, floor, 0);
  }
  draw = () => {
    if (!this.live || !this.count) return;
    const gl = this.gl;
    this.program.use();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * STRIDE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (ROWS + 1) * 2, this.count);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}

/** Points on the brinks of dunes between two distances from a line, where the ground breaks off towards -z. */
export function brinks(height: (x: number, z: number) => number, line: (x: number) => number, from: number, to: number, xs: number[], drop = 0.42) {
  const found: { at: V3; way: [number, number]; fall: number }[] = [];
  for (const x of xs)
    for (let v = to; v > from; v -= 1.5) {
      const z = line(x) + v,
        y = height(x, z),
        fall = (y - height(x, z - 3.5)) / 3.5;
      if (fall < drop || height(x, z + 2.5) - y > 0.25 || height(x, z + 1.5) - height(x, z - 0.5) > 0.6) continue;
      const gx = height(x + 1, z - 1.5) - height(x - 1, z - 1.5),
        gz = height(x, z - 0.5) - height(x, z - 2.5),
        l = hypot(gx, gz) || 1;
      found.push({ at: [x, y, z], way: [gz / l, -gx / l], fall });
      v -= 9;
    }
  return found;
}
