import { colleague } from "../body";
import { CRATE, CRATES, FIRE, furnish, LOG, LOG_RADIUS, type Seat } from "../campsite";
import { Fire } from "../fire";
import { spare, type Job } from "../idle";
import { add, clamp, damp, hypot, mat4, max, min, mix, mix3, mod, PI, pose, sin, smooth, type V3 } from "../math";
import { CAMP } from "../places";
import { forward, right } from "../rig";
import { BUILD, Robot, type Stance } from "../robot";
import { crossing, host, isTall, lens, TO_FILM, type Kit, type Now, type Scene } from "../scene";
import { Shape } from "../shape";
import type { Sound } from "../sound";
import { Strands } from "../strands";
import { COOL, LAPTOP, PLANS, Tents } from "../tents";
import { Trail } from "../trail";

/** Who is at home in each tent: height, distance from the lamp, direction as seen from it. */
const PEOPLE = [[0.46, 0.2, 0.9], [0.9, 0.34, 1.2], [1.2, 0.98, -0.34], [1.62, 1.5, -0.7]];
/**
 * A conversation comes round every TURN seconds: one explains, both look into the fire and think about it,
 * the other one answers, and they think again. SAYS is how long each of them speaks.
 */
const TURN = 26,
  SAYS = 9.5;
/** How much each of the two is speaking at this moment. The second answers half a turn later. */
const speaks = (time: number) =>
  [0, 1].map((i) => {
    const t = mod(time + (i * TURN) / 2, TURN);
    return smooth(0, 1.4, t) * smooth(SAYS, SAYS - 1.4, t);
  });
/** The moment that is held for whoever wants no motion: the colleague explains, the wanderer listens. */
const HELD = TURN / 2 + 4;

/** Night. Four tents, one for each way of working together, and two who talk it over by the fire. */
export function camp(kit: Kit): Scene {
  let site: ReturnType<typeof visit> | null = null;
  const finish = spare(
      (function* (): Job {
        site = visit(kit, yield* pitch(kit));
      })(),
    ),
    here = () => {
      if (!site) finish();
      return site!;
    };
  return {
    from: ["body", -1],
    to: TO_FILM[1],
    knots(ratio) {
      const climb = crossing(TO_FILM);
      // Upright windows look down from a dune: depth becomes height, and the whole camp fits.
      if (isTall(ratio))
        return [
          { at: ["#about", 0.1], eye: [39.8, 7, -1581.5], yaw: 183.2, pitch: -9, fov: 56, shift: [0, 0.3], mood: 5, veil: -0.6, rest: true },
          { at: ["#services", 0.16], eye: [39.4, 9, -1579.5], yaw: 183.2, pitch: -13, fov: 56, shift: [0, 0.34], mood: 5, veil: -0.6 },
          { at: TO_FILM[0], eye: [39.1, 9.5, -1578.5], yaw: 183, pitch: -14, fov: 56, shift: [0, 0.34], mood: 5, veil: -0.6, rest: true },
          { at: climb(0.29), eye: [39, 13, -1571], yaw: 183, pitch: -17, fov: 54, shift: [0, 0.36], mood: 4.75, veil: -0.5 },
        ];
      // The camp fills whatever room the words leave, be it half of a wide screen or a third of a small one.
      const words = document.querySelector("#services .copy")!.getBoundingClientRect().right + 34,
        free = clamp(1 - words / innerWidth, 0.3, 0.6),
        shift: [number, number] = [1 - free, 0.02],
        fov = clamp((Math.atan(0.243 / (ratio * free)) * 360) / PI, 29, 66);
      return [
        { at: ["#about", 0.1], eye: [41.8, 2, -1579.5], yaw: 187.7, pitch: 0, fov, shift, mood: 5, veil: -0.55, rest: true },
        { at: ["#services", 0.22], eye: [41.4, 2, -1578.5], yaw: 187.7, pitch: 0, fov, shift, mood: 5, veil: -0.55 },
        { at: TO_FILM[0], eye: [41, 2.3, -1577.2], yaw: 187, pitch: -0.7, fov, shift, mood: 5, veil: -0.55, rest: true },
        { at: climb(0.29), eye: [40, 9, -1566], yaw: 186, pitch: -9, fov: max(fov, lens(42, ratio)), shift, mood: 4.75, veil: -0.5 },
      ];
    },
    enter: () => here().enter(),
    leave: () => here().leave(),
    ready: () => here().ready(),
    update: (now) => here().update(now),
    api: {
      tent: (i) => site?.api.tent(i),
      poke: (x, y) => site?.api.poke(x, y),
    },
  };
}

/** Puts up everything that stands still, one thing at a time. */
function* pitch({ engine }: Kit) {
  const { cast, land } = engine,
    ground = (x: number, z: number) => land.height(x, z),
    origin: V3 = [CAMP[0], 0, CAMP[2]],
    /** Everything that stands still: once for the eye, once with fewer faces for shadows and the mirror. */
    shapes = [new Shape(0.7), new Shape(0.3)],
    strands = new Strands(engine),
    tents = new Tents(engine, shapes, origin, strands);
  yield;
  const fire = new Fire(engine, FIRE, shapes, origin, tents.pipe),
    trail = new Trail(engine, shapes, origin);
  yield;
  furnish(shapes, strands, ground, origin);
  strands.build();
  yield;
  const bone = cast.reserve(1),
    model = cast.add(shapes[0], 1, shapes[1]),
    shell = new Shape(1),
    cover = (tents.hull(shell, origin), cast.add(shell, 1));
  model.live = cover.live = 0;
  yield;
  const close = colleague(true);
  yield;
  const friend = new Robot(cast, close, colleague(false), false);
  model.actors.set([bone, 0, 1, 0]);
  cover.actors.set([bone, 0, 0.75, 0]);
  cover.unseen = true;
  friend.model.live = 0;
  cast.set(bone, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...origin, 1]));
  return { strands, tents, fire, trail, friend, models: [model, cover] };
}

type Built = ReturnType<typeof pitch> extends Generator<unknown, infer T> ? T : never;
/** The evening itself. */
function visit({ engine }: Kit, { strands, tents, fire, trail, friend, models }: Built) {
  const { cast, land } = engine,
    ground = (x: number, z: number) => land.height(x, z);

  /** A point beside somebody who sits: metres ahead of him, to his right, and above the ground there. */
  const by = ({ at: [x, , z], yaw }: Seat, ahead: number, across: number, up: number): V3 => {
      const f = forward(yaw), r = right(yaw), a = x + f[0] * ahead + r[0] * across, b = z + f[2] * ahead + r[2] * across;
      return [a, ground(a, b) + up, b];
    },
    top = ground(LOG.at[0], LOG.at[2]) + LOG.at[1],
    // The backpack leans on the log, straps to the wood.
    [px, py, pz] = by(LOG, -0.25, -0.6, -0.07),
    pack = pose(mat4(), px, py, pz, LOG.yaw, -0.3);

  // His scarf hangs down his back, over the log and onto the sand.
  const axis = top - LOG_RADIUS,
    ahead = forward(LOG.yaw),
    across = right(LOG.yaw),
    round = LOG_RADIUS + 0.025;
  /** The wanderer, while he is ours. He leaves as he came. */
  let guest: Robot | null = null;
  const drape = (p: V3) => {
    const k = (p[0] - LOG.at[0]) * ahead[0] + (p[2] - LOG.at[2]) * ahead[2],
      s = (p[0] - LOG.at[0]) * across[0] + (p[2] - LOG.at[2]) * across[2],
      y = p[1] - axis,
      d = hypot(k, y);
    if (d < round && s > -1 && s < 0.9) {
      // Off the round of the log, always on the far side of him.
      const back = k > 0 ? -k : (k * round) / max(d, 1e-3);
      p[0] += ahead[0] * (back - k);
      p[2] += ahead[2] * (back - k);
      p[1] = max(p[1], axis + Math.sqrt(max(0, round * round - back * back)));
    }
    // Between the log and his neck it stays behind his back.
    const [hx, hy, hz] = guest!.head, t = (p[1] - top) / (hy - 0.2 - top);
    if (t > 0 && t < 1.1) {
      const x = p[0] - mix(LOG.at[0], hx, t), z = p[2] - mix(LOG.at[2], hz, t), a = x * ahead[0] + z * ahead[2];
      if (Math.abs(x * across[0] + z * across[2]) < 0.19 && a > -0.14) {
        p[0] -= ahead[0] * (a + 0.14);
        p[2] -= ahead[2] * (a + 0.14);
      }
    }
    p[1] = max(p[1], ground(p[0], p[2]) + 0.02);
  };

  const hot = new Float32Array(4),
    lamp = new Float32Array(4);
  /** What answers the last click, once there is somebody to hear it. */
  let voice: ((s: Sound) => void) | null = null;
  let chosen = -1,
    until = -99,
    now = 0,
    here = false,
    /** Nothing has been drawn since the reader came: whatever moves is already where it belongs. */
    fresh = true;
  // When someone asks a question, the storyteller turns to them for his reply.
  let asked = -99, reply = 0;
  document.querySelectorAll<HTMLDetailsElement>("#about details").forEach((item) => {
    item.ontoggle = () => {
      if (item.open && here) asked = now;
    };
  });
  /** When each of the two was last called by a click. */
  const greeted = [-99, -99],
    seats = [LOG, CRATE],
    /** Where each of them has his face: the other one looks there. */
    faces = seats.map((seat) => by(seat, 0.25, 0, 1.06)),
    embers: V3 = [FIRE[0], ground(...FIRE) + 0.45, FIRE[1]];
  /** One of the two on his seat. `hand` is the one we see best: with that one he explains, 0 left, 1 right. */
  const sit = (i: 0 | 1, hand: 0 | 1, feet: [V3, V3], time: number, wave: number, eye: V3): Stance => {
    const seat = seats[i], { yaw } = seat, says = speaks(time),
      s = mix(says[i], 1 - i, reply) * (1 - wave), hears = mix(says[1 - i], i, reply), side = hand ? 1 : -1,
      seen = ground(seat.at[0], seat.at[2]) + seat.at[1],
      // He nods now and then while he listens, and looks away for a thought while he speaks.
      nod = 0.16 * hears * max(0, sin(time * 5.2 + i)) * smooth(0.5, 0.8, sin(time * 0.83 + i * 2)),
      away = s * 0.55 * smooth(0.55, 0.9, sin(time * 0.71 + i * 1.3)),
      told = by(seat, 0.6 + 0.05 * sin(time * 1.7), side * (0.24 + 0.07 * sin(time * 1.13 + 1)), 0.8 + 0.05 * sin(time * 3.1) + 0.05 * sin(time * 1.9)),
      rests = by(seat, 0.47, side * 0.13, 0.55 + 0.015 * sin(time * 0.7 + i)),
      tell: [number, number] = [0, 0],
      hands: [V3, V3] = [by(seat, 0.46, -0.13, 0.55), by(seat, 0.46, 0.13, 0.55)];
    hands[hand] = mix3(rests, told, s);
    tell[hand] = s;
    return {
      root: by(seat, 0.02, 0, 0), yaw,
      feet: [{ at: feet[0], yaw: yaw + 0.16, pitch: 0, down: 1 }, { at: feet[1], yaw: yaw - 0.2, pitch: 0, down: 1 }],
      // Hips rest on the seat wherever the feet stand.
      hips: seen + 0.09 + BUILD.ankle - min(feet[0][1], feet[1][1]),
      lean: 0.31 + 0.1 * s - 0.09 * hears + 0.01 * sin(time * 0.9 + i), sway: 0.012 * sin(time * 0.37 + i),
      look: wave > 0.05 || (!i && reply > 0.1) ? eye : add(mix3(embers, faces[1 - i], max(s, hears) * (1 - away)), [0, -nod, 0]),
      hands, tell, wave, staff: null,
    };
  };
  const calls = (i: number) => smooth(0, 0.35, now - greeted[i]) * smooth(2.6, 2.1, now - greeted[i]),
    boots = seats.map((seat): [V3, V3] => (seat === LOG ? [by(seat, 0.56, -0.15, BUILD.ankle), by(seat, 0.44, 0.14, BUILD.ankle)] : [by(seat, 0.5, -0.13, BUILD.ankle), by(seat, 0.6, 0.15, BUILD.ankle)]));
  const point = (tent: number) => {
    chosen = tent;
    until = now + 14;
  };

  return {
    enter() {
      here = fresh = true;
      models.forEach((m) => (m.live = 1));
      land.pool.set([LAPTOP[0], ground(LAPTOP[0], LAPTOP[2]) + LAPTOP[1] + 0.2, LAPTOP[2], 0.5], 16);
      land.gleam.set(COOL.map((c) => c * 0.6), 12);
      engine.solids.push(tents.draw);
      engine.blends.push(trail.draw, strands.draw, fire.draw);
    },
    leave() {
      here = false;
      asked = -99;
      models.forEach((m) => (m.live = 0));
      friend.model.live = 0;
      engine.solids = engine.solids.filter((f) => f !== tents.draw);
      engine.blends = engine.blends.filter((f) => ![trail.draw, strands.draw, fire.draw].includes(f as (mirrored: boolean) => void));
      if (engine.lamps[0] === fire.lamp) engine.lamps = [null, null];
      if (guest) {
        guest.model.byFire = 0;
        guest.distant = false;
      }
      land.pool.fill(0);
      land.detail = cast.shade = 1;
    },
    ready: () => [tents, strands, fire, trail].every((p) => p.ready()),
    update(at: Now) {
      const { time, dt, robot, through, still, ratio, view, sound } = at;
      if (sound) voice?.(sound);
      voice = null;
      now = time;
      fire.update(time);
      // The fire is already lit when seen from across the lake. The second light
      // belongs to his staff until he joins his colleague on the shore.
      const near = host(at) === "camp",
        onShore = through([".hero", 1.45], [".hero", 1.46]) > 0,
        mine = near && onShore;
      if (near) {
        engine.lamps[0] = fire.lamp;
        if (onShore) engine.lamps[1] = fire.bounce;
      } else if (engine.lamps[0] === fire.lamp) engine.lamps = [null, null];
      friend.model.byFire = models[0].byFire = near ? 1 : 0;
      guest = mine ? robot : null;
      if (onShore) {
        robot.model.byFire = mine ? 1 : 0;
        robot.distant = false;
      }
      const away = hypot(view.eye[0] - FIRE[0], view.eye[1], view.eye[2] - FIRE[1]),
        lakeward = view.eye[2] < FIRE[1] ? away : 0;
      friend.distant = lakeward > 32;
      models[0].tiny = lakeward > 46;
      cast.shade = 1 - smooth(27, 46, lakeward);
      if (near) land.detail = mix(0.7, 1, smooth(32, 60, lakeward));
      // On a phone the words pass over the fire while each list is read.
      if (isTall(ratio) && onShore) {
        const intro = through(["#about", 0], ["#about", 1]),
          reading = max(
            smooth(0.4, 0.62, intro) * (1 - smooth(0.9, 1, intro)),
            smooth(0.1, 0.61, through(["#services", 0.12], ["#services", 0.4])) * (1 - smooth(0, 0.36, through(...TO_FILM))),
          );
        engine.veil[0] = mix(engine.veil[0], -1, reading);
        engine.veil[1] = mix(0.62, 2.1, reading);
      }
      trail.lit = 1 - smooth(0.28, 0.86, through(...TO_FILM));

      // The lamp the visitor points at burns brighter.
      if (time > until) chosen = -1;
      const ease = (a: number, b: number, rate: number) => (fresh || still ? b : damp(a, b, rate, dt));
      PLANS.forEach((p, i) => {
        hot[i] = ease(hot[i], i === chosen ? 1 : 0, i === chosen ? 7 : 2.6);
        const others = chosen >= 0 ? 1 - 0.3 * (1 - hot[i]) : 1;
        lamp[i] = ease(lamp[i], others, 3);
        tents.level[i] = 0.56 * lamp[i] + 0.66 * hot[i] + 0.02 * sin(time * 9 + i * 2) * sin(time * 2.3 + i);
        const [x, z] = p.at, y = ground(x, z) + p.lamp[1];
        land.pool.set([x, y, z, p.size], i * 4);
        land.gleam.set([1, 0.6, 0.27].map((c, k) => c * p.cloth[k] ** 0.7 * 1.9 * tents.level[i]), i * 3);
        // Figures cross the light on the side we see.
        const [h, far, side] = PEOPLE[i], walk = still ? 0 : sin(time * 0.37 + i * 1.7) + 0.2 * sin(time * 0.93 + i);
        tents.who.set([side + walk * 0.16, far, h, i === 3 ? 0.5 + 0.5 * hot[i] : hot[i]], i * 8);
        // In the larger tents he is not alone.
        tents.who.set([side + (i === 3 ? 1.42 : 1.0) - walk * 0.12, far * 1.04, h * 0.92, i > 1 ? hot[i] : 0], i * 8 + 4);
      });

      // Called by a click, he turns round and waves.
      reply = still ? 0 : smooth(0, 0.5, time - asked) * smooth(6, 5, time - asked);
      const clock = still ? HELD : time,
        [his, theirs] = [0, 1].map((i) => (still ? 0 : calls(i)));
      if (mine) {
        robot.shown = true;
        robot.solve(
          {
            ...sit(0, 0, boots[0], clock, his, view.eye),
            staff: [CRATES[0] + 0.17, ground(CRATES[0], CRATES[1] - 0.62), CRATES[1] - 0.66],
            prop: [CRATES[0] + 0.05, ground(...CRATES) + 0.94, CRATES[1] - 0.21],
            pack, drape,
          },
          [0.12 * sin(clock * 0.5), 0, 0.1], clock, dt,
        );
      }
      if (near) friend.solve(sit(1, 1, boots[1], clock, theirs, view.eye), [0, 0, 0], clock, dt);
      else friend.model.live = 0;
      fresh = false;
    },
    api: {
      tent: point,
      poke(x: number, y: number) {
        if (!here || !guest) return;
        // Whoever is nearest to the click, within reach of a finger.
        const ratio = engine.width / engine.height,
          zoom = hypot(engine.vp[1], engine.vp[5], engine.vp[9]),
          miss = (p: V3, size: number) => {
            const [a, b, w] = engine.project(p);
            return w > 0 ? hypot((a - x) * ratio, b - y) - (size * zoom) / w : 9;
          },
          over = ([a, b]: [number, number], up: number): V3 => [a, ground(a, b) + up, b],
          [flames, him, other] = [miss(fire.lamp.at, 0.5), ...faces.map((p) => miss(add(p, [0, -0.35, 0]), 0.5))],
          best = min(flames, him, other);
        if (best > 0.03) {
          const tent = PLANS.findIndex((p) => miss(over(p.at, p.lamp[1]), p.size) < 0);
          if (tent >= 0) point(tent);
        } else if (best === flames) {
          fire.stir(now);
          voice = (s) => [0, 1, 2].forEach(() => s.crackle(0.6, x));
        } else greeted[best === him ? 0 : 1] = now;
      },
    },
  };
}
