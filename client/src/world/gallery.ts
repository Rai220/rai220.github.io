import type { Cast, Model } from "./cast";
import { mat4, max, min, mul, pose, rgb, type M4, type V3 } from "./math";
import { LINE } from "./places";
import { INK } from "./robot";
import { Shape } from "./shape";
import { Part, PARTS, work } from "./works";

/** Height of the stone a work stands on, its depth, and its width as the reader sees it. */
const TOP = 0.4,
  DEPTH = 1.6,
  WIDTH = 2.6;
/** Works stand this far in front of the masts, so nothing hangs over them. */
const FRONT = 0.7;
/** Distance from the line to the face of the plinths, towards the reader. */
export const FACE = FRONT + DEPTH / 2;

/** Everything here is turned the same way: -z of a model points to the reader's right, +x at the reader. */
const YAW = Math.PI / 2;
/** A place by its distance to the reader's right from the middle of the line, and towards him. */
export const place = (along: number, near = 0): [x: number, z: number] => [LINE[0] - along, LINE[2] - near];

const stone = { color: rgb("#d8c7ae"), gloss: 0.12 },
  base = { color: rgb("#8d7662"), gloss: 0.12 },
  brass = { color: INK.brass, gloss: 0.8 },
  enamel = { color: INK.shell, gloss: 0.6 };

/** A slab of pale stone on a darker, narrower foot that reaches into the sand. */
function plinth(depth: number, width: number, top: number, thick: number) {
  return new Shape()
    .use(base).beam(depth - 0.24, 0.5, width - 0.24, 0, { at: [0, top - thick - 0.25, 0] })
    .use(stone).beam(depth, thick, width, 0.022, { at: [0, top - thick / 2, 0] });
}
/** The plate with the name stands two centimetres off the stone, or the two would flicker from afar. */
function plate() {
  const s = new Shape(),
    [x, y, w, h] = [DEPTH / 2 + 0.02, TOP - 0.13, 0.99, 0.092];
  s.use(enamel).label([[x, y + h, w], [x, y + h, -w], [x, y - h, w], [x, y - h, -w]]);
  s.use(brass);
  for (const k of [-1, 1]) {
    s.beam(0.026, 0.012, w * 2 + 0.024, 0, { at: [x - 0.009, y + k * (h + 0.006), 0] });
    s.beam(0.026, h * 2, 0.012, 0, { at: [x - 0.009, y, k * (w + 0.006)] });
  }
  return s;
}

/** The open-air gallery: a plinth for every work, a heavy foot for every bundle of masts. */
export class Gallery {
  /** First of the bones the feet of the masts stand on, one per letter. */
  readonly masts: number;
  private stones: number;
  private parts: number;
  private at: V3[];
  private frames: M4[];
  /** How lively a work is, 0..1: it calms down after everyone who points at it. */
  private lively: Float32Array;
  private pedestals: Model | null = null;
  private feet: Model | null = null;
  private plates: Model | null = null;
  private near: Model[] = [];
  /** Coarse works are seen from afar and throw the shadows for all. */
  private far: Model[] = [];

  constructor(
    private cast: Cast,
    private names: string[],
    private letters: number,
  ) {
    const n = names.length;
    this.masts = cast.reserve(letters);
    this.stones = cast.reserve(n);
    this.parts = cast.reserve(n * PARTS);
    this.at = names.map(() => [0, 0, 0]);
    this.frames = names.map(mat4);
    this.lively = new Float32Array(n);
  }
  /** Makes the models, one bite at a time. */
  *build() {
    const { cast, names } = this;
    this.pedestals = cast.add(plinth(DEPTH, WIDTH, TOP, 0.26), names.length);
    this.feet = cast.add(plinth(0.62, 3.9, 0.36, 0.2), this.letters);
    this.plates = cast.add(plate(), names.length);
    this.plates.airy = true;
    this.hide();
    yield;
    for (const [list, fine] of [[this.near, true], [this.far, false]] as const)
      for (const [i, name] of names.entries()) {
        const s = new Shape(fine ? 1 : 0.5);
        work(name).build(s, fine);
        const model = cast.add(s, 1);
        model.airy = fine;
        model.actors.set([this.parts + i * PARTS, 0, 1, 0]);
        model.live = 0;
        list.push(model);
        yield;
      }
  }
  /** Puts everything on the ground: works and masts by their distance along the line. */
  arrange(works: number[], masts: number[], ground: (x: number, z: number) => number) {
    // Nothing hangs in the air: the lowest corner decides.
    const stand = (along: number, near: number, half: number) =>
      min(...[-1, 1].flatMap((a) => [-0.6, 0.6].map((b) => ground(...place(along + a * half, near + b)))));
    works.forEach((along, i) => {
      const [x, z] = place(along, FRONT),
        y = stand(along, FRONT, WIDTH / 2);
      this.at[i] = [x, y + TOP, z];
      this.cast.set(this.stones + i, pose(this.frames[i], x, y, z, YAW));
      pose(this.frames[i], x, y + TOP, z, YAW);
    });
    masts.forEach((along, i) => {
      const [x, z] = place(along);
      this.cast.set(this.masts + i, pose(mat4(), x, stand(along, 0, 1.9), z, YAW));
    });
  }
  hide() {
    for (const m of [this.pedestals, this.feet, this.plates, ...this.near, ...this.far]) if (m) m.live = 0;
  }
  /** `level` per work: 2 fine, 1 coarse, 0 only a shadow, -1 nothing at all. `glow` lights up the one pointed at. */
  show(level: ArrayLike<number>, glow: ArrayLike<number>) {
    const { pedestals, feet, plates } = this;
    if (!pedestals || !feet || !plates || !this.far.length) return;
    this.hide();
    const put = (m: Model, bone: number, light = 0, row = 0) => m.actors.set([bone, light, 1, row], m.live++ * 4);
    for (let i = 0; i < this.letters; i++) put(feet, this.masts + i);
    this.names.forEach((_, i) => {
      const on = level[i];
      if (on < 0) return;
      put(pedestals, this.stones + i);
      if (on > 1) put(plates, this.stones + i, 0, i);
      const [near, far] = [this.near[i], this.far[i]];
      if (near) near.live = on > 1 ? 1 : 0;
      if (near) near.actors[1] = glow[i];
      if (!far) return;
      far.live = 1;
      far.unseen = on !== 1 && !!near;
    });
  }
  /** Somebody points at a work. */
  stir(i: number) {
    this.lively[i] = 1;
  }
  move(time: number, dt: number) {
    const l = mat4(),
      m = mat4();
    this.names.forEach((name, i) => {
      const first = this.parts + i * PARTS;
      this.lively[i] = max(0, this.lively[i] - dt * 0.55);
      this.cast.set(first + Part.Base, this.frames[i]);
      work(name).move?.(
        (part, x, y, z, yaw = 0, pitch = 0, roll = 0) => this.cast.set(first + part, mul(m, this.frames[i], pose(l, x, y, z, yaw, pitch, roll))),
        time, this.lively[i],
      );
    });
  }
  /** Middle of a work and how far it reaches, for the pointer and for the eyes of the wanderer. */
  middle = (i: number): V3 => [this.at[i][0], this.at[i][1] + work(this.names[i]).middle, this.at[i][2]];
  radius = (i: number) => work(this.names[i]).radius;
}
