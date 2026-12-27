import type { Model } from "../cast";
import { Film, HIGH, LOW, WIDE, type Slide } from "../cinema/film";
import { Glows } from "../cinema/glows";
import { ARM, audience, AXLE, BESIDE, GUESTS, LENS, MAST, neck, plane, pole, projector, Q, REELS, sagging, stage, store, TABLE, yard } from "../cinema/hall";
import { spare, type Job } from "../idle";
import { add, apply, atan2, clamp, cos, damp, exp, hypot, mat4, max, mix, mix3, mul, norm, PI, pose, rgb, sin, smooth, sub, TAU, type V3 } from "../math";
import { before, CINEMA, SHOW } from "../places";
import type { Anchor } from "../rail";
import { BUILD } from "../robot";
import { crossing, host, isTall, lens, look, TO_FILM, TO_WALL, type Kit, type Now, type Scene } from "../scene";
import { Shape } from "../shape";
import { Strands } from "../strands";

/** Where the projector stands, metres across and towards the reader, and where the wanderer cranks it. */
const BOOTH = [-2.75, 14.2],
  POST = [BOOTH[0] - 0.56, BOOTH[1] + 0.1],
  /** Boxes with the next films, within reach of his staff. */
  TINS = [BOOTH[0] - 1.35, BOOTH[1] - 0.6],
  /** Far ends of the strings of lights: across, towards the reader, height. */
  POLES = [[-5.2, 12.6, 2.9], [7.2, 13.5, 2.9]],
  BULBS = 22,
  /** One plane for every post, and a few that just enjoy the evening. */
  POSTS = 6,
  PLANES = 10,
  /** Seconds a plane needs down through the light and back. */
  DIVE = 4.4,
  WARM = rgb("#ffb866"),
  PAPER = rgb("#ffcf8f");

/**
 * Blue hour. A cinema under the open sky: videos run on the cloth, posts get cards with words, as in the days before
 * films could talk, and fly around as paper planes with a light in them. The wanderer turns the crank.
 */
export function cinema(kit: Kit): Scene {
  const { land } = kit.engine,
    face: V3 = [-sin(SHOW), 0, -cos(SHOW)],
    side: V3 = [-cos(SHOW), 0, sin(SHOW)],
    [X, Z] = CINEMA,
    plan = (u: number, w: number): [number, number] => [X + side[0] * u + face[0] * w, Z + side[2] * u + face[2] * w];
  // A shallow bowl for the audience, and behind the projector a low dune. From the camp it hides everybody.
  land.raise(X - 18, Z - 36, X + 32, Z + 8, (x, z) => {
    const u = (x - X) * side[0] + (z - Z) * side[2],
      w = (x - X) * face[0] + (z - Z) * face[2];
    return -0.95 * smooth(3, 9, w) * smooth(21.5, 17.5, w) * smooth(14, 8.5, Math.abs(u)) + 2.6 * exp(-(((w - 23.7) / 2.3) ** 2)) * smooth(17, 10, Math.abs(u));
  });
  const G = land.height(X, Z),
    foot: V3 = [X, G, Z],
    /** From the hall's own measures (across, up, towards the reader) to the world. */
    spot = (u: number, v: number, w: number): V3 => [X + side[0] * u + face[0] * w, G + v, Z + side[2] * u + face[2] * w],
    ground = (u: number, w: number) => land.height(...plan(u, w)) - G;

  let hall: ReturnType<typeof open> | null = null,
    wish: Slide | null = null;
  const finish = spare(
      (function* (): Job {
        const parts = yield* build(kit, { foot, side, face, spot, ground });
        hall = open(kit, parts, { spot, ground });
        if (wish) hall.show(wish);
      })(),
    ),
    here = () => {
      if (!hall) finish();
      return hall!;
    };
  return {
    // From the lake we already see the lights on the ridge.
    from: ["body", -1],
    to: TO_WALL[1],
    knots(ratio) {
      const tall = isTall(ratio),
        see = (u: number, v: number, w: number, tu: number, tv: number) => look(spot(u, v, w), spot(tu, tv, 0), 190),
        climb = crossing(TO_FILM),
        over = crossing(TO_WALL),
        shift: [number, number] = tall ? [0, 0.6] : [0.44, 0.1],
        fov = tall ? 58 : lens(39, ratio);
      return [
        // Crest the dune and come to rest behind the audience.
        { at: climb(0.65), ...see(-1.5, 3, 47, 0, 4.6), fov: tall ? 55 : lens(42, ratio), shift: tall ? [0, 0.36] : [0.22, 0.05], mood: 4.64, veil: -0.35 },
        ...(tall
          ? [
              { at: TO_FILM[1], ...see(-0.6, 1.3, 30.4, -0.3, 3.8), fov, shift, mood: 4.55, veil: -0.6, rest: true },
              { at: TO_WALL[0], ...see(-1, 1.1, 31, -0.3, 3.7), fov, shift, mood: 4.45, veil: -0.6, rest: true },
            ]
          : [
              { at: TO_FILM[1], ...see(-1.5, 0.95, 28.8, 0, 4.5), fov, shift, mood: 4.55, veil: -0.6, rest: true },
              { at: ["#best .copy", 0.5] as Anchor, ...see(-1, 1.1, 28.2, 0, 4.5), fov, shift, mood: 4.5, veil: -0.6 },
              { at: TO_WALL[0], ...see(-1.2, 0.95, 28.6, 0, 4.2), fov, shift, mood: 4.45, veil: -0.6, rest: true },
            ]),
        // Through the beam and over the upper edge of the screen to the mosaic beyond.
        { at: over(0.29), ...see(-1.6, 2.35, 18.4, 0, 4.4), fov, shift, mood: 4.4, veil: -0.4 },
        { at: over(0.42), ...see(-2, 6, 10, 0, 4.4), fov, shift, mood: 4.32, veil: -0.2 },
        { at: over(0.61), ...look(spot(-2.6, 12.2, 0), spot(-1, 10, -30), 200), fov, shift, mood: 4.2, veil: -0.2 },
        { at: over(0.76), ...look(spot(-3, 12.4, -12), [8, 32, -1408], 200), fov: tall ? 57 : lens(41, ratio), shift: tall ? [0, 0.42] : [0.5, -0.1], mood: 4.05, veil: -0.4 },
      ];
    },
    enter: () => here().enter(),
    leave: () => here().leave(),
    ready: () => here().ready(),
    update: (now) => here().update(now),
    api: {
      film(slide) {
        wish = slide;
        hall?.show(slide);
      },
      poke: (x, y) => hall?.poke(x, y),
    },
  };
}

interface Plan {
  foot: V3;
  side: V3;
  face: V3;
  spot(u: number, v: number, w: number): V3;
  ground(u: number, w: number): number;
}
function* build({ engine }: Kit, { foot, side, face, spot, ground }: Plan) {
  const { cast } = engine,
    film = new Film(engine, foot, side, face),
    glows = new Glows(engine, BULBS * 2 + PLANES + 2),
    strands = new Strands(engine);
  yield;
  const frame = pose(mat4(), ...foot, SHOW + PI),
    at = (u: number, w: number): V3 => [u, ground(u, w), w];
  // Everything that never moves shares one bone.
  // Shadows, and whoever looks from the camp, make do with fewer faces.
  const still = cast.reserve(1),
    [set, plain] = [0.9, 0.4].map((detail) => {
      const s = new Shape(detail);
      stage(s, ground);
      for (const [u, w, h] of POLES) pole(s, at(u, w), h);
      s.group({ at: at(TINS[0], TINS[1]), turn: [0, 0.3, 0] }, () => store(s));
      return s;
    });
  cast.set(still, frame);
  yield;
  const models: Model[] = [cast.add(set, 1, plain)];
  models[0].actors.set([still, 0, 1, 0]);

  const bar = cast.reserve(1),
    beam = new Shape(1);
  yard(beam);
  models.push(cast.add(beam, 1));
  models[1].actors.set([bar, 0, 1, 0]);
  models[1].airy = true;
  yield;
  const machine = cast.reserve(5),
    [box, rough] = [0.9, 0.4].map((detail) => {
      const s = new Shape(detail);
      projector(s);
      return s;
    });
  models.push(cast.add(box, 1, rough));
  models[2].actors.set([machine, 0, 1, 0]);
  yield;
  const rows = cast.reserve(1 + GUESTS.length),
    [crowd, shades] = [0.62, 0.3].map((detail) => {
      const s = new Shape(detail);
      audience(s, ground);
      return s;
    });
  cast.set(rows, frame);
  models.push(cast.add(crowd, 1, shades));
  models[3].actors.set([rows, 0, 1, 0]);
  yield;
  const flock = cast.reserve(PLANES),
    paper = new Shape(1);
  plane(paper);
  const sky = cast.add(paper, PLANES);
  for (let i = 0; i < PLANES; i++) sky.actors.set([flock + i, 0, 0, 0], i * 4);
  sky.airy = true;
  models.push(sky);
  yield;
  // Ropes that hold the masts, and wires with bulbs that lead from the top of the cloth to where he stands.
  const rope = rgb("#cbbf9f"),
    wire = rgb("#2a2622"),
    bulbs: V3[] = [];
  for (const k of [-1, 1]) {
    const head = spot(k * BESIDE, MAST - 0.1, 0);
    for (const [u, w] of [[k * (BESIDE + 3.4), 2.6], [k * (BESIDE + 2.8), -3.2]]) strands.add([head, spot(u, ground(u, w), w)], () => 0.014, rope);
    const [u, w, h] = POLES[(k + 1) / 2],
      line = sagging(head, spot(u, ground(u, w) + h, w), 1.5, 44);
    strands.add(line, () => 0.012, wire);
    for (let i = 0; i < BULBS; i++) bulbs.push(add(line[2 * i + 1], [0, -0.09, 0]));
    strands.add([spot(u, ground(u, w) + h, w), spot(u + k * 1.5, ground(u + k * 1.5, w + 1.2), w + 1.2)], () => 0.012, rope);
  }
  strands.build();
  models.forEach((m) => {
    m.live = 0;
    m.dry = true;
  });
  return { film, glows, strands, models, bones: { bar, machine, rows, flock }, bulbs, frame };
}
type Parts = ReturnType<typeof build> extends Generator<unknown, infer T> ? T : never;

/** The evening itself. */
function open({ engine }: Kit, { film, glows, strands, models, bones, bulbs, frame }: Parts, { spot, ground }: Pick<Plan, "spot" | "ground">) {
  const { cast } = engine,
    local = mat4(),
    m = mat4(),
    /** The machine stands upright; its head looks up to the middle of the cloth. */
    base: V3 = spot(BOOTH[0], ground(BOOTH[0], BOOTH[1]), BOOTH[1]),
    aim = sub(spot(0, LOW + HIGH / 2, 0), add(base, [0, TABLE, 0])),
    yaw = atan2(-aim[0], -aim[2]),
    head = pose(mat4(), base[0], base[1] + TABLE, base[2], yaw, atan2(aim[1], hypot(aim[0], aim[2]))),
    middle = spot(0, LOW + HIGH / 2, 0);
  cast.set(bones.machine + Q.Stand, pose(mat4(), ...base, yaw));
  cast.set(bones.machine + Q.Head, head);
  film.lens = apply(head, LENS);
  bulbs.forEach((at, i) => glows.set(i, at, 0.42, WARM, 0.62, 0.05));

  const heads = GUESTS.map(() => [0, 0]),
    /** The seconds in which each post last crossed the screen, and with it the flight of its plane. */
    called: number[] = Array(PLANES).fill(-99),
    lampA = { at: spot(0, LOW + HIGH / 2 - 0.9, 1.9), radius: 6.5, color: [0, 0, 0] as V3 },
    lampB = { at: apply(head, [-0.25, 0.1, 0.35]), radius: 0.9, color: [0, 0, 0] as V3 };
  let light = 0,
    up = 1,
    turns = 0,
    now = 0,
    here = false,
    fresh = true,
    cheer = -9,
    greets = -9,
    ticks = 0,
    slide: Slide | null = null,
    seen: V3 = [0, -999, 0];
  /** Sends a plane down through the light, unless it is on its way already. */
  const call = (i: number) => {
    if (now - called[i] > DIVE) called[i] = now;
  };
  film.onturn = () => {
    ticks = 4;
    if (slide && !slide.still) call(slide.order % POSTS);
  };

  /** Loops over the audience, each plane on its own. One that is called dives through the light and climbs back. */
  const fly = (i: number, time: number): V3 => {
    const a = (i / PLANES) * TAU,
      v = 0.2 + 0.035 * sin(i * 5.1),
      t = time * v + a,
      wide = 8.5 + 2.6 * sin(i * 2.3),
      p = spot(3 + wide * sin(t), 10.2 + 1.9 * sin(i * 3.7) + 1.1 * sin(t * 2 + i), 7.5 + 6.5 * sin(t * 2 + i * 0.9)),
      s = (time - called[i]) / DIVE;
    if (s <= 0 || s >= 1) return p;
    // Down past the lens, along the beam and up again before the cloth.
    const k = sin(s * PI) ** 2,
      dive = spot(mix(-2.4, 2.6, smooth(0, 1, s)), 3 + 5.5 * (1 - sin(s * PI)) + 1.6 * s, mix(20, 5, smooth(0.05, 0.95, s)));
    return mix3(p, dive, k);
  };

  return {
    show(next: Slide) {
      slide = next;
      film.show(next);
    },
    enter() {
      here = fresh = true;
      film.prepare();
      models.forEach((model) => (model.live = 1));
      models[4].live = PLANES;
      engine.solids.push(film.drawSheet);
      engine.blends.push(strands.draw, film.drawBeam, glows.draw);
    },
    leave() {
      here = false;
      models.forEach((model) => (model.live = 0));
      engine.solids = engine.solids.filter((f) => f !== film.drawSheet);
      engine.blends = engine.blends.filter((f) => ![strands.draw, film.drawBeam, glows.draw].includes(f as (mirrored: boolean) => void));
      if (engine.lamps[0] === lampA) engine.lamps = [null, null];
      engine.land.detail = 1;
    },
    ready: () => [film, glows, strands].map((p) => p.ready()).every(Boolean),
    update(at: Now) {
      const { time, dt, robot, through, still, view, sound } = at,
        ease = (a: number, b: number, rate: number) => (fresh || still ? b : damp(a, b, rate, dt)),
        place = host(at),
        mine = place === "cinema",
        arrival = through(...TO_FILM),
        leaving = through(...TO_WALL);
      now = time;
      // From down there the dune hides everybody. What is left of the evening are masts, lights and paper.
      const far = arrival === 0 && hypot(...sub(view.eye, middle)) > 75;
      for (const k of [1, 2, 3]) models[k].live = far ? 0 : 1;
      models[0].tiny = far;
      // The sand is coarser than at the wall, as in the camp. It changes while the screen fills the picture.
      if (place !== "camp") engine.land.detail = mix(1, 0.7, smooth(-4, 9, before(view.eye)));
      // The cloth rises as we cross the dune. The projector starts when it is taut.
      up = ease(up, smooth(0.28, 0.65, arrival), 4);
      light = ease(light, smooth(0.65, 0.84, arrival) * (1 - smooth(0.45, 0.64, leaving)), 5);
      film.light = light * (still ? 1 : 0.985 + 0.015 * sin(time * 37) * sin(time * 23));
      film.up = up;
      film.update(dt, still);
      cast.set(bones.bar, mul(m, frame, pose(local, 0, LOW + up * HIGH + 0.07, 0, 0)));

      // Two turns of the crank a second would blur; this many still feed the film.
      turns += (still ? 0 : dt) * 1.25 * light;
      const a = -turns * TAU,
        spin = (bone: Q, p: V3, angle: number) => cast.set(bones.machine + bone, mul(m, head, pose(local, ...p, 0, angle)));
      spin(Q.Front, REELS[0], a * 0.32);
      spin(Q.Rear, REELS[1], a * 0.46);
      spin(Q.Crank, AXLE, a);

      // The sand in front of the screen is lit before the reader can see it, wherever the wanderer is by then.
      const [r, g, b] = film.tint,
        near = smooth(-4, 0.5, before(view.eye)),
        glow = light * up * near;
      lampA.color = [0.25 + 2.6 * r, 0.24 + 2.6 * g, 0.26 + 2.6 * b].map((c) => c * 1.5 * glow) as V3;
      lampB.color = [1.5 * light * near, 0.95 * light * near, 0.46 * light * near];
      if (near > 0 && place !== "camp") engine.lamps = [lampA, lampB];
      else if (engine.lamps[0] === lampA) engine.lamps = [null, null];

      // Heads follow the film. Some lean over to a neighbour, and all of them jump when somebody pokes them.
      GUESTS.forEach((guest, i) => {
        const [u, w, , , k] = guest,
          talks = still ? 0 : smooth(0.75, 0.95, sin(time * 0.23 + i * 2.4)) * (i % 2 ? 1 : -1),
          hop = still ? 0 : max(0, sin((time - cheer) * 9 - i * 0.5)) * smooth(1.6, 0.2, time - cheer) * 0.1;
        heads[i][0] = ease(heads[i][0], -u * 0.04 - talks * 0.7 + 0.05 * sin(time * 0.4 + i), 4);
        heads[i][1] = ease(heads[i][1], 0.2 + 0.03 * sin(time * 0.6 + i * 1.7), 4);
        cast.set(bones.rows + 1 + i, mul(m, frame, pose(local, u, ground(u, w) + neck(guest) + hop, w - 0.055 * k, heads[i][0], heads[i][1], talks * 0.16)));
      });

      for (let i = 0; i < PLANES; i++) {
        const p = fly(i, time),
          q = fly(i, time + 0.12),
          far = fly(i, time + 0.5),
          d = norm(sub(q, p)),
          course = atan2(-d[0], -d[2]),
          bank = clamp(Math.atan2(sin(atan2(-(far[0] - q[0]), -(far[2] - q[2])) - course), cos(atan2(-(far[0] - q[0]), -(far[2] - q[2])) - course)) * 1.5, -0.9, 0.9);
        cast.set(bones.flock + i, pose(m, ...p, course, Math.asin(clamp(d[1], -1, 1)), bank));
        const lit = smooth(DIVE, 1, time - called[i]) * smooth(0, 0.4, time - called[i]);
        models[4].actors[i * 4 + 1] = 0.5 * lit;
        glows.set(BULBS * 2 + i, add(p, [0, -0.06, 0]), 0.85 + 0.7 * lit, PAPER, 0.34 + 0.5 * lit, 0.08);
      }
      // The lens shines at whoever stands beside the beam.
      const eye = norm(sub(view.eye, film.lens)),
        out = norm(sub(middle, film.lens)),
        facing = eye[0] * out[0] + eye[1] * out[1] + eye[2] * out[2];
      glows.set(BULBS * 2 + PLANES, film.lens, 1.5, WARM, light * (0.5 + 0.6 * smooth(-1, 0.6, facing)));
      glows.set(BULBS * 2 + PLANES + 1, lampB.at, 0.7, WARM, light * 0.3);

      if (mine) {
        robot.shown = true;
        const [u, w] = POST,
          crank = apply(head, [AXLE[0] - 0.07, AXLE[1] + cos(a) * ARM, AXLE[2] + sin(a) * ARM]),
          wave = still ? 0 : smooth(0, 0.35, time - greets) * smooth(2.8, 2.4, time - greets),
          step = (du: number, dw: number) => spot(u + du, ground(u + du, w + dw) + BUILD.ankle, w + dw),
          course = SHOW + PI - 0.1;
        robot.solve(
          {
            root: spot(u, ground(u, w), w), yaw: course,
            feet: [{ at: step(-0.14, 0.05), yaw: course + 0.22, pitch: 0, down: 1 }, { at: step(0.12, -0.09), yaw: course - 0.12, pitch: 0, down: 1 }],
            hips: 0.968 + 0.006 * sin(a), lean: 0.05, sway: 0.012 * sin(time * 0.6), swing: 0.12 * sin(a),
            look: wave > 0.05 ? view.eye : add(middle, [1.2 * sin(time * 0.31), 0.5 * sin(time * 0.23), 0]),
            hands: [null, crank], grip: [-head[0], -head[1], -head[2]], wave,
            staff: spot(TINS[0] - 0.5, ground(TINS[0] - 0.5, TINS[1] + 0.35), TINS[1] + 0.35),
            prop: spot(TINS[0] - 0.24, ground(TINS[0], TINS[1]) + 0.76, TINS[1] + 0.12),
          },
          [0.5 + 0.35 * sin(time * 0.5), 0.12, -0.75], time, dt,
        );
        seen = robot.head;
      } else seen = [0, -999, 0];
      // A projector ticks like a clock in a hurry, louder while the strip moves on.
      if (sound && !still && light > 0.4) {
        ticks = max(0, ticks - dt * 9);
        if (Math.random() < dt * (9 + ticks * 5)) sound.tile(0.12 + 0.12 * ticks, engine.project(film.lens)[0]);
      }
      fresh = false;
    },
    poke(x: number, y: number) {
      if (!here || light < 0.3) return;
      const ratio = engine.width / engine.height,
        zoom = hypot(engine.vp[1], engine.vp[5], engine.vp[9]),
        miss = (p: V3, size: number) => {
          const [a, b, w] = engine.project(p);
          return w > 0 ? hypot((a - x) * ratio, b - y) - (size * zoom) / w : 9;
        };
      if (miss(seen, 0.7) < 0) greets = now;
      else if (GUESTS.some(([u, w]) => miss(spot(u, ground(u, w) + 0.8, w), 0.6) < 0)) cheer = now;
      else {
        const missed = Array.from({ length: PLANES }, (_, i) => miss(fly(i, now), 1.1)),
          best = missed.indexOf(Math.min(...missed));
        if (missed[best] < 0) call(best);
        else if (miss(middle, WIDE * 0.42) < 0) cheer = now;
      }
    },
  };
}
