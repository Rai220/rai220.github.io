import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND, LAND_UV } from "./glsl";

/** Half the size of the patch of sand a boot disturbs, in metres. */
const WIDE = 0.13,
  LONG = 0.22;

const VS = `${FRAME}${LAND}
layout(location = 0) in vec4 aAt; // x, z, heading, depth 0..1
out vec2 vQ; out vec3 vPos; flat out vec2 vRight; flat out float vDeep;
void main() {
  vQ = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * vec2(${WIDE}, ${LONG});
  vRight = vec2(cos(aAt.z), -sin(aAt.z)); vDeep = aAt.w;
  vec2 p = aAt.xy + vRight * vQ.x + vec2(vRight.y, -vRight.x) * vQ.y;
  vPos = vec3(p.x, land(p) + .01, p.y);
  gl_Position = uVP * vec4(vPos, 1.);
  gl_Position.z -= .0004 * gl_Position.w;
}`;
const FS = `${FRAME}${AIR}${LAND_UV}
uniform sampler2D tShade; uniform float uLit;
in vec2 vQ; in vec3 vPos; flat in vec2 vRight; flat in float vDeep; out vec4 color;
// Height of the sand: a sole pressed in by a finger's breadth, and what it has pushed up around it.
float height(vec2 q) {
  float w = mix(.036, .050, smoothstep(-.09, .06, q.y)), d = length(vec2(q.x, max(0., abs(q.y) - (.145 - w)))) - w;
  return -.026 * smoothstep(.014, -.020, d) + .012 * exp(-(d - .012) * (d - .012) * 1500.);
}
void main() {
  float e = .004, h = height(vQ);
  vec2 slope = vec2(height(vQ + vec2(e, 0.)) - h, height(vQ + vec2(0., e)) - h) / e;
  // The slope in the world: right of the boot, and ahead of it.
  vec2 s = vRight * slope.x + vec2(vRight.y, -vRight.x) * slope.y;
  vec3 n = normalize(vec3(-s.x, 1., -s.y));
  vec3 v = vPos - uCam.xyz; float far = length(v);
  float k = vDeep * (1. - smoothstep(16., 34., far)) * (1. - hazeAmount(vPos, v / far, far));
  if (k < .01) discard;
  // In the evening most of a print lies in the shadow of its own rim.
  vec2 way = vec2(dot(uSun.xz, vRight), dot(uSun.xz, vec2(vRight.y, -vRight.x))); float rise = uSun.y / length(way), over = -1.; way = normalize(way);
  for (float t = .015; t < .13; t += .023) over = max(over, height(vQ + way * t) - h - t * rise);
  float shut = smoothstep(-.004, .006, over);
  float lit = texture(tShade, landUV(vPos.xz)).r * calm() * uLit, sun = uSunCol.g * lit, sky = mix(uDown.g, uUp.g, .9);
  // Brightness against the level sand around it, halved: the blend doubles it again.
  float light = (sun * (max(0., dot(n, uSun.xyz)) * .8 + .2) * (1. - .85 * shut) + sky * (1. + 12. * min(0., h))) / (sun * (uSun.y * .8 + .2) + sky);
  color = vec4(vec3(.5 * mix(1., pow(clamp(light, .3, 3.), 1. / 1.9), k)), 1.);
}`;

/** Boot prints in the sand: every step leaves one where the boot came down, and the wind fills the oldest in again. */
export class Prints {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private data: Float32Array;
  private made = 0;
  constructor(
    private gl: GL,
    private room = 72,
  ) {
    this.program = program(gl, VS, FS, "prints");
    this.data = new Float32Array(room * 4);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.store = buffer(gl, this.data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
  }
  add(x: number, z: number, yaw: number) {
    this.data.set([x, z, yaw, 1], (this.made++ % this.room) * 4);
  }
  /** After the other shadows, whose stencil tells what lies in the sun. */
  draw = () => {
    const { gl, room, made } = this,
      count = Math.min(room, made);
    if (!count || !this.program.ready()) return;
    // The last dozen of them is on its way out.
    for (let i = 0; i < count; i++) {
      const age = made > room ? (((made - 1 - i) % room) + room) % room : made - 1 - i;
      this.data[i * 4 + 3] = Math.min(1, (room - age) / 14);
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * 4);
    this.program.use();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    for (const [lit, test] of [[1, gl.EQUAL], [0, gl.NOTEQUAL]]) {
      gl.stencilFunc(test, 0, 255);
      gl.uniform1f(this.program.u("uLit"), lit);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
  };
}
