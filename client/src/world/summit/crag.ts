import { buffer, program, type GL, type Program } from "../gl";
import { AIR, FRAME, SKY } from "../glsl";
import { add, norm, type V3 } from "../math";
import { sheet } from "../sheet";
import baked from "./crag.json";
import cragMesh from "./crag.bin?url";
import cragSheet from "./crag.webp?url";
import { unpack } from "./mesh";
import { Shadow, SHADOW } from "./shadow";

const vec = (v: number[]) => `vec3(${v.map((c) => c.toFixed(5)).join()})`,
  [X0, Y0, X1, Y1] = baked.view;

const VS = `${FRAME}${SKY}
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aTone;
uniform vec3 uAt; uniform float uStep;
out vec3 vPos, vLocal, vTone, vSlide;
void main() {
  vLocal = ${vec(baked.origin)} + aPos * uStep;
  vPos = uAt + vLocal; vTone = aTone;
  // The picture was taken from one fixed eye; this is where the point lies in it.
  vec3 q = vLocal - ${vec(baked.eye)};
  vSlide = vec3((q.xy + vec2(${X0.toFixed(4)}, ${Y0.toFixed(4)}) * q.z) / vec2(${(X1 - X0).toFixed(4)}, ${(Y1 - Y0).toFixed(4)}), -q.z);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}${SHADOW}
uniform sampler2D tCrag, tNoise;
in vec3 vPos, vLocal, vTone, vSlide; out vec4 color;
void main() {
  vec2 uv = vSlide.xy / vSlide.z, size = vec2(textureSize(tCrag, 0));
  // Brightness, share of sunlight, share of warm sky.
  vec3 pic = texture(tCrag, uv).rgb;
  // Sides the camera never saw, or saw at a glancing angle, fall back to the light kept at the corners.
  vec2 dx = dFdx(uv) * size, dy = dFdy(uv) * size; float grainy = sqrt(max(1e-6, abs(dx.x * dy.y - dx.y * dy.x)));
  float held = smoothstep(.05, .22, grainy);
  vec3 k = mix(vTone, pic, held);
  // Grain finer than the picture, for close looks and sharp screens.
  vec4 a = texture(tNoise, vec2(vLocal.x + vLocal.y * .6, vLocal.z * 1.1 - vLocal.y * .8) * 1.9), b = texture(tNoise, vec2(vLocal.x - vLocal.y * .7, vLocal.z + vLocal.y * .9) * 7.3);
  float grit = (a.a - .5) * .25 + (b.r - .5) * .7 + (b.g - .4) * .5;
  float light = k.r * k.r * ${baked.full.toFixed(3)} * (1. + grit * mix(.8, .55, held));
  // Where words stand the rock keeps to the shade.
  float sun = light * k.g * unshaded(vPos) * uStage.z * max(0., 1. - 2.2 * veiled()), shade = light * (1. - k.g);
  vec3 c = vec3(1., .54, .24) * sun * 2.25 + mix(vec3(.22, .38, .54), vec3(.58, .44, .46), k.b) * shade * .35;
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

/**
 * The crag he stands on. Scripts broke it out of solid rock, let light bounce through it and took its
 * picture from where the camera rests; the picture is laid back over the mesh. Sunlight is kept apart
 * from skylight, so his shadow falls on it live.
 */
export class Crag {
  private program: Program;
  private vao: WebGLVertexArrayObject | null = null;
  private count = 0;
  private loaded = false;
  private failure: unknown = null;
  readonly shadow: Shadow;
  /** Ground under his left and right boot and under the staff, and the direction the boots point in. */
  readonly boots: [V3, V3];
  readonly yaw: [number, number];
  readonly staff: V3;
  readonly tufts: { at: V3; tall: number }[];
  constructor(
    private gl: GL,
    readonly at: V3,
  ) {
    this.program = program(gl, VS, FS, "crag");
    const place = (p: number[]) => add(at, p as V3);
    this.boots = [place(baked.boots[0]), place(baked.boots[1])];
    this.yaw = [baked.boots[0][3], baked.boots[1][3]];
    this.staff = place(baked.staff);
    this.tufts = baked.tufts.map((t) => ({ at: place(t), tall: t[3] }));
    this.shadow = new Shadow(gl, norm(baked.sun as V3), add(at, [-0.75, 0.85, 0]), [2.1, 1.55], 4);
    this.load().catch((why) => (this.failure = why ?? Error("The crag is missing")));
  }
  private async load() {
    const { gl } = this;
    const [bytes] = await Promise.all([
      fetch(cragMesh).then((r) => {
        if (!r.ok) throw Error("Crag " + r.status);
        return r.arrayBuffer();
      }),
      sheet(gl, "tCrag", cragSheet, baked.size, [
        [0, 0, 1, 2 / 3],
        [0, 2 / 3, 0.5, 1 / 3],
        [0.5, 2 / 3, 0.5, 1 / 3],
      ], { aniso: 4 }),
    ]);
    const { grid, extra, index } = unpack(new Uint8Array(bytes), 3),
      corners = grid.length / 3,
      data = new Int16Array(corners * 5),
      tones = new Uint8Array(data.buffer);
    for (let i = 0; i < corners; i++) {
      data.set(grid.subarray(i * 3, i * 3 + 3), i * 5);
      for (let k = 0; k < 3; k++) tones[i * 10 + 6 + k] = (extra[k][i] * 255) / baked.levels;
    }
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, data);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 10, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.UNSIGNED_BYTE, true, 10, 6);
    buffer(gl, index, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    this.count = index.length;
    this.loaded = true;
  }
  draw = () => {
    if (!this.vao) return;
    const gl = this.gl,
      p = this.program.use();
    gl.uniform3fv(p.u("uAt"), this.at);
    gl.uniform1f(p.u("uStep"), baked.step);
    gl.uniform3fv(p.u("uReach"), this.shadow.reach);
    // World to light: the shadow was set up in world space.
    gl.uniformMatrix4fv(p.u("uLight"), false, this.shadow.matrix);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  };
  /** Nobody can stand on a crag that never comes, so whoever waits for it has to hear about it. */
  ready = () => {
    if (this.failure) throw this.failure;
    return this.loaded && this.program.ready();
  };
}
