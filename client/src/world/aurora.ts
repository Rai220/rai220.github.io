import { program, type GL, type Program } from "./gl";
import { FRAME } from "./glsl";

const STEPS = 576;

// Each curtain is a strip folded back on itself. One pair of vertices per column
// of light, aligned with the same magnetic field. The lake sees the same strips
// through the mirrored lens, behind the mountains, before the stars are drawn.
const VS = `${FRAME}
uniform sampler2D tNoise;
uniform vec2 uSize;
uniform vec4 uLake;
out vec4 vLight;
out vec2 vSky;
void main() {
  float i = float(gl_InstanceID), t = uCam.w, layer = i * 2.38;
  float s = float(gl_VertexID / 2) * 2.7 / ${STEPS}. - 1.35;
  float w = s * 8.7 + layer + .42 * sin(t * .17 + s * 4. + layer);
  float a = w + .19 * sin(w * 2.4 + t * .14) + .29 * sin(3.2 * s - t * .21);
  float bend = sin(w * 2.7 + t * .26 + layer + .8);
  float x = s + .114 * sin(a) + .025 * bend;
  float foot = .223 + .28 * x * x - .076 * cos(a + .9) + .034 * bend + .027 * i;
  float h = float(gl_VertexID & 1) * .92 - .12;
  // Vertical filaments converge slightly above us.
  float height = h * (.29 + .13 * foot + .04 * sin(w + t * .25));
  vec2 sky = vec2(x - height * (.16 * x + .06), foot + height);
  vec3 ray = vec3(vec2(-sky.x, sky.y) * uSize, 1.);
  gl_Position = (uVP * vec4(ray, 0.)).xyww;
  vec4 wind = textureLod(tNoise, vec2(s * 1.6 - t * .0043, .21 + layer + t * .017), 0.);
  float bright = .72 + .55 * sin(w + t * .36) * sin(s * 3.27 + t * .23) + 1.25 * (wind.r - .5);
  float weight = i == 0. ? .86 : i == 1. ? .54 : .38;
  vLight = vec4(s + layer, h, weight * (.12 + max(0., bright)) * uLake.w, wind.a + i * .1);
  vSky = sky;
}`;

const FS = `${FRAME}
uniform sampler2D tNoise;
uniform vec2 uSize;
uniform vec4 uLake;
in vec4 vLight;
in vec2 vSky;
out vec4 color;
void main() {
  float t = uCam.w, h = vLight.y, s = vLight.x + t * .004;
  // At the bottom oxygen glows green, higher up the light softens into violet.
  vec4 folds = texture(tNoise, vec2(s * 7.5, t * .026 + .78));
  vec4 fine = texture(tNoise, vec2(s * 33., .45 - t * .054));
  float rays = max(.08, .89 + 1.82 * (folds.r - .5) + .89 * (fine.r - .5) + .54 * (fine.g - .36));
  float altitude = h * (1.38 - .68 * vLight.w);
  float shine = smoothstep(-.031, .015, h) * exp2(-7.8 * max(0., altitude));
  float glow = exp2(-11. * abs(h - .04)) * .19 * smoothstep(-.12, -.05, h);
  vec3 hem = mix(vec3(.018, .95, .43), vec3(.025, .76, .93), smoothstep(.34, .89, vLight.w));
  vec3 gas = mix(hem, vec3(.55, .21, .95), smoothstep(.035, .46, altitude));
  // Keep stronger light at the edges of the title and low in the pass.
  float sides = smoothstep(.37, .66, abs(vSky.x)) * (1. - smoothstep(.38, .59, vSky.y));
  float edges = sides + .56 * (1. - smoothstep(.2, .31, vSky.y));
  float light = vLight.z * (.2 + .8 * min(1., edges)) * (1. - smoothstep(.6, .8, h));
  // Faint emissions are lost in the moon's halo.
  vec2 moon = vec2(-vSky.x, vSky.y) * uSize - uLake.xy / uLake.z;
  light *= .1 + .9 * smoothstep(.0004, .004, dot(moon, moon));
  // A fold seen edge-on shrinks to a haze, without a hard vertical seam.
  float width = abs(dFdx(vSky.x)) / max(1.e-6, abs(dFdx(s)));
  color = vec4(gas * light * (shine * rays + glow) * .49 * smoothstep(.05, .84, width), 0.);
}`;

export class Aurora {
  private program: Program;
  size: [number, number] = [1, 1];
  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "aurora");
  }

  ready = () => this.program.ready();

  /** The scene clock in Frame also keeps the sky still under reduced motion. */
  draw(lake: Float32Array) {
    const gl = this.gl, p = this.program.use();
    gl.uniform2f(p.u("uSize"), ...this.size);
    gl.uniform4fv(p.u("uLake"), lake);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STEPS + 1) * 2, 3);
  }
}
