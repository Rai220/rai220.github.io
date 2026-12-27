import { program, type GL, type Program } from "./gl";
import { AIR, FRAME } from "./glsl";
import { LAMPLIGHT, type Mosaic } from "./mosaic";
import { AIM, FLOODS } from "./wall";

const N = FLOODS.length;

// One quad per lamp lies along its beam and turns to the visitor, one more is the glare of the glass.
// The last quad lies on the sand: the shadow the wanderer throws in the light that comes off the wall.
const VS = `${FRAME}${LAMPLIGHT}
uniform float uFlicker[${N}]; uniform vec4 uFeet; // on the ground between his feet, strength
out vec3 vPos, vWall; out vec2 vAt; flat out vec2 vLamp;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); int i = gl_InstanceID % ${N};
  if (gl_InstanceID == ${N * 2}) {
    vPos = uFeet.xyz + vec3(q.y * .9 + (q.x - .5) * 1.1, .035, -q.y * 2.9 + .14); vWall = vec3(0.); vAt = q; vLamp = vec2(uFeet.w, 2.);
    gl_Position = uVP * vec4(vPos, 1.); gl_Position.z -= .0004 * gl_Position.w;
    return;
  }
  vec4 f = uFlood[i]; bool glare = gl_InstanceID >= ${N};
  vec3 axis = normalize(vec3(0., ${AIM}. - f.y, -f.z)), eye = outward(uCam.xyz - vec3(uHome.x, uHome.y, uHome.z)), lens = f.xyz + axis * .22;
  vec3 side = normalize(cross(axis, eye - lens)), p;
  if (glare) {
    // Seen from behind, a lamp glows around its rim only: then the glare hangs behind the drum.
    vec3 v = normalize(eye - lens), r = normalize(cross(vec3(0., 1., 0.), v));
    p = lens + (r * (q.x * 2. - 1.) + cross(v, r) * (q.y * 2. - 1.)) * 1.7 + v * mix(-.7, .35, smoothstep(-.05, .3, dot(axis, v)));
  }
  else p = lens + axis * q.y * 12.5 + side * (q.x * 2. - 1.) * (.42 + q.y * 5.6);
  vWall = p; vPos = world(p); vAt = q; vLamp = vec2(f.w * uFlicker[i], glare ? 1. : 0.);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const FS = `${FRAME}${AIR}
uniform sampler2D tNoise;
in vec3 vPos, vWall; in vec2 vAt; flat in vec2 vLamp;
out vec4 color;
void main() {
  float a; vec2 q = vAt * 2. - 1.;
  if (vLamp.y > 1.5) {
    // Two legs at first, then one soft body.
    float far = vAt.y, x = (abs(q.x * .55) - .125 * (1. - smoothstep(.15, .4, far))) / (.05 + .2 * far);
    color = vec4(0., 0., 0., vLamp.x * .62 * exp(-x * x) * exp(-far * 2.3) * smoothstep(0., .05, far) * smoothstep(1., .6, far));
    return;
  }
  if (vLamp.y > .5) { float r = length(q); a = .5 * pow(max(0., 1. - r), 3.) + .5 * pow(max(0., 1. - r * 2.6), 2.); }
  else {
    // Dust drifts through the light. The beam is gone before it meets the wall.
    float s = q.x, dust = texture(tNoise, vec2(vWall.x * .11 + uCam.w * .018, vWall.y * .09 - uCam.w * .011)).r * texture(tNoise, vec2(vWall.x * .5 + uCam.w * .05, vWall.y * .3)).a;
    a = .29 * exp(-s * s * 4.) * (.3 + 2.6 * dust) / (.6 + vAt.y * 5.) * smoothstep(1., .5, vAt.y) * smoothstep(1., .6, abs(s)) * smoothstep(0., .03, vAt.y);
  }
  vec3 v = vPos - uCam.xyz; float d = length(v);
  a *= vLamp.x * .0068 * (1. - hazeAmount(vPos, v / d, d)) * (1. - uFog.w) + grain(gl_FragCoord.xy) * .0001;
  color = vec4(vec3(1., .78, .52) * a, 0.);
}`;

/** Light you can see: shafts in the dusty air, the glare of the lamps, and one shadow. */
export class Beams {
  private program: Program;
  private empty: WebGLVertexArrayObject;
  /** A lamp that is still warming up stutters. */
  readonly flicker = new Float32Array(N).fill(1);
  readonly feet = new Float32Array(4);
  constructor(
    private gl: GL,
    private mosaic: Mosaic,
  ) {
    this.program = program(gl, VS, FS, "beams");
    this.empty = gl.createVertexArray()!;
  }
  draw = () => {
    const { gl } = this,
      p = this.program.use();
    this.mosaic.light(p);
    gl.uniform1fv(p.u("uFlicker[0]"), this.flicker);
    gl.uniform4fv(p.u("uFeet"), this.feet);
    gl.bindVertexArray(this.empty);
    gl.enable(gl.BLEND);
    // Light has no alpha and is added; the shadow has nothing else.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N * 2 + (this.feet[3] ? 1 : 0));
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => this.program.ready();
}
