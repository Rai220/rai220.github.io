import { buffer, program, type GL, type Program } from "../gl";
import { AIR, FRAME, SKY } from "../glsl";

const VS = `${FRAME}${SKY}
layout(location = 0) in vec2 aGrid; // -1..1 across, 0..1 away
uniform vec2 uLevel;                // height of the surface, how much of it is already lost in white
out vec3 vPos, vBody, vRim; flat out vec3 vTint;
void main() {
  // Rows from behind the lens, for the look down, to the horizon.
  float d = 14. * pow(470., aGrid.y) - 90. * pow(1. - aGrid.y, 3.);
  vPos = vec3(uCam.x + aGrid.x * (120. + max(d, 0.) * 1.25), uLevel.x, uCam.z - d);
  vec3 to = vPos - uCam.xyz, v = normalize(to);
  float az = (turn(v) - .5) * 6.2831853, road = az / (.055 + .30 * max(0., -v.y / max(length(v.xz), .05)));
  road = exp(-road * road);
  d = length(to);
  vBody = mix(vapour(v, d), vapourTop(v, d), .34); vRim = vapourRim(v, d);
  vBody = mix(vBody * vec3(.82, .88, 1.), vRim, road * .28);
  // Far out the surface is the sky it reflects.
  vec3 air = shown(sky(vec3(v.x, .01, v.z)));
  float gone = smoothstep(1800., 5200., d);
  vec3 fog = shown(inside(v));
  float white = max(uLevel.y, clouded(vPos.y, d));
  vBody = mix(mix(vBody, air, gone), fog, white); vRim = mix(mix(vRim, air, gone), fog, white);
  vTint = veilTint();
  gl_Position = uVP * vec4(vPos, 1.);
  // Kept at the back of the depth range: it hides the sky, never the lower half of a cloud.
  gl_Position.z = gl_Position.w * .99999;
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tNoise;
in vec3 vPos, vBody, vRim; flat in vec3 vTint; out vec4 color;
void main() {
  vec2 q = vPos.xz + vec2(uCam.w * .4, 0.);
  float n = texture(tNoise, q / vec2(170., 435.)).r * .6 + texture(tNoise, q / vec2(660., 825.) + .3).a * .5;
  color = vec4(paint(mix(vBody, vRim, smoothstep(.42, .86, n) * .34 * uStage.z), vTint), 1.);
}`;

/** The level the clouds float on. It fills every gap between them for the price of one layer. */
export class Sea {
  private program: Program;
  private vao: WebGLVertexArrayObject;
  private count: number;
  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "sea");
    const X = 24,
      Z = 40,
      grid: number[] = [],
      index: number[] = [];
    for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) grid.push((i / X) * 2 - 1, j / Z);
    for (let j = 0; j < Z; j++)
      for (let i = 0; i < X; i++) {
        const a = j * (X + 1) + i,
          b = a + X + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(grid));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    buffer(gl, new Uint16Array(index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    this.count = index.length;
  }
  draw(level: number, white: number) {
    const gl = this.gl,
      p = this.program.use();
    gl.uniform2f(p.u("uLevel"), level, white);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }
  ready = () => this.program.ready();
}
