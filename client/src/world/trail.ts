import type { Engine } from "./engine";
import { buffer, program, type Program } from "./gl";
import { AIR, FRAME, PIXELS } from "./glsl";
import { add, cross, norm, sin, type V3 } from "./math";
import { BENDS, trailX } from "./places";
import { INK } from "./robot";
import type { Shape } from "./shape";

const LIGHTS = 11;

/** Each light is there twice: as a pool on the sand and as a point in the air. */
const VS = `${FRAME}${PIXELS}
layout(location = 0) in vec4 aAt;   // lamp, order along the way
layout(location = 1) in vec4 aSide; // the slope it stands on; 1 for a pool, 0 for a point
layout(location = 2) in vec3 aAhead;
uniform float uLit;                 // how many are lit, counted from the far end
out vec2 vUV; out vec3 vPos; out float vGlow; flat out float vPool;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vUV = q;
  float t = uCam.w * 6.1 + aAt.w * 2.4;
  vGlow = smoothstep(0., 1., uLit - ${LIGHTS - 1}. + aAt.w) * (1. + .10 * sin(t) + .07 * sin(t * 2.3));
  vPool = aSide.w;
  if (aSide.w > .5) {
    vPos = aAt.xyz - vec3(0., 1.12, 0.) + (aSide.xyz * q.x + aAhead * q.y) * 3.1;
    gl_Position = uVP * vec4(vPos, 1.);
    gl_Position.z -= .0003 * gl_Position.w;
  } else {
    vPos = aAt.xyz;
    gl_Position = uVP * vec4(vPos, 1.);
    // Never smaller than a few pixels: from the far shore it is a star that fell on the sand.
    float want = pixels(.3, gl_Position.w), r = max(want, 5.);
    vGlow *= min(1., want / 5. + .55);
    gl_Position.xy += q * r / uRes.xy * 2. * gl_Position.w;
  }
}`;
const FS = `${FRAME}${AIR}
in vec2 vUV; in vec3 vPos; in float vGlow; flat in float vPool; out vec4 color;
void main() {
  if (vPos.y < uRes.w || vGlow < .01) discard;
  float r = length(vUV), k = max(0., 1. - r);
  vec3 c = vPool > .5 ? vec3(.62, .27, .075) * k * k / (1. + 7. * r * r) : vec3(1.25, .74, .32) * exp(-r * r * 34.) + vec3(.40, .17, .045) * k * k * k;
  color = vec4(c * vGlow * (1. - .7 * veiled()), 0.);
}`;

/** Lanterns along the last bends of the way down. They lead to the camp, and from the lake one sees the path one came. */
export class Trail {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  /** Share of them that burns. The furthest is lit first. */
  lit = 0;
  constructor(
    private engine: Engine,
    shapes: Shape[],
    origin: V3,
  ) {
    const { gl, land } = engine, pools: number[] = [], points: number[] = [];
    for (let i = 0; i < LIGHTS; i++) {
      // On the outer side of the path, a little irregular as people place them.
      const z = BENDS[0] + 11 + ((BENDS[1] - BENDS[0] - 12) * i) / (LIGHTS - 1), x = trailX(z) + (i % 2 ? 1.7 : -1.7) + 0.3 * sin(i * 5.1),
        y = land.height(x, z), up = land.normal(x, z, 2.5), side = norm(cross(up, [0, 0, 1])), ahead = cross(side, up),
        foot: V3 = [x - origin[0], y - origin[1], z - origin[2]], lean = 0.05 * sin(i * 3.7);
      // Nobody comes closer than thirty metres: a stick, a hook and a tin roof are enough.
      for (const s of shapes) {
        s.use({ color: INK.leather, gloss: 0.2 }).tube([add(foot, [0, -0.1, 0]), add(foot, [lean, 1.34, 0]), add(foot, [lean + 0.2, 1.36, 0])], () => 0.018, 4);
        s.use({ color: INK.brass, gloss: 0.7 }).lathe([[0.05, 1.22], [0.001, 1.3]], { at: add(foot, [lean + 0.2, 0, 0]) }, 6);
      }
      pools.push(x + lean + 0.2, y + 1.15, z, i, ...side, 1, ...ahead);
      points.push(x + lean + 0.2, y + 1.15, z, i, ...side, 0, ...ahead);
    }
    this.program = program(gl, VS, FS, "trail");
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array([...pools, ...points]));
    for (const [at, size, offset] of [[0, 4, 0], [1, 4, 16], [2, 3, 32]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 44, offset);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
  }
  draw = () => {
    if (this.lit <= 0) return;
    const { gl } = this.engine, p = this.program.use();
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform1f(p.u("uLit"), this.lit * LIGHTS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, LIGHTS * 2);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}
