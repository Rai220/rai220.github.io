import { program, type GL, type Program } from "./gl";
import { AIR, FRAME } from "./glsl";
import { add, floor, min, polar, random, type V3 } from "./math";

/** Two small showers can overlap, and there is always room for a lone meteor. */
const MAX = 9;

// Project both directions through the current lens, including the one below the lake.
// Each meteor shades just a narrow strip of sky. At far depth the mountains hide the light.
const VS = `${FRAME}
uniform vec4 uTrail[${MAX * 2}]; // start direction and age, end direction and brightness
uniform float uGrain;
out vec2 vAlong;
flat out vec3 vFall;
void main() {
  vec4 a = uTrail[gl_InstanceID * 2], b = uTrail[gl_InstanceID * 2 + 1];
  vec4 p = uVP * vec4(a.xyz, 0.), q = uVP * vec4(b.xyz, 0.);
  vec2 from = p.xy / max(.01, p.w), to = q.xy / max(.01, q.w);
  vec2 path = (to - from) * uRes.xy * .5;
  float span = max(.01, length(path)), pad = 26. * uGrain;
  vec2 along = path / span;
  vAlong = vec2(mix(-pad, span + pad, float(gl_VertexID & 1)), pad * float((gl_VertexID & 2) - 1));
  vec2 offset = mat2(along, -along.y, along.x) * vAlong;
  vFall = vec3(span, a.w, b.w * uDown.w * (1. - uFog.w));
  gl_Position = min(p.w, q.w) > .01 ? vec4(from + offset * 2. / uRes.xy, 1., 1.) : vec4(2., 2., 2., 1.);
}`;
const FS = `${FRAME}${AIR}
uniform float uGrain;
in vec2 vAlong;
flat in vec3 vFall;
out vec4 color;
float burn(float t) {
  return smoothstep(0., .18, t) * (1. - smoothstep(.65, 1., t));
}
void main() {
  float t = vFall.y, at = vAlong.x / vFall.x;
  vec2 d = vec2(vAlong.x - vFall.x * t, vAlong.y) / uGrain;
  float age = max(0., t - at), r2 = dot(d, d);
  // An incandescent head and a colder train. Each part of the trail dies away on its own clock.
  float glow = exp(-.17 * r2) + .22 * exp(-.03 * r2) + .055 * exp(-.007 * r2);
  vec3 head = vec3(1., .92, .79) * glow * burn(t) * 1.8;
  float sigma = max(.58 / uGrain, .8 - .38 * age);
  float core = exp(-.5 * d.y * d.y / (sigma * sigma)) + .11 * exp(-.04 * d.y * d.y);
  float train = core * burn(at) * exp(-3.8 * age) * (1. - smoothstep(0., 1., d.x));
  vec3 tail = mix(vec3(.72, .95, 1.), vec3(.46, .52, 1.), smoothstep(.03, .8, age)) * train;
  color = vec4((head + tail) * vFall.z * (1. - veiled()), 1.);
}`;

interface Flight {
  from: V3;
  to: V3;
  start: number;
  duration: number;
  light: number;
}

export class Meteors {
  private program: Program;
  private tracks = new Float32Array(MAX * 8);
  private shower: Flight[] = [];
  private lone?: Flight & { turn: number };

  constructor(private gl: GL) {
    this.program = program(gl, VS, FS, "meteors");
  }

  /** Through this exact point, followed by fainter neighbours from the same radiant. */
  fall(direction: V3, time: number, ratio: number) {
    const scale = min(1, ratio / 0.84),
      x = direction[0] / direction[2], y = direction[1] / direction[2],
      side = x < 0 ? -1 : 1,
      rnd = random(7319 + floor(time * 120));
    for (let i = 0; i < 4; i++) {
      // Perspective on the plane z=1 over the pass. Their lines meet beyond the picture.
      const dx = i ? (rnd() - 0.5) * 0.39 * scale : 0, dy = i ? (rnd() - 0.5) * 0.22 * scale : 0,
        point: V3 = [x + dx, y + dy, 1],
        path: V3 = [dx - side * 1.25, dy - 0.58, 0],
        size = (i ? 0.085 + 0.075 * rnd() : 0.22) * scale;
      this.shower.push({
        from: add(point, path, -0.32 * size),
        to: add(point, path, 0.68 * size),
        start: time + 0.29 * i, duration: i ? 0.45 + 0.3 * rnd() : 0.9, light: i ? 0.4 + 0.45 * rnd() : 1.3,
      });
    }
    this.shower = this.shower.slice(1 - MAX);
  }

  clear() {
    this.shower.length = 0;
  }

  /** About twice a minute a meteor crosses the valley by itself. */
  private overhead(time: number) {
    const turn = floor(time / 27);
    if (this.lone?.turn === turn) return this.lone;
    const rnd = random(turn * 7919 + 13);
    rnd();
    const start = turn * 27 + 6 + rnd() * 16, az = 158 + rnd() * 44;
    this.lone = { turn, start, from: polar(az, 20 + rnd() * 12), to: polar(az + (rnd() - 0.5) * 24, 7 + rnd() * 6), duration: 0.8, light: 0.9 };
    return this.lone;
  }

  /** Uses the same additive pass as the stars. */
  draw(time: number, grain: number) {
    let n = 0;
    const track = ({ from, to, start, duration, light }: Flight) => {
      const age = (time - start) / duration;
      if (age < 0 || age > 2) return;
      this.tracks.set([...from, age, ...to, light], n++ * 8);
    };
    track(this.overhead(time));
    this.shower.forEach(track);
    if (!n || !this.program.ready()) return;
    const gl = this.gl, p = this.program.use();
    gl.uniform1f(p.u("uGrain"), grain);
    gl.uniform4fv(p.u("uTrail"), this.tracks, 0, n * 8);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
}
