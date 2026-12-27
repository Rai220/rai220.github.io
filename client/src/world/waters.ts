import { buffer, program, type GL, type Program } from "./gl";
import { AIR, FRAME, LAND } from "./glsl";
import { abs, hypot, sin, smooth } from "./math";
import { axis, LAKE } from "./places";
import type { Terrain } from "./terrain";

const VS = `${FRAME}
layout(location = 0) in vec4 aPos;  // position, place across the stream -1..1
layout(location = 1) in vec2 aFlow; // metres along it, opacity
out vec3 vPos; out vec3 vFlow;
void main() {
  vPos = aPos.xyz; vFlow = vec3(aPos.w, aFlow);
  gl_Position = uVP * vec4(vPos, 1.); gl_Position.z -= .0006 * gl_Position.w;
}`;
const FS = `${FRAME}${AIR}${LAND}
uniform sampler2D tNoise; uniform float uFade;
in vec3 vPos; in vec3 vFlow; out vec4 color;
void main() {
  vec3 v = normalize(vPos - uCam.xyz);
  // From up here water is a strip of bright sky; ripples flash as they turn.
  vec3 c = sky(vec3(v.x, .05 - v.y, v.z)) * 1.1;
  vec2 p = vFlow.y > 0. ? vec2(vFlow.x * .17, vFlow.y / 21. - uCam.w * .07) : vPos.xz / 46. + uCam.w * .013;
  float a = texture(tNoise, p).r, b = texture(tNoise, p.yx * 1.7 - uCam.w * .017).a;
  c += uSunCol.rgb * smoothstep(.57, .72, a * .5 + b * .5) * .45;
  // It shines through the haze, but not through the cloud we fall out of.
  c = mix(haze(c, vPos), c, .4 * (1. - clouded(vPos.y, distance(vPos, uCam.xyz))));
  // Wet banks: a darker, greener margin before the water.
  float edge = abs(vFlow.x) + (b - .5) * .35, wet = smoothstep(.62, .50, edge), o = max(wet, smoothstep(1., .62, edge) * .5) * vFlow.z;
  if (vFlow.y <= 0.) o = smoothstep(.5, -.3, land(vPos.xz)); // the lake ends at its shore
  c = mix(haze(vec3(.09, .13, .05) * (uSunCol.rgb * .5 + uUp.rgb), vPos), c, wet);
  o *= uFade;
  color = vec4(finish(c) * o, o);
}`;

/** Water seen from the mountain: a stream that finds its way down to the salt, and the lake at the end of everything. */
export class Waters {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private count: number;
  /** 0 hides them. */
  fade = 1;
  constructor(
    private gl: GL,
    land: Terrain,
  ) {
    this.program = program(gl, VS, FS, "waters");
    // The stream takes the lowest line of the valley floor, with bends of its own.
    const bed: [number, number][] = [];
    for (let z = -160, x = axis(z); z > -668; z -= 5) {
      let low = 1e9,
        at = x;
      for (let q = -75; q <= 95; q += 5) {
        const t = axis(z) + q,
          h = land.height(t, z) + abs(t - x) * 0.05;
        if (h < low) {
          low = h;
          at = t;
        }
      }
      x += (at - x) * 0.3;
      bed.push([x + 7 * sin(z / 21) + 4 * sin(z / 9.5 + 1), z]);
    }
    const data: number[] = [],
      [lx, , lz] = LAKE;
    let along = 1;
    bed.forEach(([x, z], i) => {
      const [ax, az] = bed[Math.max(0, i - 1)],
        [bx, bz] = bed[Math.min(bed.length - 1, i + 1)],
        l = hypot(bx - ax, bz - az),
        nx = -(bz - az) / l,
        nz = (bx - ax) / l,
        w = 4.2 + 1.6 * sin(z / 17) + 1.1 * sin(z / 6.3);
      if (i) along += hypot(x - bed[i - 1][0], z - bed[i - 1][1]);
      const o = smooth(0, 6, i) * smooth(bed.length - 1, bed.length - 6, i);
      for (const e of [-1, 1]) data.push(x + nx * w * e, land.height(x + nx * w * e, z + nz * w * e) + 0.1, z + nz * w * e, e, along, o);
    });
    // Two empty triangles, then the lake in the same strip.
    data.push(...data.slice(-6), lx - 230, 0.05, lz - 125, 0, 0, 1);
    for (const [x, z] of [[-230, -125], [-230, 115], [230, -125], [230, 115]]) data.push(lx + x, 0.05, lz + z, 0, 0, 1);
    this.count = data.length / 6;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(data));
    for (const [at, size, offset] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 24, offset);
    }
    gl.bindVertexArray(null);
  }
  draw = () => {
    if (this.fade <= 0) return;
    const gl = this.gl;
    this.program.use();
    gl.uniform1f(this.program.u("uFade"), this.fade);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.count);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
