import type { Engine } from "../engine";
import { spare } from "../idle";
import { program, texture, UNITS, type Program } from "../gl";
import { AIR, FRAME } from "../glsl";
import { clamp, cos, exp, max, mix3, PI, type V3 } from "../math";

/** What the page wants to see: a video by its YouTube id, or, when there is none, the words of a post. */
export interface Slide {
  still: string;
  title: string;
  note: string;
  /** Its place in its own list. */
  order: number;
}
/** The cloth in metres: width, height, and how far its lower edge hangs above the sand. */
export const WIDE = 11.2,
  HIGH = 6.3,
  LOW = 3.05;
const W = 768,
  H = 432,
  CELLS = [22, 12];

/** Stills of the videos, 480 x 270, named by YouTube id. A new video needs one more file here. */
const STILLS = Object.fromEntries(
  Object.entries(import.meta.glob<string>("./stills/*.webp", { eager: true, query: "?url", import: "default" })).map(([path, url]) => [path.slice(9, -5), url]),
);

/** Where a point of the cloth is on the strip of film, and what is there. The next picture follows below a black bar. */
const STRIP = `
uniform sampler2D tFilmA, tFilmB;
uniform vec4 uShow;  // how far the strip has moved, 1 when A is the old picture, light, cloth that is up
vec3 still(vec2 p, bool old, float soft) {
  return old == (uShow.y > .5) ? textureLod(tFilmA, vec2(p.x, 1. - p.y), soft).rgb : textureLod(tFilmB, vec2(p.x, 1. - p.y), soft).rgb;
}
vec3 film(vec2 p, float soft) {
  float y = p.y - uShow.x * 1.07;
  bool old = y > -.035;
  if (!old) y += 1.07;
  return still(vec2(p.x, clamp(y, 0., 1.)), old, soft) * (smoothstep(-.004, .004, y) * smoothstep(1.004, .996, y));
}
`;
const PLACE = `
uniform vec3 uFoot, uSide, uFace, uLens;
`;
const SHEET_VS = `${FRAME}${PLACE}
uniform vec4 uShow;
out vec3 vPos, vNormal; out vec2 vAt;
float loose(vec2 q) {
  // Laced to the frame along its edges, the middle fills and falls with the evening wind.
  float t = uCam.w, k = 16. * q.x * (1. - q.x) * q.y * (1. - q.y);
  return k * (.085 * sin(t * .8 + q.x * 2.6) + .035 * sin(t * 1.9 + q.y * 4. + q.x * 5.) - .05);
}
vec3 at(vec2 q) { return uFoot + uSide * (q.x - .5) * ${WIDE.toFixed(2)} + vec3(0., ${LOW.toFixed(2)} + q.y * uShow.w * ${HIGH.toFixed(2)}, 0.) + uFace * loose(q); }
void main() {
  int n = gl_VertexID / 6, k = gl_VertexID % 6;
  vec2 q = (vec2(n % ${CELLS[0]}, n / ${CELLS[0]}) + vec2(k == 1 || k == 3 || k == 4, k == 2 || k == 4 || k == 5)) / vec2(${CELLS.map((n) => n + ".").join()});
  vPos = at(q); vAt = vec2(q.x, q.y * uShow.w);
  vNormal = normalize(cross(at(q + vec2(.02, 0.)) - at(q - vec2(.02, 0.)), at(q + vec2(0., .02)) - at(q - vec2(0., .02))));
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const SHEET_FS = `${FRAME}${AIR}${STRIP}
in vec3 vPos, vNormal; in vec2 vAt; out vec4 color;
/** Scene light that finish() turns into the given colour on the screen. */
vec3 unshown(vec3 y) { vec3 a = 2.51 - 2.43 * y, b = .59 * y - .03; return (b + sqrt(b * b + .56 * a * y)) / (2. * a * uUp.w); }
float hash(float n) { return fract(sin(n * 91.7) * 4371.3); }
float noise(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.1); }
void main() {
  if (vPos.y < uRes.w) discard;
  vec3 n = normalize(vNormal), v = normalize(uCam.xyz - vPos);
  bool back = dot(n, v) < 0.; if (back) n = -n;
  // A black border frames the picture, as in any proper cinema.
  vec2 e = min(vAt, 1. - vAt) * vec2(${WIDE.toFixed(2)}, ${HIGH.toFixed(2)}), p = (vAt - vec2(.014, .025)) / vec2(.972, .95);
  float border = smoothstep(.16, .13, min(e.x, e.y));
  float t = floor(uCam.w * 14.), run = smoothstep(0., .12, uShow.x) * smoothstep(1., .88, uShow.x);
  // The gate trembles by less than a thousandth.
  p += (vec2(hash(t), hash(t + 7.)) - .5) * vec2(.0008, .0012);
  float fine = max(0., log2(max(length(dFdx(p)), length(dFdy(p))) * 700.) - .3);
  vec3 c = film(p, fine);
  if (run > 0.) c = mix(c, (film(p + vec2(0., .02), 1.) + film(p - vec2(0., .02), 1.) + film(p + vec2(0., .045), 2.)) / 3., run);
  // Grain belongs to the film, so it is added before the light.
  c = pow(clamp(c + (noise(gl_FragCoord.xy + t * 17.) - .5) * .034 * (.35 + c), 0., 1.), vec3(2.2));
  vec2 q = vAt * 2. - 1.;
  float spot = 1.06 - .20 * dot(q, q), scratch = smoothstep(.0011, .0003, abs(p.x - hash(floor(uCam.w * 5.)))) * step(.72, hash(floor(uCam.w * 5.) + 3.)) * .10;
  float specks = smoothstep(.018, .012, length((p - vec2(hash(t + 1.), hash(t + 2.))) * vec2(1.78, 1.) * (2.4 + 3. * hash(t + 5.)))) * step(.86, hash(t + 4.)) * .35;
  c = c * spot * (1. - specks) + scratch * (.2 + c);
  vec3 cloth = vec3(.80, .78, .74) * (1. - border * .94), amb = mix(uDown.rgb, uUp.rgb, n.y * .5 + .5) + uSunCol.rgb * max(0., dot(n, uSun.xyz)) * .5;
  vec3 light = unshown(clamp(c * (1. - border), 0., .95)) * uShow.z;
  // Seen from behind, the cloth lets a third of the picture through.
  c = cloth * amb * mix(.75, .22, uShow.z) + light * (back ? .3 : 1.);
  color = vec4(finish(haze(c, vPos)), 1.);
}`;

// The light on its way: a pyramid from the lens to the edges of the cloth. Every ray carries the colour it will paint.
const BEAM_VS = `${FRAME}${PLACE}
out vec3 vPos;
void main() {
  const int F[18] = int[18](0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 4, 3, 1, 3, 2);
  int k = F[gl_VertexID]; vec2 q = vec2(k == 2 || k == 3, k > 2);
  vec3 p = uFoot + uSide * (q.x - .5) * ${WIDE.toFixed(2)} + vec3(0., ${LOW.toFixed(2)} + q.y * ${HIGH.toFixed(2)}, 0.);
  vPos = k == 0 ? uLens : mix(uLens, p, .985);
  gl_Position = uVP * vec4(vPos, 1.);
}`;
const BEAM_FS = `${FRAME}${AIR}${PLACE}${STRIP}
uniform sampler2D tNoise;
in vec3 vPos; out vec4 color;
void main() {
  vec3 v = vPos - uCam.xyz; float far = length(v); v /= far;
  // The far side is under this pixel. The near side is where the ray comes in through one of the four walls.
  vec3 o = uFoot + vec3(0., ${(LOW + HIGH / 2).toFixed(3)}, 0.) - uLens, a = uSide * ${(WIDE / 2).toFixed(2)}, b = vec3(0., ${(HIGH / 2).toFixed(3)}, 0.), s = uCam.xyz - uLens;
  float near = .3, deep = dot(o, uFace);
  vec3 walls[4] = vec3[4](cross(o - a, b), -cross(o + a, b), -cross(o - b, a), cross(o + b, a));
  for (int i = 0; i < 4; i++) {
    vec3 w = walls[i] * sign(dot(walls[i], o));
    float f = dot(w, s), g = dot(w, v);
    if (g > 0.) near = max(near, -f / g);
  }
  float span = max(0., far - near), step_ = span / 9., t = near + step_ * grain(gl_FragCoord.xy), time = uCam.w;
  vec3 sum = vec3(0.);
  for (int i = 0; i < 9; i++, t += step_) {
    vec3 p = uCam.xyz + v * t, l = p - uLens;
    float w = dot(l, uFace) / deep; // 0 at the lens, 1 at the cloth
    if (w < .012 || w > 1.) continue;
    vec3 q = uLens + l / w - uFoot;
    float dust = textureLod(tNoise, vec2(dot(p, uSide) * .09 + time * .012, p.y * .13 - time * .009), 0.).r * textureLod(tNoise, vec2(p.z * .31 + time * .021, p.y * .36 + p.x * .2), 0.).a;
    sum += film(vec2(dot(q, uSide) / ${WIDE.toFixed(2)} + .5, (q.y - ${LOW.toFixed(2)}) / ${HIGH.toFixed(2)}), 4.5) * (.25 + 2.6 * dust) / (w * w * 1.6 + .02);
  }
  vec3 c = sum * step_ * .0105 * uShow.z * (1. - hazeAmount(vPos, v, near)) * (1. - uFog.w);
  color = vec4(c * vec3(1., .97, .9) * (1. - .85 * veiled()), 0.);
}`;

/** The cloth, the film that runs on it and the light in between. */
export class Film {
  private sheet: Program;
  private beam: Program;
  private empty: WebGLVertexArrayObject;
  private maps: WebGLTexture[] = [];
  private pen: CanvasRenderingContext2D;
  private eye: CanvasRenderingContext2D;
  private stills = new Map<string, Promise<ImageBitmap | null>>();
  /** Which of the two pictures is on the cloth, or on its way out. */
  private old = 0;
  private turn = 0;
  private wanted: Slide | null = null;
  private shown = "";
  private busy = false;
  /** 0 with the lamp out, 1 with the film running; the share of the cloth that is up. */
  light = 0;
  up = 1;
  lens: V3 = [0, 0, 0];
  /** Average colour of the picture: what the first rows are bathed in. */
  tint: V3 = [0.4, 0.4, 0.4];
  private mean: [V3, V3] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  /** Called when the next picture starts to move. */
  onturn?: () => void;

  constructor(
    private engine: Engine,
    private foot: V3,
    private side: V3,
    private face: V3,
  ) {
    const { gl } = engine;
    this.sheet = program(gl, SHEET_VS, SHEET_FS, "film");
    this.beam = program(gl, BEAM_VS, BEAM_FS, "beam");
    this.empty = gl.createVertexArray()!;
    const canvas = (w: number, h: number, often = false) => Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: often })!;
    this.pen = canvas(W, H);
    this.eye = canvas(16, 9, true);
    this.eye.imageSmoothingQuality = "high";
    for (const unit of ["tFilmA", "tFilmB"] as const) this.maps.push(texture(gl, unit, [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], 1, 1, new Uint8Array([0, 0, 0, 255])));
  }

  private load(id: string) {
    let still = this.stills.get(id);
    if (!still) {
      const url = STILLS[id];
      still = url ? fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b)).catch(() => null) : Promise.resolve(null);
      this.stills.set(id, still);
    }
    return still;
  }
  /** Fetches all stills when the reader comes near, so that none of them has to be waited for. */
  prepare() {
    for (const id in STILLS) this.load(id);
  }
  /** Asks for a picture. While one is moving, only the last wish counts. */
  show(slide: Slide) {
    this.wanted = slide;
    this.next();
  }
  /** Makes the picture and hands it to the graphics card, then lets the strip run. */
  private async next() {
    const slide = this.wanted;
    if (this.busy || !slide || slide.title === this.shown) return;
    this.busy = true;
    let ready = false;
    // Where nothing moves by itself, the world looks up when a job is done.
    spare((function* () { while (!ready) yield true; })());
    // Nobody waits for a slow line: after three seconds the words of the row appear instead.
    const still = slide.still ? await Promise.race([this.load(slide.still), new Promise<null>((late) => setTimeout(late, 3000, null))]) : null;
    if (still) this.pen.drawImage(still, 0, 0, W, H);
    else await this.caption(slide);
    const { gl } = this.engine,
      k = 1 - this.old;
    gl.activeTexture(gl.TEXTURE0 + UNITS[k ? "tFilmB" : "tFilmA"]);
    gl.bindTexture(gl.TEXTURE_2D, this.maps[k]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.pen.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.eye.drawImage(this.pen.canvas, 0, 0, 16, 9);
    const mean: V3 = [0, 0, 0];
    this.eye.getImageData(0, 0, 16, 9).data.forEach((v, i) => i % 4 < 3 && (mean[i % 4] += (v / 255) ** 2.2 / 144));
    this.mean[k] = mean;
    this.shown = slide.title;
    // A still that comes late takes the place of the words, if the reader is still there.
    if (slide.still && !still)
      this.load(slide.still).then((late) => {
        if (!late || this.wanted !== slide) return;
        this.shown = "";
        this.next();
      });
    ready = true;
    this.turn = 1e-6;
    this.onturn?.();
  }
  /** A post is words, so it gets what words got before films could talk: a card. */
  private async caption({ title, note }: Slide) {
    const c = this.pen,
      cream = "#f3e6c8";
    await Promise.all([document.fonts.load("840 40px Flex", title), document.fonts.load('500 24px Geologica', note)]).catch(() => {});
    const ground = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
    ground.addColorStop(0, "#1c1712");
    ground.addColorStop(1, "#070606");
    c.fillStyle = ground;
    c.fillRect(0, 0, W, H);
    // Two lines round the edge, with the corners turned in.
    c.strokeStyle = cream;
    for (const [d, r, w] of [[24, 26, 3], [36, 26, 1.2]]) {
      c.lineWidth = w;
      c.beginPath();
      for (const [x, y, a] of [[d, d, 0], [W - d, d, 1], [W - d, H - d, 2], [d, H - d, 3]]) c.arc(x, y, r, ((a + 1) * PI) / 2, (a * PI) / 2, true);
      c.closePath();
      c.stroke();
    }
    // A paper plane between two rules says where the words come from.
    c.fillStyle = cream;
    c.fill(new Path2D("M414 58 354 82l20 8zM414 58l-36 34 4 18 9-12zM414 58l-19 41 16 9z"));
    c.fillRect(196, 84, 128, 2);
    c.fillRect(444, 84, 128, 2);
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    // The largest letters that leave no more than four lines.
    const words = title.replace(/\u2060/g, "").split(" ");
    let lines: string[] = [],
      size = 62;
    for (; size > 30; size -= 3) {
      c.font = `840 expanded ${size}px Flex, "Arial Black", sans-serif`;
      lines = [""];
      for (const word of words) {
        const line = (lines[lines.length - 1] + " " + word).trim();
        if (c.measureText(line).width > W - 150) lines.push(word);
        else lines[lines.length - 1] = line;
      }
      if (lines.length * size * 1.16 < 212 && lines.every((l) => c.measureText(l).width <= W - 150)) break;
    }
    const step = size * 1.16,
      top = 226 - ((lines.length - 1) * step) / 2 + size * 0.36;
    lines.forEach((line, i) => c.fillText(line, W / 2, top + i * step));
    c.font = '500 25px Geologica, "Segoe UI", sans-serif';
    c.globalAlpha = 0.82;
    c.fillText(note, W / 2, H - 66, W - 150);
    c.globalAlpha = 1;
  }

  update(dt: number, still: boolean) {
    if (this.turn > 0) {
      this.turn = still ? 1 : this.turn + dt / 0.55;
      if (this.turn >= 1) {
        this.old = 1 - this.old;
        this.turn = 0;
        this.busy = false;
        this.next();
      }
    }
    const t = clamp(this.turn);
    this.tint = mix3(this.mean[this.old], this.mean[1 - this.old], t);
  }
  private use(p: Program) {
    const { gl } = this.engine,
      t = clamp(this.turn);
    p.use();
    gl.uniform3fv(p.u("uFoot"), this.foot);
    gl.uniform3fv(p.u("uSide"), this.side);
    gl.uniform3fv(p.u("uFace"), this.face);
    gl.uniform3fv(p.u("uLens"), this.lens);
    // The strip starts with a jerk and runs a finger's breadth too far before the claw holds it.
    gl.uniform4f(p.u("uShow"), t && t < 1 ? 1 - exp(-10 * t) * cos(6 * t) : t, this.old ? 0 : 1, this.light, max(0.001, this.up));
    gl.bindVertexArray(this.empty);
  }
  drawSheet = () => {
    if (this.up < 0.01) return;
    const { gl } = this.engine;
    this.use(this.sheet);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, CELLS[0] * CELLS[1] * 6);
    gl.enable(gl.CULL_FACE);
  };
  drawBeam = (mirrored: boolean) => {
    if (mirrored || this.light < 0.01) return;
    const { gl } = this.engine;
    this.use(this.beam);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    // Only the far walls: each pixel of the light is worked out once.
    gl.cullFace(gl.FRONT);
    gl.drawArrays(gl.TRIANGLES, 0, 18);
    gl.cullFace(gl.BACK);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  ready = () => [this.sheet, this.beam].map((p) => p.ready()).every(Boolean);
}
