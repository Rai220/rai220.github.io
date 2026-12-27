import type { Cast, Model } from "../cast";
import { damp, mat4, norm, pose, rgb, sin, smooth, type V3 } from "../math";
import { Ribbon } from "../ribbon";
import { INK } from "../robot";
import { Shape } from "../shape";

const HEIGHT = 7.6,
  BURIED = 1.2,
  ROWS = 7,
  BONES = 1 + ROWS;

function model(color: V3) {
  const s = new Shape(1);
  s.on(0).use({ color: INK.dark, gloss: 0.35 }).tube([[0, -BURIED, 0], [0, HEIGHT * 0.5, 0], [0, HEIGHT, 0]], (t) => 0.13 - 0.05 * t, 8);
  s.use({ color: INK.brass, gloss: 0.8 }).ball(0.15, { at: [0, HEIGHT + 0.1, 0] }, 4).drum(0.14, 0.12, 0.02, { at: [0, HEIGHT - 1.55, 0] }, 6);
  s.use({ color, gloss: 0.05 });
  Ribbon.build(s, 1, ROWS, (t) => 1.35 * (1 - t) + 0.12);
  return s;
}

export interface Pole {
  x: number;
  z: number;
  size: number;
  /** How far it is out of the ground, 0 to 1. */
  out: number;
  /** What is left of the last knock by a ball. */
  shake: number;
}

/**
 * Pennants that tell the pits apart: orange for the truth, black for errors. A pole that is
 * not needed is driven into the salt until nothing of it shows.
 */
export class Flags {
  readonly poles: Pole[];
  private models: Model[];
  private cloth: Ribbon[];
  private bones: number;
  private m = mat4();

  /** The first pole belongs to the truth. */
  constructor(
    private cast: Cast,
    places: { x: number; z: number; size: number }[],
  ) {
    this.poles = places.map((p) => ({ ...p, out: 0, shake: 0 }));
    this.bones = cast.reserve(places.length * BONES);
    this.models = [cast.add(model(rgb("#ff6426")), 1), cast.add(model(INK.dark), places.length - 1)];
    this.cloth = places.map((p, i) => new Ribbon(cast, this.bones + i * BONES + 1, ROWS, 0.66 * p.size, i * 1.7, p.size));
    this.hide();
  }
  hide() {
    for (const m of this.models) m.live = 0;
  }

  /** `open` 0..1 drives all of them into the ground together. `sudden` puts each where it belongs without the way there. */
  update(ground: (x: number, z: number) => number, wanted: (k: number) => boolean, open: number, wind: V3, time: number, dt: number, sudden: boolean) {
    this.hide();
    this.poles.forEach((p, k) => {
      const { x, z, size } = p,
        bone = this.bones + k * BONES,
        up = wanted(k);
      p.out = sudden ? +up : damp(p.out, up ? 1 : 0, up ? 3 : 4.5, dt);
      p.shake *= Math.exp(-2.2 * dt);
      const out = p.out * open;
      if (out < 0.004) return;
      const model = this.models[k ? 1 : 0],
        reach = HEIGHT - 0.84,
        y = ground(x, z) - (1 - out) * (HEIGHT * size + 5),
        sway = 0.012 * sin(time * 1.9 + k) + 0.06 * p.shake * sin(time * 17);
      pose(this.m, x, y, z, k * 1.1, 0, sway, size);
      this.cast.set(bone, this.m);
      const cloth = this.cloth[k],
        [ux, uy, uz] = [this.m[4], this.m[5], this.m[6]];
      cloth.step([x + ux * reach, y + uy * reach, z + uz * reach], wind, time + k * 0.37, dt);
      // The hoist is tied to the pole: its edge stays upright however low the cloth hangs.
      const [a, b] = cloth.p,
        [tx, , tz] = norm([b[0] - a[0], 0, b[2] - a[2]]);
      this.m.set([tz * size, 0, -tx * size, 0, ux, uy, uz, 0, tx, 0, tz, 0, ...a, 1]);
      this.cast.set(bone + 1, this.m);
      // The shadow goes first: what is under the ground throws none.
      model.actors.set([bone, 0, smooth(0.8, 0.98, out), 0], model.live++ * 4);
    });
  }
}
