import type { Engine } from "./engine";
import { buffer, program, type Program } from "./gl";
import { AIR, FRAME, PIXELS } from "./glsl";
import { cos, random, sin, TAU, type V3 } from "./math";
import { Shape } from "./shape";

const VS = `${FRAME}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aWood;
uniform vec3 uPier;
out vec3 vPos, vNormal, vTimber;
void main() {
  vPos = aPos; vNormal = aNormal; vTimber = aWood;
  gl_Position = uVP * vec4(uPier + aPos, 1.);
}`;

const FS = `${FRAME}${AIR}
uniform sampler2D tNoise;
uniform vec3 uPier;
in vec3 vPos, vNormal, vTimber;
out vec4 color;
float shade(vec2 at, vec2 size) {
  vec2 d = (vPos.xz - at) / size;
  return exp(-dot(d, d));
}
void main() {
  vec3 world = uPier + vPos;
  if (world.y < uRes.w) discard;
  vec3 n = normalize(vNormal);
  // Split timber with the long grain along each board, upright in the piles.
  vec2 q = vTimber.g > .5 ? vec2(vPos.y, vPos.x + vPos.z) : vec2(vPos.x, vPos.z + vTimber.r * 13.);
  q.y += .025 * texture(tNoise, q * .42).r;
  vec4 fibres = texture(tNoise, q * vec2(.39, 4.4));
  float ridges = texture(tNoise, q * vec2(.08, 3.)).g;
  vec3 wood = mix(vec3(.14, .065, .038), vec3(.47, .36, .27), vTimber.b);
  wood *= vTimber.r * (.07 + .82 * fibres.r + .76 * ridges);
  float occlusion = 1. - .85 * shade(vec2(.21, .03), vec2(.12, .18)) - .85 * shade(vec2(-.21, -.03), vec2(.12, .18));
  occlusion *= 1. - .75 * shade(vec2(0.), vec2(.45, .36));
  vec3 light = vec3(.12, .19, .35) * (.61 + .39 * n.y) + lamps(world, n);
  vec3 l = normalize(uLampB.xyz - world);
  vec3 h = normalize(l + normalize(uCam.xyz - world));
  float wet = pow(max(0., dot(n, h) + (fibres.a - .5) * .045), 42.);
  vec3 shine = lamps(world, n) * wet * .23;
  color = vec4(finish((wood * light + shine) * occlusion), 1.);
}`;

const GLOW_VS = `${FRAME}${PIXELS}
out vec2 vUV;
void main() {
  vUV = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  gl_Position = uVP * vec4(uLampB.xyz, 1.);
  gl_Position.xy += vUV * pixels(.48, max(gl_Position.w, .1)) * 2. * gl_Position.w / uRes.xy;
  gl_Position.z -= .0015;
}`;
const GLOW_FS = `${FRAME}
in vec2 vUV;
out vec4 color;
void main() {
  float r = length(vUV);
  float k = .55 * exp(-8. * r) + .12 * exp(-4.5 * r * r);
  color = vec4(vec3(1., .54, .16) * k, 0.);
}`;

/** The last few metres of a wooden landing. The origin is the board under the boots. */
function landing() {
  const s = new Shape(0.72), rnd = random(55031);
  for (let i = 0; i < 28; i++) {
    const z = 0.64 - i * 0.21;
    s.use({ color: [0.74 + 0.52 * rnd(), 0, 0.15 + 0.32 * rnd()] });
    s.box(1.73 + 0.03 * rnd(), 0.074, 0.199, 0.009, { at: [0, -0.037, z] }, { n: 1 });
    s.use({ color: [0.58, 0, 1] });
    for (const sign of [-1, 1]) s.drum(0.014, 0.008, 0.003, { at: [sign * 0.718, 0, z] }, 8);
  }
  for (const sign of [-1, 1]) {
    s.use({ color: [0.76, 0, 0.18] }).box(0.15, 0.16, 5.9, 0.012, { at: [sign * 0.718, -0.15, -2.2] }, { n: 1 });
    const x = sign * 0.97;
    for (const z of [0.47, -1.65]) {
      s.use({ color: [0.78, 1, 0.21] }).drum(0.124, 1.36, 0.012, { at: [x, -0.25, z] }, 18, 0.109);
      const rope: V3[] = [];
      for (let i = 0; i <= 96; i++) {
        const a = TAU * i / 24;
        rope.push([x + 0.129 * cos(a), 0.17 + 0.00155 * i, z + 0.129 * sin(a)]);
      }
      s.use({ color: [0.95, 0, 0.84] }).tube(rope, () => 0.019, 7);
      if (z > 0) {
        const sag = Array.from({ length: 25 }, (_, i): V3 => [x - 0.128 * sign, 0.26 - 1.05 * i / 24 * (1 - i / 24), z - 2.12 * i / 24]);
        s.tube(sag, () => 0.018, 7);
      }
    }
  }
  return s;
}

export class Pier {
  private timber: Program;
  private glow: Program;
  private vao: WebGLVertexArrayObject;
  private count: number;
  at: V3 = [0, 0, 0];
  visible = false;

  constructor(private engine: Engine) {
    const { gl } = engine, shape = landing();
    this.timber = program(gl, VS, FS, "pier");
    this.glow = program(gl, GLOW_VS, GLOW_FS, "lantern");
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    buffer(gl, new Float32Array(shape.data));
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, 12 * i);
    }
    buffer(gl, new Uint16Array(shape.index), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    this.count = shape.index.length;
  }
  ready = () => this.timber.ready() && this.glow.ready();
  draw = () => {
    if (!this.visible) return;
    const { gl } = this.engine, p = this.timber.use();
    gl.uniform3fv(p.u("uPier"), this.at);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  };
  gleam = () => {
    if (!this.visible) return;
    const { gl } = this.engine;
    this.glow.use();
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
