import { F } from "../glsl";
import { add, clamp, damp, hypot, max, min, mix, norm, PI, sin, smooth, sub, type V3 } from "../math";
import { FLAT } from "../places";
import type { Anchor, Knot } from "../rail";
import { forward, heading, right } from "../rig";
import { Balls } from "../salt/balls";
import { Crust } from "../salt/crust";
import { counts, Experiment, LIE, PLACES, TRUTH } from "../salt/experiment";
import { Flags } from "../salt/flags";
import { COUNT, STEP } from "../salt/marbles";
import { fold, isTall, LEAVES, lens, look, stage, type Kit, type Scene } from "../scene";

const { atan, tan } = Math;

/** The paper as a landscape: the deeper a pit, the more probability the model puts there. */
export function flat({ engine }: Kit): Scene {
  const { land, gl, cast } = engine,
    [X, Y, Z] = FLAT,
    ground = (x: number, z: number) => land.height(x, z),
    crust = new Crust(gl),
    game = new Experiment(X, Y, Z, land.pits),
    balls = new Balls(gl, game, X + 5, Z, Y),
    // Every pit has its pole behind the far edge, clear of the widest it can get.
    flags = new Flags(
      cast,
      PLACES.map(([u, w], k) => (k === TRUTH || k === LIE ? { x: X + u + 5, z: Z + w - 16.2, size: 1.35 } : { x: X + u + 2.6, z: Z + w - 8.2, size: 0.78 })),
    );
  // The wanderer watches from the near edge of the truth.
  const [TX, TZ] = [X + PLACES[TRUTH][0], Z + PLACES[TRUTH][1]],
    me: V3 = [TX - 8.6, 0, TZ + 16.9],
    yaw = heading(TX - me[0], TZ - me[2]) + 0.1,
    f = forward(yaw),
    r = right(yaw),
    at = (side: number, ahead: number, up = 0): V3 => {
      const x = me[0] + r[0] * side + f[0] * ahead,
        z = me[2] + r[2] * side + f[2] * ahead;
      return [x, ground(x, z) + up, z];
    };
  const self = { x: me[0], z: me[2], r: 1, hit: 0 },
    posts = flags.poles.map((p) => ({ x: p.x, z: p.z, r: 0.12 * p.size, hit: 0 }));
  let clock = 0,
    calm = false,
    /** The reader has just come: whatever takes its time to rise has long been there. */
    fresh = true,
    visor = 0,
    give = 0,
    stood = Y,
    gaze: V3 = [TX, Y - 4, TZ];
  const spot = (i: number) => Array.from(game.balls.p.subarray(i * 3, i * 3 + 3)) as V3;
  land.map = balls.map;
  // The balls find their places before anybody sees them, a few steps each time somebody asks.
  let settled = false;
  const settle = () => {
    for (let i = 0; !settled && i < 40; i++) {
      game.step();
      settled = game.asleep;
    }
    return settled;
  };

  return {
    from: ["#projects", 0.96],
    // Until the salt has left the lower edge of the picture.
    to: ["#edge", 0.25],
    knots(ratio) {
      const tall = isTall(ratio),
        beside = look([me[0] + 2.4, Y + 5.8, me[2] + 23], [TX, Y + 2, TZ]),
        above = look([X + 3.5, Y + 92, Z + 124], [X + 3.5, Y - 2, Z - 1]),
        arrive: Knot = { at: ["#research", 0.012], ...look([X + 29, 88, Z - 54], [TX, Y, TZ], 180), fov: lens(48, ratio), mood: 2.26 },
        around: Knot = { at: ["#research", 0.04], ...look([TX + 37, 73, TZ + 13], [TX, Y, TZ], 180), fov: lens(48, ratio), mood: 2.08 };
      if (tall) {
        // Upright windows: the picture travels with the text, always in the gap between two paragraphs.
        const close = look([me[0] - 3, Y + 4.6, me[2] + 16], [me[0] + 4, Y + 1.4, me[2] - 10]),
          near = (at: Anchor, y: number): Knot => ({ at, ...close, fov: 50, shift: [0, y], mood: 2, veil: 0.12 }),
          far = (at: Anchor, y: number, rest = false): Knot => ({ at, ...above, fov: 54, shift: [0, y], mood: 2, veil: 0.05, rest }),
          copy = document.querySelector("#research .copy")!.clientHeight,
          /** The moment the last of the words is this far down the window: 0 top, 1 bottom. */
          words = (down: number): Anchor => ["#research .copy", 1 + ((0.5 - down) * stage()) / copy],
          // Clear of the controls, which keep to the part of the window that is always seen.
          held = 1.6 - 1.1 * fold();
        return [
          arrive, around,
          near(["#research .copy", -0.28], -0.35), near(["#research .copy", 0.02], 0.45), near(["#research .copy", 0.95], 1.9),
          // The lens rises over empty salt; the pits come down from the upper edge once the words have left it.
          far(words(0.2), 1.7), far(words(-0.02), 0.35), far([".play", 0.03], held, true), far([".play", 0.5], held, true), far([".play", 0.95], 1.6),
        ];
      }
      // The words take a part of the width on the left; the picture gets the middle of the rest.
      const edge = document.querySelector("#research .copy")!.getBoundingClientRect().left / innerWidth,
        words = (px: number, most: number) => min(px, innerWidth * most) / innerWidth + edge,
        reading = words(595, 0.44),
        playing = words(459, 0.4),
        // The whole field is 0.6 of the picture wide at ratio 1.6. Step back where that is too much.
        room = min(1, ((0.98 - playing) / 0.6) * (max(1.5, ratio) / 1.6)),
        fov = (2 * atan(tan((lens(28, ratio) * PI) / 360) / room) * 180) / PI;
      return [
        arrive, around,
        // Beside him, close to the ground: the lake, the mountains, the sky.
        { at: ["#research .copy", 0.35], ...beside, fov: lens(40, ratio), shift: [max(0.54, reading * 2.6 - 0.6), 0], mood: 2, rest: true },
        // From above, like a map: every ball can be counted. The view waits as long as the controls do.
        { at: [".play", 0.3], ...above, fov, shift: [playing, 0.04], mood: 2, rest: true },
        { at: [".play", 0.72], ...above, fov, shift: [playing, 0.04], mood: 2, rest: true },
      ];
    },
    enter() {
      fresh = true;
      land.pits.field.set([X + 3, Z, 58, 0.001]);
      engine.before.push(balls.shade);
      engine.solids.push(balls.draw);
    },
    leave() {
      land.pits.field[3] = 0;
      land.press();
      engine.before = engine.before.filter((d) => d !== balls.shade);
      engine.solids = engine.solids.filter((d) => d !== balls.draw);
      flags.hide();
    },
    ready: () => [crust.ready(), balls.ready(), settle()].every(Boolean),
    // The lens leans a little towards the pointer, around what it looks at.
    camera({ view, pointer: [px, py], through }) {
      const high = smooth(0, 1, through(["#research .copy", 0.6], [".play", 0.25])),
        reach = mix(1.1, 9, high) * through(["#research", 0], ["#research .copy", 0.2]) * (1 - through([".play", 0.8], ["#research", 0.9])),
        d = norm(sub(view.at, view.eye)),
        eye = add(add(view.eye, norm([-d[2], 0, d[0]]), px * reach), [0, 1, 0], py * reach * 0.5);
      return { ...view, eye, at: add(eye, norm(sub(add(view.eye, d, mix(30, 155, high)), eye)), 50) };
    },
    update(now) {
      const { dt, time, robot, through, still, sound } = now;
      if (still && !calm) game.rest(Y);
      calm = still;
      const moved = !game.asleep;
      clock += dt;
      game.balls.posts = [self, ...posts.filter((_, k) => flags.poles[k].out > 0.6)];
      for (; clock >= STEP; clock -= STEP) game.step();
      // A world at rest may show a single picture, so they have come to rest before it.
      for (let i = 0; still && !game.asleep && i < 4000; i++) game.step();
      posts.forEach((p, k) => {
        if (p.hit > 1.5) flags.poles[k].shake = 1;
        p.hit = 0;
      });
      if (game.balls.loud > 1.4) sound?.knock(min(1, game.balls.loud / 11), engine.project(spot(game.balls.who))[0]);
      game.balls.loud = 0;
      // The pits open as the camera passes over the last dune.
      const open = smooth(0, 1, through(["#projects", 0.975], ["#research", 0.005]));
      land.pits.field[3] = max(0.001, open);
      land.press();
      balls.update(Array.from(engine.frame.subarray(F.sun, F.sun + 3)) as V3, moved);
      balls.blow(dt);

      const wind: V3 = [-3.2 + 0.7 * sin(time * 0.5), 0.8 + 0.3 * sin(time * 0.9 + 1), 2.1 + 0.6 * sin(time * 0.31)];
      flags.update(ground, (k) => game.goal[k] > 0, open, [wind[0] * 1.9, wind[1], wind[2] * 1.9], time, dt, fresh || still);
      fresh = false;

      // Take over from the gallery guide, then hand him to the uphill trail.
      if (through(...LEAVES) || !through(["#projects", 0.975], ["#projects", 0.98])) return;
      // His eyes follow whatever rolls fastest, near things first.
      let goal: V3 = [TX + 6 * sin(time * 0.17), Y - 3, TZ + 4 * sin(time * 0.23 + 1)],
        most = 2.2;
      const { p, v } = game.balls;
      for (let i = 0; i < COUNT; i++) {
        const o = i * 3,
          s = hypot(v[o], v[o + 2]) - 0.03 * hypot(p[o] - me[0], p[o + 2] - me[2]);
        if (s > most) {
          most = s;
          goal = [p[o], p[o + 1], p[o + 2]];
        }
      }
      gaze = gaze.map((q, i) => damp(q, goal[i], 2.4, dt)) as V3;
      visor = damp(visor, most > 2.2 ? 1 : 0, 2.2, dt);
      const lift = smooth(0.05, 0.95, visor),
        top = at(0.13, 0.42, 1.2),
        brow = add(add(add(robot.head, f, 0.2), r, -0.17), [0, 0.1, 0]),
        rest = add(add(top, f, -0.05), [0, -0.12, 0]),
        left = rest.map((q, i) => mix(q, brow[i], lift)) as V3;
      // His knees take up what the ground does under him.
      const under = ground(me[0], me[2]);
      give = damp(give, clamp((under - stood) / max(dt, 0.004), -1.5, 1.5), 6, dt);
      stood = under;
      robot.solve(
        {
          root: at(0.02, 0.02), yaw,
          feet: [
            { at: at(-0.17, 0.06, 0.085), yaw: yaw + 0.22, pitch: 0, down: 1 },
            { at: at(0.15, -0.1, 0.085), yaw: yaw - 0.28, pitch: 0, down: 1 },
          ],
          hips: 0.955 - 0.05 * give, lean: 0.13 - 0.05 * lift + 0.05 * give, sway: 0.03, look: gaze,
          hands: [left, top], staff: at(0.16, 0.52),
        },
        wind, time, dt,
      );
    },
    api: {
      experiment(errors, _size, share) {
        game.set(counts(errors, share));
        // Less motion: no journey.
        if (calm) game.rest(Y);
      },
      poke(x, y) {
        if (!land.pits.field[3]) return;
        game.push(Array.from(engine.frame.subarray(F.cam, F.cam + 3)) as V3, engine.ray(x, y));
      },
    },
  };
}
