import { Cast } from "./cast";
import { Clouds, type Bank } from "./clouds";
import cloudsUrl from "./clouds.webp?url";
import { buffer, texture, UNITS, type GL } from "./gl";
import { F, FRAME_FLOATS } from "./glsl";
import { Letters } from "./letters";
import { clamp, floor, invert, lookAt, mat4, min, mul, norm, PI, perspective, polar, sub, type V3 } from "./math";
import { N, SKY_SIZE, type Light } from "./mood";
import { noiseTexture } from "./noise";
import { Sky } from "./sky";
import { SEA } from "./summit/picture";
import { Terrain } from "./terrain";

export interface View {
  eye: V3;
  at: V3;
  /** Vertical field of view, degrees. */
  fov: number;
  roll?: number;
  /** Slides the picture: 1 moves it by half the screen. Keeps room for text without turning the camera. */
  shift?: [number, number];
}
export interface Lamp {
  at: V3;
  radius: number;
  color: V3;
}

/** Owns the WebGL context, the shared frame state and the order things are drawn in. */
export class Engine {
  readonly gl: GL;
  readonly land: Terrain;
  readonly sky: Sky;
  readonly cast: Cast;
  readonly clouds: Clouds;
  readonly letters: Letters;
  readonly frame = new Float32Array(FRAME_FLOATS);
  readonly vp = mat4();
  readonly inverse = mat4();
  private proj = mat4();
  private view = mat4();
  private store: WebGLBuffer;
  private skyTexture: WebGLTexture;
  private light: Light | null = null;
  width = 1;
  height = 1;
  /** Picture elements per CSS pixel. */
  private grain = 1;
  /** Cloud sea: top, softness, opacity; whiteout inside it. */
  sea: [number, number, number] = [0, 1, 0];
  whiteout = 0;
  /** Height of the underside of that cloud; far down means there is no way out of it. */
  deck = -5000;
  /** How dark the shadows of drifting clouds are, 0..1. */
  overcast = 0;
  /** Strength (-1 dark .. 1 light), reach across the picture, 1 for text at the bottom, 1 to keep to the corner. */
  veil: [number, number, number, number] = [0, 0.6, 0, 0];
  rise = 1;
  private raised = 0;
  private turned = 0;
  /** Degrees added to the height of the sun and of the main light: the sunrise, and room above the name on phones. */
  set lift(degrees: number) {
    if (degrees === this.raised) return;
    this.raised = degrees;
    this.point();
  }
  /** Degrees by which somebody has pushed the main light aside. Then it climbs a little, so no shadow gets longer. */
  set swing(degrees: number) {
    if (degrees === this.turned) return;
    this.turned = degrees;
    this.point();
  }
  /** Draws the colours around the sun together, for windows that see only a slice of the world. */
  squeeze = 1;
  /** Light of the opening, 0 before the sun is up. */
  dawn = 1;
  /** Clouds closer than this take on no deeper colour. It grows on the way down, where they are all around. */
  bright = 100;
  /** 1 keeps sunlight off the ground in the lower part of an upright window, where the words are. */
  calm = 0;
  lamps: [Lamp | null, Lamp | null] = [null, null];
  banks: { bank: Bank; opacity: number; offset?: V3 }[] = [];
  showLetters = true;
  /** High above the clouds the valley is out of sight, together with the shadows that fall on it. */
  showLand = true;
  /** Extra passes registered by scenes. They learn whether a reflection is being drawn. */
  solids: ((mirrored: boolean) => void)[] = [];
  blends: ((mirrored: boolean) => void)[] = [];
  /** Runs before the main picture: reflections, screens, anything rendered to a texture. */
  before: ((view: View, time: number) => void)[] = [];
  /** 1 on capable hardware, lower when frames are late. Scenes scale optional detail by it. */
  quality = 1;

  constructor(readonly canvas: HTMLCanvasElement, gl: GL) {
    this.gl = gl;
    // Values that are flat across a triangle come from its last corner by default, which Direct3D and Metal can only
    // imitate at a price. Where that is so, the browser lets us take the first corner; all of ours are the same anyway.
    (gl.getExtension("WEBGL_provoking_vertex") as { provokingVertexWEBGL(mode: number): void } | null)?.provokingVertexWEBGL(0x8e4d);
    noiseTexture(gl);
    this.skyTexture = texture(gl, "tSky", [gl.RGBA16F, gl.RGBA, gl.FLOAT], ...SKY_SIZE, new Float32Array(SKY_SIZE[0] * SKY_SIZE[1] * 4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.sky = new Sky(gl);
    this.land = new Terrain(gl);
    this.cast = new Cast(gl);
    this.letters = new Letters(gl);
    this.clouds = new Clouds(gl, cloudsUrl);
    this.store = buffer(gl, this.frame.byteLength, gl.UNIFORM_BUFFER, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.store);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  resize(width: number, height: number) {
    this.grain = width / (this.canvas.clientWidth || width);
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = this.width = width;
    this.canvas.height = this.height = height;
  }

  /** Where a world point lands in the last picture: clip x, y and distance in front of the lens. */
  project(p: V3): V3 {
    const m = this.vp,
      w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [
      (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w,
      (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w,
      w,
    ];
  }

  /** Direction from the lens through a point of the last picture, clip x and y. */
  ray(x: number, y: number): V3 {
    const m = this.inverse,
      at = (z: number) => {
        const w = m[3] * x + m[7] * y + m[11] * z + m[15];
        return [0, 1, 2].map((i) => (m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]) / w) as V3;
      };
    return norm(sub(at(1), at(-1)));
  }

  setLight(l: Light) {
    const gl = this.gl,
      n = l.numbers,
      f = this.frame;
    this.light = l;
    gl.activeTexture(gl.TEXTURE0 + UNITS.tSky);
    gl.bindTexture(gl.TEXTURE_2D, this.skyTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ...SKY_SIZE, gl.RGBA, gl.FLOAT, l.sky);
    f[F.sun + 3] = 1;
    f.set([n[N.light], n[N.light + 1], n[N.light + 2], 1 - n[N.stars]], F.light);
    f.set([n[N.up], n[N.up + 1], n[N.up + 2], n[N.exposure]], F.up);
    f.set([n[N.down], n[N.down + 1], n[N.down + 2], n[N.stars]], F.down);
    f.set([n[N.glow], n[N.glow + 1], n[N.glow + 2], n[N.glowK]], F.glow);
    f.set([n[N.haze], n[N.haze + 1], n[N.haze + 2], 0], F.fog);
    f.set([0, 0, n[N.snow], n[N.sparkle]], F.style);
    f.set([...l.moon, n[N.moon]], F.moon);
    f[F.disc + 3] = l.azimuth / 360;
    this.point();
  }
  /** Directions of the main light and of the sun. */
  private point() {
    if (!this.light) return;
    // The key light never shines from below the ground: after sunset the afterglow or the moon takes over.
    const n = this.light.numbers;
    this.frame.set(polar(n[N.key] + this.turned, n[N.key + 1] + this.raised + 0.2 * Math.abs(this.turned)), F.sun);
    this.frame.set(polar(n[N.azimuth], n[N.azimuth + 1] + this.raised), F.disc);
  }

  /** The veil behind text takes its colour from the sky around the main light. */
  private tint({ sky, azimuth, numbers }: Light): V3 {
    const dark = this.veil[0] < 0,
      turn = (numbers[N.key] - azimuth) / 360,
      x = (clamp((turn - Math.round(turn)) * this.squeeze, -0.5, 0.5) + 0.5) * SKY_SIZE[0] - 0.5,
      at = (column: number, c: number) => sky[((dark ? 60 : 50) * SKY_SIZE[0] + ((column + SKY_SIZE[0]) % SKY_SIZE[0])) * 4 + c];
    return [0, 1, 2].map((c) => (at(floor(x), c) * (1 - x + floor(x)) + at(floor(x) + 1, c) * (x - floor(x))) * (dark ? 0.35 : 1)) as V3;
  }

  /** Points `project` through this view before anything is drawn. With `mirror` the world is upside down. */
  aim(view: View, mirror?: number) {
    perspective(this.proj, (view.fov * PI) / 180, this.width / this.height, 0.25, 12000, ...(view.shift ?? [0, 0]));
    lookAt(this.view, view.eye, view.at, view.roll);
    mul(this.vp, this.proj, this.view);
    if (mirror === undefined) return;
    const r = mat4();
    r[5] = -1;
    r[13] = 2 * mirror;
    mul(this.vp, this.vp.slice(), r);
  }

  /** Some GPUs shade even the sky behind the opaque sea, especially with MSAA.
   * The summit sea extends 6580 m ahead and 120 + 1.25 × distance to each side.
   * Project a smaller trapezoid and skip only rows completely inside it. */
  private skyBase([x, , z]: V3, height: number) {
    const edge = (side: number) => {
      const [a, bottom, near] = this.project([x + side * 120, SEA - 2, z - 15]),
        [b, top, far] = this.project([x + side * 7200, SEA - 2, z - 6000]);
      // At a steep angle or on an ultrawide screen a corner may see past the sea.
      return near > 1 && far > 1 && side * a > 1.01 && side * b > 1.01 && bottom < -1.01 ? top : -1;
    };
    return clamp(floor((1 + min(edge(-1), edge(1))) * height / 2) - 2, 0, height);
  }

  /**
   * Draws the world. With `mirror` it draws the reflection seen in a horizontal surface at that
   * height, leaving out everything below it: render that into a texture first, then use it for water.
   */
  render(
    view: View,
    time: number,
    pass: { target?: WebGLFramebuffer | null; w?: number; h?: number; mirror?: number } = {},
  ) {
    const gl = this.gl,
      f = this.frame,
      { target = null, w = this.width, h = this.height, mirror } = pass,
      flipped = mirror !== undefined,
      eye: V3 = flipped ? [view.eye[0], 2 * mirror - view.eye[1], view.eye[2]] : view.eye;
    this.aim(view, mirror);
    invert(this.inverse, this.vp);
    gl.frontFace(flipped ? gl.CW : gl.CCW);
    f.set(this.vp, F.vp);
    f.set([...eye, time], F.cam);
    if (this.light) {
      f.set([this.squeeze, this.light.numbers[N.fan], this.dawn, this.bright], F.stage);
      f.set(this.tint(this.light), F.tint);
    }
    f[F.fog + 3] = this.whiteout;
    f[F.style + 1] = target ? 0 : this.calm;
    f.set([...this.sea, this.overcast], F.cloud);
    this.lamps.forEach((l, i) => {
      const o = i ? F.lampB : F.lampA;
      f.set(l ? [...l.at, l.radius, ...l.color, 0] : [0, -9999, 0, 1, 0, 0, 0, 0], o);
    });
    f.set([w, h, this.deck, flipped ? mirror : -1e6], F.res);
    f.set(target ? [0, 0.6, 0, 0] : this.veil, F.veil);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.store);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    // Near things first: whatever they cover is never shaded.
    this.cast.draw(flipped);
    this.solids.forEach((draw) => draw(flipped));
    if (this.showLetters) this.letters.draw(this.rise);
    if (this.showLand) {
      // Water shivers: a reflection needs neither fine relief nor cast shadows.
      this.land.select(eye, this.vp, this.land.reach * (flipped ? 0.33 : this.land.detail));
      this.land.draw(eye, flipped);
      if (!flipped) this.cast.drawShadows(this.lamps[0] !== null);
    }
    const base = !this.showLand && !target && !flipped ? this.skyBase(eye, h) : 0;
    if (base) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, base, w, h - base);
    }
    this.sky.draw(this.inverse, time, f[F.down + 3], (this.grain * w) / this.width);
    if (base) gl.disable(gl.SCISSOR_TEST);
    for (const { bank, opacity, offset } of this.banks) this.clouds.draw(bank, eye, opacity, offset);
    this.blends.forEach((draw) => draw(flipped));
  }

  /** Ready for a picture from `eye`; null when the land stays out of sight. */
  ready(eye: V3 | null) {
    // All of them are asked, so that all of them start at once.
    return [!eye || this.land.ready(eye), this.cast.ready(!!eye), this.sky.ready(), this.letters.ready(), this.clouds.ready()].every(Boolean);
  }
}
