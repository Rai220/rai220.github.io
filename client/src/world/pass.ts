import type { Engine } from "./engine";
import { buffer, program, type Program } from "./gl";
import { FRAME } from "./glsl";

// One high ridge beyond the surveyed valley. Buttresses fan out into progressively
// smaller gullies on either side of the summit. Distances here are kilometres.
const COLUMNS = 192, ROWS = 42;
const VS = `${FRAME}
uniform sampler2D tNoise;
out vec3 vRock;
void main() {
  float x = (float(gl_VertexID % ${COLUMNS}) / ${COLUMNS - 1}. - .5) * .53;
  float down = float(gl_VertexID / ${COLUMNS}) / ${ROWS - 1}.;
  float f = abs(x - down * .024);
  float edge = .221 - f * .95 + .08 * x;
  edge = max(edge, .166 - 1.12 * abs(x - .096));
  edge = max(edge, .158 - .84 * abs(x + .109));
  vec4 cut = textureLod(tNoise, vec2(x, down * .029) * 3.75, 0.);
  edge += .053 * (cut.r - .5) + .04 * (cut.g - .33) + .004 * (cut.b - .5);
  vec2 face = vec2(x / (.36 + down) + down * .04, down * .15);
  vec4 rib = textureLod(tNoise, face * 2.02, .4);
  float z = 2.16 - down * .45 + abs(x + down * .032) * 1.34;
  z += (.26 * (rib.r - .5) - .14 * (rib.g - .5)) * smoothstep(.0, .17, down);
  vRock = vec3(.073 + x * z, mix(edge, .056, down) * z, z - 1.628);
  gl_Position = uVP * vec4(vRock * 1000., 1.);
}`;
const FS = `${FRAME}
uniform sampler2D tNoise;
in vec3 vRock;
out vec4 color;
void main() {
  vec3 n = normalize(cross(dFdx(vRock), dFdy(vRock)));
  if (n.z > 0.) n = -n;
  vec2 q = vRock.xy * vec2(4.3, 2.);
  vec4 stone = texture(tNoise, q + vRock.z * .47);
  float snow = smoothstep(.2, .85, n.y + .92 * (stone.g - .5));
  float dawn = smoothstep(.32, .46, vRock.y) * smoothstep(-.48, .65, n.x + .34 * n.y - .32 * stone.a);
  vec3 dark = mix(vec3(.105, .17, .31), vec3(.57, .64, .79), snow);
  vec3 lit = mix(vec3(.65, .35, .41), vec3(1., .86, .73), snow);
  vec3 col = mix(dark, lit, dawn);
  float mist = .8 - .73 * smoothstep(.24, .42, vRock.y + .055 * stone.r);
  color = vec4(mix(col, vec3(.29, .32, .51), mist), 1.);
}`;

export class Pass {
  private vao: WebGLVertexArrayObject;
  private program: Program;
  private count: number;

  constructor(private engine: Engine) {
    const { gl } = engine, triangles = [];
    this.program = program(gl, VS, FS, "pass");
    for (let j = 0; j < ROWS - 1; j++)
      for (let i = 0; i < COLUMNS - 1; i++) {
        const v = i + j * COLUMNS;
        triangles.push(v, v + 1, v + COLUMNS, v + COLUMNS, v + 1, v + COLUMNS + 1);
      }
    this.count = triangles.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Uint16Array(triangles), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
  }
  ready = () => this.program.ready();
  draw = () => {
    const { gl } = this.engine;
    this.program.use();
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.CULL_FACE);
  };
}
