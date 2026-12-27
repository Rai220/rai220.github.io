import type { View } from "./engine";
import { FACE, place } from "./gallery";
import { abs, clamp, hypot, max, mix3, sign, sin, smooth, sub, type V3 } from "./math";
import { LINE } from "./places";
import { picture } from "./picture";
import type { Prints } from "./prints";
import { forward, heading, right } from "./rig";
import type { Robot } from "./robot";
import { Walker } from "./walker";

/** Where he walks: this far in front of the plinths. Where he stops: beside them, level with the work. */
const PATH = FACE + 0.5,
  STOP = FACE - 0.55;

/** The wanderer in the gallery. He goes from work to work with the reader, stops beside each and looks at it. */
export class Guide {
  private walker = new Walker();
  private there = false;
  private hello = 0;
  /** Seconds he has been standing at this work. */
  private stood = 0;
  private robot: Robot | null = null;
  /** Middle of his body, for the pointer. */
  middle: V3 = [0, -999, 0];
  /** His last steps, for the sand they stir up: where and when. */
  readonly steps: [x: number, z: number, time: number][] = [];
  private now = 0;
  constructor(prints: Prints) {
    this.walker.onland = (foot, x, z, yaw) => {
      if (foot > 1) return;
      prints.add(x, z, yaw);
      if (this.steps.push([x, z, this.now]) > 6) this.steps.shift();
    };
  }
  /** Somebody else looks after him now. When he is needed again he will be at his place. */
  dismiss() {
    this.there = false;
    if (this.robot) this.robot.distant = false;
    this.robot = null;
  }
  greet() {
    this.hello = 2.4;
  }

  /**
   * `along` is where he should stand, `work` what there is to see. `from` is where he comes from at first.
   */
  update(
    robot: Robot,
    { along, work, from, still, ground }: { along: number; work: V3; from: number; still: boolean; ground(x: number, z: number): number },
    view: View, ratio: number, time: number, dt: number,
  ) {
    this.robot = robot;
    this.now = time;
    const w = this.walker,
      sees = picture(view, ratio),
      seen = ([x, z]: [number, number]) => sees([x, ground(x, z) + 1, z], 1.1),
      goal = place(along, STOP),
      face = heading(work[0] - goal[0], work[2] - goal[1]);
    if (!this.there) {
      this.there = true;
      this.stood = 0;
      const [x, z] = place(from, from === along ? STOP : PATH);
      w.place(x, z, from === along ? face : heading(goal[0] - x, goal[1] - z));
    }
    const off = hypot(w.x - goal[0], w.z - goal[1]);
    if (off > 2.4 && (still || !seen([w.x, w.z]))) {
      // Out of sight he may take a short cut, but only as far as the edge of the picture. From there he walks.
      const side = sign(LINE[0] - w.x - along) || -1;
      for (let d = 0; d < off - 1; d += 0.4) {
        const p = place(along + side * d, d ? PATH : STOP);
        if (!still && seen(p)) continue;
        w.place(...p, d ? heading(goal[0] - p[0], goal[1] - p[1]) : face);
        break;
      }
    }
    // Along the path in front of the stones, and only from there in between them.
    const beside = LINE[0] - w.x,
      out = LINE[2] - w.z > PATH - 0.35,
      next = abs(beside - along) < 0.55 ? goal : out ? place(along, PATH) : place(beside, PATH + 0.1);
    w.go(...next, 0, 0, face, dt, 1.35);
    this.stood = off < 0.4 ? this.stood + dt : 0;
    this.hello = max(0, this.hello - dt);

    const y = ground(w.x, w.z),
      h = forward(w.yaw),
      q = right(w.yaw),
      at = (a: number, b: number, c: number): V3 => [w.x + h[0] * a + q[0] * b, y + c, w.z + h[2] * a + q[2] * b],
      [rise, sway, twist] = w.beat,
      wave = smooth(0, 0.3, this.hello) * smooth(2.4, 2.1, this.hello),
      here = smooth(1.6, 0.4, off),
      // On arrival he points at it, then he just looks, and now and then he turns to the reader.
      points = still ? 0 : here * smooth(0.5, 1, this.stood) * smooth(4.2, 3.4, this.stood),
      mood = sin(time * 0.29) + 0.6 * sin(time * 0.13 + 2),
      ahead = at(9, sin(time * 0.4) * 3, 1.3),
      wander: V3 = [work[0] + 0.4 * sin(time * 0.7), work[1] + 0.35 * sin(time * 0.43 + 1), work[2]],
      look = mix3(mix3(ahead, wander, here), view.eye, max(wave, smooth(0.8, 1.15, mood) * here * smooth(4, 5, this.stood)));
    robot.distant = hypot(...sub(at(0, 0, 1), view.eye)) > 30;
    robot.solve(
      {
        root: [w.x, 0, w.z], yaw: w.yaw, feet: [w.step(0, ground), w.step(1, ground)],
        // Walking he bends his knees, standing he straightens up.
        hips: 0.966 - 0.026 * smooth(0, 0.25, w.speed) + rise - 0.035 * smooth(0.7, 1.2, w.speed), lean: 0.015 + 0.075 * clamp(w.speed), sway: sway + 0.008 * sin(time * 0.5) * here,
        swing: twist * 0.55, look, arm: points ? 1.25 * points : undefined,
        hands: [null, at(0.25, 0.31, 1.08 + rise)], staff: w.step(2, ground).at, wave,
      },
      [0.28 + 0.42 * sin(time * 0.7), -0.3 + 0.3 * sin(time * 0.9 + 1), -2.1 + 0.6 * sin(time * 0.53)],
      time, dt,
    );
    this.middle = at(0, 0, 1.1);
  }
}
