import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND, LAND_UV } from "./glsl";

const CELLS = 14;

// A thin sheet just above the sand. The wind draws long tongues on it that crawl and split.
const VS = `${FRAME}${LAND}
layout(location = 0) in vec2 aAt;
uniform vec4 uSheet; // centre x, z, half size
out vec3 vPos; out vec2 vAt;
void main() {
  vAt = aAt; vec2 p = uSheet.xy + aAt * uSheet.zw;
  vPos = vec3(p.x, land(p) + .09, p.y);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tNoise, tShade; uniform vec2 uWind; uniform float uForce;
in vec3 vPos; in vec2 vAt;
out vec4 color;
void main() {
  vec2 along = normalize(uWind), p = vec2(dot(vPos.xz, along), dot(vPos.xz, vec2(-along.y, along.x)));
  float t = uCam.w * length(uWind);
  float bend = texture(tNoise, vec2(p.x * .010 - t * .006, p.y * .016)).r - .5;
  float wide = texture(tNoise, vec2(p.x * .013 - t * .019, p.y * .085 + bend * .8)).r, fine = texture(tNoise, vec2(p.x * .045 - t * .065, p.y * .42 + bend * 3.)).a;
  float a = smoothstep(.50, .74, wide * .62 + fine * .42) * uForce;
  vec2 rim = smoothstep(vec2(1.), vec2(.55), abs(vAt));
  a *= rim.x * rim.y * smoothstep(2., 9., distance(vPos, uCam.xyz)) * .62;
  if (a < .004) discard;
  float lit = texture(tShade, landUV(vPos.xz)).r;
  vec3 up = vec3(0., 1., 0.), c = vec3(.90, .62, .38) * (uUp.rgb * .9 + uSunCol.rgb * (.25 + .5 * uSun.y) * lit + lamps(vPos, up) * 1.15);
  color = vec4(finish(haze(c, vPos)), a);
}`;

/** Sand snaking over the ground in the wind. */
export class Gusts {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private count: number;
  /** Metres per second over the ground. */
  wind: [number, number] = [-6, -2];
  force = 1;
  constructor(
    private gl: GL,
    private sheet: [x: number, z: number, rx: number, rz: number],
  ) {
    this.program = program(gl, VS, FS, "gusts");
    const points: number[] = [],
      index: number[] = [];
    for (let j = 0; j <= CELLS; j++)
      for (let i = 0; i <= CELLS; i++) {
        points.push((i / CELLS) * 2 - 1, (j / CELLS) * 2 - 1);
        const k = points.length / 2 - 1;
        if (i && j) index.push(k, k - CELLS - 1, k - 1, k - 1, k - CELLS - 1, k - CELLS - 2);
      }
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(points));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    this.count = index.length;
  }
  draw = () => {
    if (this.force < 0.01) return;
    const { gl } = this,
      p = this.program.use();
    gl.uniform4f(p.u("uSheet"), ...this.sheet);
    gl.uniform2f(p.u("uWind"), ...this.wind);
    gl.uniform1f(p.u("uForce"), this.force);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}
