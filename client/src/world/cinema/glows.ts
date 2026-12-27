import type { Engine } from "../engine";
import { buffer, program, type Program } from "../gl";
import { AIR, FRAME, PIXELS } from "../glsl";
import type { V3 } from "../math";

// A point of light is a small square that faces the lens: a hot core and a soft halo. It never gets smaller than a few
// pixels and pays for that with brightness.
const VS = `${FRAME}${PIXELS}
layout(location = 0) in vec4 aAt;    // place, size in metres
layout(location = 1) in vec4 aTint;  // colour, how much it twinkles
out vec2 vUV; out vec3 vPos, vTint;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vPos = aAt.xyz; vUV = q; gl_Position = uVP * vec4(vPos, 1.);
  float t = uCam.w * 5. + float(gl_InstanceID) * 2.4, want = pixels(aAt.w, gl_Position.w), r = max(want, 4.);
  vTint = aTint.rgb * (1. + aTint.w * (.6 * sin(t) + .4 * sin(t * 2.3))) * min(1., want / 4. + .35);
  gl_Position.xy += q * r / uRes.xy * 2. * gl_Position.w;
}`;
const FS = `${FRAME}${AIR}
in vec2 vUV; in vec3 vPos, vTint; out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  float r = length(vUV), k = max(0., 1. - r);
  color = vec4(vTint * (exp(-r * r * 38.) + .26 * k * k * k) * (1. - .8 * veiled()) * (1. - uFog.w), 0.);
}`;

/** Bulbs on a string, the lens of the projector, the lights under the paper planes: all of them in one draw call. */
export class Glows {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private store: WebGLBuffer;
  private data: Float32Array;
  constructor(
    private engine: Engine,
    readonly count: number,
  ) {
    const { gl } = engine;
    this.program = program(gl, VS, FS, "glows");
    this.data = new Float32Array(count * 8);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.store = buffer(gl, this.data.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    for (const at of [0, 1]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 32, at * 16);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
  }
  set(i: number, at: V3, size: number, [r, g, b]: V3, light: number, twinkle = 0) {
    this.data.set([...at, size, r * light, g * light, b * light, twinkle], i * 8);
  }
  draw = (mirrored: boolean) => {
    if (mirrored) return;
    const { gl } = this.engine;
    this.program.use();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.store);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}
