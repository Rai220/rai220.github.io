import type { Engine } from "./engine";
import { buffer, program, type Program } from "./gl";
import { AIR, FRAME, PIXELS } from "./glsl";
import { norm, sub, type V3 } from "./math";

// Ropes and blades of grass are thinner than a pixel most of the time. A strand always keeps
// one pixel of width and pays for it with opacity, so it never breaks up or flickers.
const VS = `${FRAME}${PIXELS}
layout(location = 0) in vec4 aPos;  // side of the strand in w
layout(location = 1) in vec4 aWay;  // direction, width
layout(location = 2) in vec4 aTint; // colour, how far it bends in the wind
out vec3 vPos, vTint; out float vCover;
void main() {
  vec3 p = aPos.xyz;
  float t = uCam.w * 1.4 + dot(p.xz, vec2(.35, .22));
  p.xz += aTint.w * (vec2(.8, .3) * (.5 + .5 * sin(t)) + vec2(.25, -.3) * sin(t * 2.7 + p.x * 3.));
  vec4 a = uVP * vec4(p, 1.), b = uVP * vec4(p + aWay.xyz * .04, 1.);
  vec2 s = (b.xy / b.w - a.xy / a.w) * uRes.xy; s = normalize(vec2(-s.y, s.x) + 1e-5);
  float want = pixels(aWay.w, a.w), wide = max(want, 1.1);
  vCover = want / wide; vPos = p; vTint = aTint.rgb;
  gl_Position = vec4(a.xy + s * aPos.w * wide / uRes.xy * a.w, a.zw);
}`;
const FS = `${FRAME}${AIR}
in vec3 vPos, vTint; in float vCover; out vec4 color;
void main() {
  if (vPos.y < uRes.w) discard;
  vec3 c = moonlit(vTint, .74) * (uSunCol.rgb * .55 + uUp.rgb) + vTint * lamps(vPos, vec3(0., 1., 0.)) * 1.7;
  color = vec4(finish(haze(c, vPos)), 1.) * min(1., vCover * 1.1);
}`;

/** Everything thin in one draw call. */
export class Strands {
  private program: Program;
  private vao: WebGLVertexArrayObject | null = null;
  private data: number[] = [];
  private index: number[] = [];
  private count = 0;
  constructor(private engine: Engine) {
    this.program = program(engine.gl, VS, FS, "strands");
  }
  /** A line through points; `width` in metres and `bend` run from 0 at the first point to 1 at the last. */
  add(points: V3[], width: (t: number) => number, colour: V3, bend: (t: number) => number = () => 0) {
    const base = this.data.length / 12, last = points.length - 1;
    points.forEach((p, i) => {
      const way = norm(sub(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)])), t = i / last;
      for (const side of [-1, 1]) this.data.push(...p, side, ...way, width(t), ...colour, bend(t));
      if (i) this.index.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2, base + i * 2 - 1, base + i * 2 + 1);
    });
  }
  /** Moves what was added to the graphics card. */
  build() {
    const { gl } = this.engine;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(this.data));
    for (let at = 0; at < 3; at++) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 48, at * 16);
    }
    buffer(gl, new Uint16Array(this.index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    this.count = this.index.length;
    this.data = [];
    this.index = [];
  }
  draw = (mirrored: boolean) => {
    if (mirrored) return;
    const { gl } = this.engine;
    this.program.use();
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}
