import { program, type GL } from "../gl";
import { FRAME, PIXELS } from "../glsl";
import { CRAG } from "../places";

/** Windblown ice catches the low sun. The closest grains spread into soft discs.
 * The first point is the glow of the lantern, moving with the swinging flame. */
const VS = `${FRAME}${PIXELS}
uniform float uPower;
out vec3 vLight; out float vShape;
float seed(float i) { return fract(52.982 * fract(i * .06711056)); }
void main() {
  float i = float(gl_VertexID), t = uCam.w;
  float a = seed(i), b = seed(i * 37.), c = seed(i * 13.);
  float age = fract(c - t * (.048 + .045 * a));
  float x = (age - .5) * 11., y = .24 + 3.18 * b + .17 * sin(x * 1.5 + i + t * .48);
  vec3 p = vec3(${CRAG.join(",")}) + vec3(x, y, 5.4 * a - 1.84 + .34 * x);
  float blur = smoothstep(1., 3.5, p.z - ${CRAG[2]});
  float flash = .5 + .5 * sin(i * 3.5 + t * (1. + b * 3.1));
  float fade = smoothstep(0., .22, min(age, 1. - age));
  float size = .018 + .017 * c + .032 * blur;
  vLight = vec3(1., .85, .56) * (.09 + .76 * flash * flash * flash) * fade * (1. - .8 * blur);
  if (gl_VertexID == 0) {
    p = uLampB.xyz + vec3(0., .004, .045); size = .39;
    vLight = vec3(.43, .23, .066) * (.94 + .06 * sin(t * 13.));
    blur = -1.;
  }
  gl_Position = uVP * vec4(p, 1.);
  gl_PointSize = clamp(pixels(size, max(.2, gl_Position.w)), 2., 136.);
  vLight *= uPower;
  vShape = blur;
}`;
const FS = `precision highp float;
in vec3 vLight; in float vShape; out vec4 color;
void main() {
  vec2 q = 2. * gl_PointCoord - 1.;
  float r = dot(q, q);
  float k = mix(exp(-11. * r), 1. - smoothstep(.13, .63, r), max(vShape, 0.));
  if (vShape < 0.) k += exp(-4.8 * r) * .28;
  color = vec4(vLight * k, 0.);
}`;

/** A single draw with no particle buffers, textures or CPU simulation. */
export function drift(gl: GL) {
  const p = program(gl, VS, FS, "drift"),
    empty = gl.createVertexArray()!;
  return {
    ready: p.ready,
    draw(rich: boolean, power: number) {
      if (power < 0.004) return;
      p.use();
      gl.uniform1f(p.u("uPower"), power);
      gl.bindVertexArray(empty);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, rich ? 122 : 1);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
