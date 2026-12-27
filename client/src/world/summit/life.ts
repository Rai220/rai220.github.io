import { buffer, program, type GL, type Program } from "../gl";
import { AIR, FRAME, SKY } from "../glsl";
import { cos, random, sin, TAU, type V3 } from "../math";
import { Team, type Ledge } from "./team";

/** Flat dark shapes far away: birds, and the rope team that walks along the edge of a letter. */
const FAR_VS = `${FRAME}${SKY}
layout(location = 0) in vec3 aPos;  // bird: across, up, along; team: across, end of the piece
layout(location = 1) in vec4 aHome; // bird: place, seed; team: one end of a piece and half its thickness
layout(location = 2) in vec4 aTurn; // team: the other end; w is 0 for birds
out vec3 vShade; flat out vec3 vTint;
void main() {
  vec3 p; float team = step(1e-4, aTurn.w);
  if (team > .5) {
    vec4 end = mix(aHome, aTurn, aPos.y);
    vec3 to = end.xyz - uCam.xyz;
    // Always as broad as it is thick. Rope and pole stay a line, however small the picture.
    float pixel = length(to) / (uRes.y * length(vec3(uVP[0][1], uVP[1][1], uVP[2][1])));
    p = end.xyz + normalize(cross(aTurn.xyz - aHome.xyz, to)) * aPos.x * max(end.w, .65 * pixel);
  } else {
    // A few beats, then a glide.
    float w = aHome.w, beat = sin(uCam.w * (5.2 + 1.6 * w) + w * 40.) * mix(.18, .62, smoothstep(-.2, .5, sin(uCam.w * .55 + w * 17.))) + .16;
    float s = 1.9 * (.75 + .5 * w), a = abs(aPos.x);
    p = aHome.xyz + vec3(1.4 * sin(uCam.w * .31 + w * 9.), .9 * sin(uCam.w * .42 + w * 21.), 0.);
    p.x = uCam.x + mod(p.x - uCam.x - uCam.w * 1.9 + 210., 420.) - 210.; // the skein comes round again after a few minutes
    p += vec3(aPos.x * s * (1. - .22 * a * abs(beat)), (a * beat - a * a * .18) * s + aPos.y * s, aPos.z * s);
  }
  vec3 v = normalize(p - uCam.xyz); float d = distance(p, uCam.xyz), white = clouded(p.y, d);
  vShade = shown(deepShade(v)) * mix(.88, .48, team);
  if (white > 0.) vShade = mix(vShade, shown(inside(v)), white);
  vTint = veilTint();
  gl_Position = uVP * vec4(p, 1.);
}`;
const FAR_FS = `${FRAME}${AIR}
in vec3 vShade; flat in vec3 vTint; out vec4 color;
void main() { color = vec4(paint(vShade, vTint), 1.); }`;

const GRASS_VS = `${FRAME}
layout(location = 0) in vec2 aPos;  // across, up
layout(location = 1) in vec4 aRoot; // place, height
layout(location = 2) in vec4 aKind; // lean, width, phase, depth
out vec3 vPos; out vec2 vBlade;
void main() {
  float u = aPos.y, h = aRoot.w, gust = .5 * sin(uCam.w * 2.1 + aRoot.x * 3. + aKind.z * 6.) + .3 * sin(uCam.w * 3.7 + aRoot.x * 7. + aKind.z * 11.) + .5 * sin(uCam.w * .6 + aRoot.x);
  // Everything leans downwind, like the scarf.
  float lean = aKind.x * .35 - .62 - .2 * gust * (.5 + aKind.y);
  vPos = aRoot.xyz + vec3(lean * u * u * h * .95 + aPos.x * (1. - u * u) * .0034 * (1. + aKind.y), h * u * (1. - .22 * u * abs(lean)) - .008, aKind.w * u * h * .4);
  vBlade = vec2(u, aKind.z);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const GRASS_FS = `${FRAME}${AIR}
in vec3 vPos; in vec2 vBlade; out vec4 color;
void main() {
  vec3 dry = mix(vec3(.30, .17, .045), vec3(.17, .15, .045), vBlade.y);
  color = vec4(finish(haze(mix(vec3(.018, .022, .020), dry * (.4 + 2.4 * vBlade.x * vBlade.x * uStage.z), smoothstep(0., .35, vBlade.x)), vPos)), 1.);
}`;

export class Life {
  private far: Program;
  private grass: Program;
  private birds: Drawing;
  private team = new Team(4);
  private walkers: Drawing;
  private blades: Drawing;
  constructor(
    private gl: GL,
    tufts: { at: V3; tall: number }[],
  ) {
    this.far = program(gl, FAR_VS, FAR_FS, "far life");
    this.grass = program(gl, GRASS_VS, GRASS_FS, "grass");
    const wing = [-1, 0, 0, -0.42, 0.07, 0, -0.42, -0.06, 0, -0.42, 0.07, 0, 0, 0.06, 0, 0, -0.13, 0, -0.42, 0.07, 0, 0, -0.13, 0, -0.42, -0.06, 0];
    this.birds = this.drawing([...wing, ...wing.map((v, i) => (i % 3 ? v : -v))], 3, 11);
    this.walkers = this.drawing([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3, this.team.pieces.length / 8);
    const rnd = random(5),
      root: number[] = [];
    for (const { at, tall } of tufts)
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU,
          r = Math.sqrt(rnd()) * tall * 0.62;
        root.push(at[0] + cos(a) * r, at[1] - r * 0.12, at[2] + sin(a) * r, tall * (0.5 + rnd() * 0.75), rnd() * 2 - 1, rnd(), rnd(), rnd() * 2 - 1);
      }
    this.blades = this.drawing([0, 1, 2, 3, 4].flatMap((k) => [-1, k / 4, 1, k / 4]), 2, root.length / 8, root);
  }
  private drawing(shape: number[], size: number, count: number, data?: number[]): Drawing {
    const gl = this.gl,
      vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    buffer(gl, new Float32Array(shape));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
    const store = buffer(gl, data ? new Float32Array(data) : count * 32, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    for (const at of [1, 2]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 32, (at - 1) * 16);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
    return { vao, store, corners: shape.length / size, count };
  }
  /** A loose skein between us and the name: it gives the letters their size. */
  flock(at: V3) {
    const rnd = random(99),
      data = new Float32Array(this.birds.count * 8);
    for (let i = 0; i < this.birds.count; i++) {
      const k = i - 4,
        s = Math.sign(k) || 1;
      data.set([at[0] + Math.abs(k) * 2.6 + rnd() * 1.6, at[1] + s * Math.abs(k) * 0.62 + (rnd() - 0.5) * 1.3, at[2] - rnd() * 14, rnd()], i * 8);
    }
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.birds.store);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data);
  }
  /** The team goes round the top of a letter: along the edge above our heads, then out of sight and back. It waits until the letter is `there`. */
  march(time: number, on: Ledge, people: number, apart: number, there: boolean) {
    this.walkers.count = 0;
    if (!there) return;
    this.team.walk(time, on, people, apart);
    this.walkers.count = this.team.count;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.walkers.store);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, this.team.pieces, 0, this.team.count * 8);
  }
  draw() {
    const gl = this.gl;
    gl.disable(gl.CULL_FACE);
    this.far.use();
    for (const { vao, corners, count } of [this.birds, this.walkers]) {
      if (!count) continue;
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, count);
    }
    this.grass.use();
    gl.bindVertexArray(this.blades.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.blades.corners, this.blades.count);
    gl.enable(gl.CULL_FACE);
  }
  ready = () => this.far.ready() && this.grass.ready();
}
interface Drawing {
  vao: WebGLVertexArrayObject;
  store: WebGLBuffer;
  corners: number;
  count: number;
}
