import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME } from "./glsl";
import { atan2, cos, hypot, sin, smooth, TAU, type V3 } from "./math";

const VS = `${FRAME}
layout(location = 0) in vec3 aPos;  // x along the wing, y up, z back; in half spans
layout(location = 1) in vec4 aAt;   // position, half span
layout(location = 2) in vec4 aFly;  // yaw, bank, wing beat, fold
out vec3 vPos; out float vLight;
void main() {
  float out_ = abs(aPos.x), side = sign(aPos.x), beat = aFly.z;
  // The hand of the wing follows the arm a moment later.
  vec3 p = vec3(aPos.x * (1. - .12 * abs(beat)), aPos.y + beat * (.55 * min(out_, .5) + .95 * max(0., out_ - .5)) + .10 * out_ * out_, aPos.z);
  float c = cos(aFly.y), s = sin(aFly.y); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  c = cos(aFly.x); s = sin(aFly.x); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
  vPos = aAt.xyz + p * aAt.w; vLight = .5 + .5 * side * sin(aFly.y);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}
in vec3 vPos; in float vLight; out vec4 color;
void main() { color = vec4(finish(haze(vec3(.030, .032, .040) + uUp.rgb * .05 + uSunCol.rgb * .02 * vLight, vPos)), 1.); }`;

/** Two alpine choughs that circle over the valley: a few beats, then a long glide. */
export class Birds {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private data = new Float32Array(2 * 8);
  private count: number;
  /** Where the first one is, for whoever looks up. */
  at: V3 = [0, 0, 0];
  constructor(
    private gl: GL,
    private centre: V3,
  ) {
    this.program = program(gl, VS, FS, "birds");
    const half = [[0.05, 0, -0.2], [0.05, 0, 0.14], [0.5, 0, -0.27], [0.5, 0, 0.08], [0.82, 0, -0.2], [0.8, 0, 0.1], [1, 0, 0.02]],
      wing = [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6],
      body = [[0, 0.01, -0.46], [-0.06, 0.03, -0.18], [0.06, 0.03, -0.18], [0, -0.05, -0.1], [0, 0.02, 0.24], [-0.13, 0, 0.52], [0.13, 0, 0.52]],
      trunk = [0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 4, 2, 1, 3, 4, 2, 4, 3, 4, 5, 6],
      points = [...half, ...half.map(([x, y, z]) => [-x, y, z]), ...body],
      n = half.length,
      index = [...wing, ...wing.map((i) => i + n), ...trunk.map((i) => i + 2 * n)];
    this.count = index.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(points.flat()));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.store = buffer(gl, this.data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 32, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
  }
  private place(t: number, k: number): V3 {
    // Slow loops that never quite repeat; the second bird cuts inside the first.
    const a = t * 0.17 - k * 0.42,
      r = 30 - k * 7 + 8 * sin(t * 0.061 + k);
    return [this.centre[0] + cos(a) * r, this.centre[1] + 5 * sin(t * 0.09 + k * 1.3) - k * 2, this.centre[2] + sin(a) * r * 0.8];
  }
  fly(time: number) {
    for (const k of [0, 1]) {
      const p = this.place(time, k),
        q = this.place(time + 0.1, k),
        o = this.place(time - 0.1, k),
        yaw = atan2(-(q[0] - p[0]), -(q[2] - p[2])),
        // How sharply it turns decides how far it leans.
        bend = ((q[0] - p[0]) * (p[2] - o[2]) - (q[2] - p[2]) * (p[0] - o[0])) / (hypot(q[0] - p[0], q[2] - p[2]) ** 2 || 1),
        cycle = (time * 0.21 + k * 0.37) % 1,
        beats = smooth(0, 0.05, cycle) * (1 - smooth(0.26, 0.34, cycle));
      this.data.set([...p, 1.2 - k * 0.12, yaw, -bend * 8, 0.12 + beats * 0.62 * sin(time * TAU * 2.6 + k), 0], k * 8);
      if (!k) this.at = p;
    }
  }
  shown = true;
  draw = () => {
    if (!this.shown) return;
    const gl = this.gl;
    this.program.use();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data);
    gl.disable(gl.CULL_FACE);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, 2);
    gl.enable(gl.CULL_FACE);
  };
}
