import { LABELS, type Cast, type Model } from "./cast";
import { cos, damp, mat4, max, PI, pose, rgb, sin, smooth, TAU, type V3 } from "./math";
import { Shape } from "./shape";

/** Edge of the cube in metres. The first one measured fifteen centimetres. */
const EDGE = 0.19,
  /** Strokes of light in the ring, and the groups they are switched in. */
  STROKES = 54,
  GROUPS = 3;

/** Cubic, the talking speaker of 2013: white shell, black glass, a ring of light that moves while it speaks. */
export class Cubic {
  private base: number;
  private shell: Model;
  private rings: Model[];
  private level = new Float32Array(GROUPS);
  private m = mat4();
  /** Seconds of talk left that somebody has asked for. */
  private asked = 0;
  /** Middle of its face, for the pointer and for the eyes of the wanderer. */
  at: V3 = [0, -999, 0];
  constructor(private cast: Cast) {
    const e = EDGE,
      s = new Shape(1),
      face = e / 2;
    s.use({ color: rgb("#f4f1ea"), gloss: 0.62 }).box(e, e, e, 0.02, { at: [0, e / 2, 0] }, { n: 4 });
    // The glass sits in the shell, a hair deeper than its rim.
    s.use({ color: rgb("#0b0b10"), gloss: 1 }).box(e - 0.016, e - 0.016, 0.02, 0.012, { at: [0, e / 2, face - 0.0065] }, { n: 3 });
    const [w, h, z] = [0.038, 0.0095, face + 0.0052];
    s.use({ color: rgb("#e9e6ff"), gloss: 0.3 }).label([[-w, e / 2 + h, z], [w, e / 2 + h, z], [-w, e / 2 - h, z], [w, e / 2 - h, z]]);
    this.base = cast.reserve(1);
    this.shell = cast.add(s, 1);
    this.shell.actors.set([this.base, 0, 1, LABELS - 1]);
    this.rings = Array.from({ length: GROUPS }, (_, g) => {
      const r = new Shape(1);
      r.use({ color: rgb("#8a74ff"), gloss: 0.3 });
      for (let k = g; k < STROKES; k += GROUPS) {
        const a = (k / STROKES) * TAU;
        r.beam(0.0046, 0.0015, 0.0195, 0, { at: [cos(a) * 0.063, e / 2 + sin(a) * 0.063, z], turn: [PI / 2, 0, a + PI / 2] });
      }
      const model = cast.add(r, 1);
      model.airy = true;
      model.actors.set([this.base, 0, 1, 0]);
      return model;
    });
    this.show(false);
  }
  /** Sets it down. `yaw` 0 turns its face to +z. */
  place([x, y, z]: V3, yaw: number) {
    this.cast.set(this.base, pose(this.m, x, y, z, yaw));
    this.at = [x, y + EDGE / 2, z];
  }
  show(on: boolean) {
    for (const m of [this.shell, ...this.rings]) m.live = on ? 1 : 0;
  }
  talk(seconds = 3.4) {
    this.asked = seconds;
  }
  update(time: number, dt: number, still: boolean) {
    this.asked = max(0, this.asked - dt);
    // It speaks in sentences, with pauses in which light runs round the ring: it is listening.
    const says = this.asked > 0 || smooth(-0.1, 0.15, sin(time * 0.62) + 0.4 * sin(time * 0.23 + 1)) > 0.5,
      voice = says ? 0.35 + 0.65 * Math.abs(sin(time * 7.3) * sin(time * 3.1 + 1)) : 0;
    for (let g = 0; g < GROUPS; g++) {
      const run = 0.55 + 0.45 * sin(time * 3.2 - (g / GROUPS) * TAU),
        want = still ? 3 : says ? 1.4 + 5.2 * voice : 0.8 + 2.2 * run;
      this.level[g] = damp(this.level[g], want, says ? 18 : 7, dt || 1);
      this.rings[g].actors[1] = this.level[g];
    }
  }
}
