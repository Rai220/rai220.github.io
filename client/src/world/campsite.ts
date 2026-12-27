import { stone } from "./fire";
import { add, cos, hypot, max, mix3, PI, random, rgb, sin, TAU, type V3 } from "./math";
import { trailX } from "./places";
import { heading, right } from "./rig";
import { INK } from "./robot";
import type { Shape } from "./shape";
import { GALAXY } from "./stars";
import type { Strands } from "./strands";
import { COOL, LAPTOP, PLANS, SCREEN } from "./tents";

export const FIRE: [number, number] = [38.6, -1561.4];
/** A place to sit by the fire: its middle, and the height of its top above the sand. */
export interface Seat {
  at: V3;
  yaw: number;
}
const seat = (x: number, top: number, z: number): Seat => ({ at: [x, top, z], yaw: heading(FIRE[0] - x, FIRE[1] - z) });
/** The log of the wanderer lies across his view of the fire. His colleague has pulled up a crate. */
export const LOG = seat(37.0, 0.36, -1561.1),
  CRATE = seat(39.8, 0.37, -1560.35),
  LOG_RADIUS = 0.2,
  /** The stack of crates his staff leans on. */
  CRATES: [number, number] = [36.35, -1560.05];
/** The telescope stands where the light of the tents does not reach the lens, trained on the Milky Way. */
const TELESCOPE: [number, number] = [41.75, -1560.0],
  LOGS: [number, number] = [43.0, -1548.7],
  /** Degrees along the band from the heart of the galaxy, just above the mountains for whoever stands here. */
  AIM = 27 * (PI / 180);

/** A crate as one sees it across a camp: a box and the boards that hold it together. Shadows do without the boards. */
function crate(s: Shape, at: V3, w: number, h: number, d: number, yaw: number) {
  const board = (x: number, y: number, z: number, a: number, b: number, c: number) =>
    s.slab([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]], c, 0, { at: [x, y, z] });
  s.group({ at, turn: [0, yaw, 0] }, () => {
    s.use({ color: rgb("#b07a48"), gloss: 0.14 });
    board(0, h / 2, 0, w, h, d);
    if (s.detail < 0.5) return;
    s.use({ color: rgb("#8a5a36"), gloss: 0.14 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) board(x * (w / 2 - 0.02), h / 2, z * (d / 2 - 0.02), 0.07, h + 0.014, 0.07);
    for (const y of [0.035, h - 0.035]) {
      for (const z of [-1, 1]) board(0, y, (z * d) / 2, w + 0.012, 0.06, 0.03);
      for (const x of [-1, 1]) board((x * w) / 2, y, 0, 0.03, 0.06, d + 0.012);
    }
  });
}

/** A refractor on a wooden tripod. Its tube is balanced in the fork and points at the Milky Way. */
function telescope(s: Shape, foot: (x: number, z: number) => V3) {
  const wood = { color: rgb("#7a4f2e"), gloss: 0.3 },
    brass = { color: INK.brass, gloss: 0.8 },
    head = add(foot(0, 0), [0, 1.16, 0]),
    along = GALAXY[0].map((v, k) => v * cos(AIM) + GALAXY[1][k] * sin(AIM)) as V3,
    pitch = Math.asin(along[1]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.35, far = 0.46, leg = foot(cos(a) * far, sin(a) * far), top = add(head, [cos(a) * 0.05, -0.02, sin(a) * 0.05]), knee = mix3(top, leg, 0.52);
    s.use(wood).tube([top, knee], () => 0.02, 5).tube([knee, add(leg, [0, -0.03, 0])], () => 0.014, 5);
    if (s.detail > 0.5) s.use(brass).tube([mix3(top, leg, 0.5), mix3(top, leg, 0.56)], () => 0.025, 6);
    // Stays keep the legs from sliding apart.
    s.use(brass).tube([knee, [head[0], knee[1] - 0.02, head[2]]], () => 0.006, 4);
  }
  s.use(brass).drum(0.065, 0.06, 0.01, { at: head }, 14).drum(0.028, 0.16, 0.006, { at: add(head, [0, 0.09, 0]) }, 10);
  // From here on y runs along the tube, towards the sky.
  s.group({ at: add(head, [0, 0.21, 0]), turn: [pitch - PI / 2, heading(along[0], along[2]), 0] }, () => {
    s.use(brass).drum(0.071, 0.07, 0.006, {}, 16);
    s.use({ color: rgb("#ece6d8"), gloss: 0.6 }).lathe([[0.056, -0.5], [0.056, 0.52]], {}, 18).lathe([[0.056, 0.5], [0.074, 0.505], [0.074, 0.73], [0.066, 0.73], [0.064, 0.6], [0.001, 0.6]], {}, 18);
    s.use(brass).lathe([[0.001, -0.74], [0.026, -0.74], [0.026, -0.665], [0.034, -0.66], [0.034, -0.56], [0.058, -0.53], [0.058, -0.49]], {}, 14);
    // The eyepiece is bent upwards, so that nobody has to kneel; a small finder rides on the back of the tube.
    s.use({ color: INK.dark, gloss: 0.5 }).tube([[0, -0.72, 0], [0, -0.77, 0.02], [0, -0.775, 0.1]], () => 0.021, 8);
    if (s.detail < 0.5) return;
    s.tube([[0, -0.44, 0.098], [0, -0.14, 0.098]], () => 0.016, 8);
    for (const y of [-0.38, -0.2]) s.use(brass).tube([[0, y, 0.05], [0, y, 0.09]], () => 0.007, 4);
  });
}

/** Split wood between two pairs of stakes. Shadows and the mirror only see a stack. */
function firewood(s: Shape, at: V3, yaw: number) {
  const rnd = random(12), across = 9, rows = 6, gap = 0.142, half = (across * gap) / 2;
  s.group({ at, turn: [0, yaw, 0] }, () => {
    for (const x of [-1, 1]) for (const z of [-0.14, 0.14]) s.use({ color: rgb("#5b4632"), gloss: 0.1 }).tube([[x * (half + 0.04), -0.1, z], [x * (half + 0.07), 0.9, z]], () => 0.024, 5);
    if (s.detail < 0.5) return void s.use({ color: rgb("#8f7150"), gloss: 0.08 }).beam(half * 2, rows * 0.124, 0.44, 0, { at: [0, rows * 0.062, 0] });
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < across - (row % 2); i++) {
        const r = 0.066 + 0.006 * rnd(), x = (i - (across - 1 - (row % 2)) / 2) * gap, y = 0.062 + row * 0.123, turn = rnd() * TAU, tone = 0.75 + 0.5 * rnd(),
          [bark, pale] = [rgb("#66503b"), rgb("#c39a68")].map((c) => c.map((v) => v * tone) as V3),
          rim = (z: number) => Array.from({ length: 6 }, (_, k): V3 => [x + cos(turn + (k / 6) * TAU) * r, y + sin(turn + (k / 6) * TAU) * r, z]),
          [front, back] = [rim(-0.22 - 0.02 * rnd()), rim(0.22 + 0.02 * rnd())];
        s.use({ color: bark, gloss: 0.08 }).mesh([...front, ...back], [0, 1, 2, 3, 4, 5].flatMap((k) => [k, k + 6, ((k + 1) % 6) + 6, k, ((k + 1) % 6) + 6, (k + 1) % 6].reverse()));
        s.use({ color: pale, gloss: 0.08 }).mesh(front, [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]).mesh(back, [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
      }
  });
}

/** Folding table, stool and a laptop somebody has left open. Its screen is the only cool light in the camp. */
function desk(s: Shape, foot: (x: number, z: number) => V3) {
  const wood = { color: rgb("#a5784c"), gloss: 0.2 },
    steel = { color: INK.steel, gloss: 0.5 },
    top = LAPTOP[1],
    // Table, stool and screen share one direction; -z is where the screen looks.
    place = { at: foot(LAPTOP[0], LAPTOP[2]), turn: [0, SCREEN, 0] as V3 };
  s.group(place, () => {
    s.use(wood);
    for (let i = 0; i < 5; i++) s.beam(1.1, 0.024, 0.104, 0, { at: [0, top - 0.012, (i - 2) * 0.11] });
    s.use(steel);
    for (const x of [-0.46, 0.46]) {
      for (const z of [-1, 1]) s.tube([[x, top - 0.03, z * 0.24], [x, -0.03, -z * 0.27]], () => 0.013, 5);
      s.beam(0.022, 0.022, 0.54, 0, { at: [x, top - 0.035, 0] });
    }
    s.tube([[-0.46, top * 0.48, 0], [0.46, top * 0.48, 0]], () => 0.01, 4);
    // The base in the light of its own screen, then the lid.
    s.use({ color: rgb("#8d949c"), gloss: 0.5 }).beam(0.36, 0.016, 0.25, 0, { at: [0, top + 0.008, -0.02] });
    s.use({ color: COOL, glow: 0.05 }).beam(0.3, 0.004, 0.13, 0, { at: [0, top + 0.017, 0.02] });
    s.group({ at: [0, top + 0.016, 0.105], turn: [0.3, 0, 0] }, () => {
      s.use({ color: rgb("#8d949c"), gloss: 0.5 }).beam(0.36, 0.24, 0.012, 0, { at: [0, 0.12, 0] });
      s.use({ color: COOL, glow: 0.34 }).beam(0.33, 0.205, 0.004, 0, { at: [0, 0.123, -0.007] });
    });
    // A mug, and the stool he got up from.
    s.use({ color: rgb("#dfe3dd"), gloss: 0.7 }).lathe([[0.001, 0], [0.036, 0], [0.038, 0.085], [0.033, 0.085], [0.031, 0.02], [0.001, 0.02]], { at: [0.34, top, -0.1] }, 12);
    s.use({ color: rgb("#8b5a34"), gloss: 0.1 }).box(0.38, 0.03, 0.32, 0.012, { at: [0.05, 0.42, -0.54] }, { n: 1 });
    s.use(steel);
    for (const x of [-0.13, 0.23]) for (const z of [-1, 1]) s.tube([[x, 0.41, -0.54 + z * 0.14], [x, -0.03, -0.54 - z * 0.15]], () => 0.011, 5);
  });
}

/** Everything that lies about: two seats, stores, firewood, a kettle, a telescope, a table to work at, stones and dry grass. */
export function furnish(shapes: Shape[], strands: Strands, ground: (x: number, z: number) => number, origin: V3) {
  const near = (x: number, y: number, z: number): V3 => [x - origin[0], ground(x, z) + y, z - origin[2]],
    bark = { color: rgb("#6b5442"), gloss: 0.1 },
    cut = { color: rgb("#c9a271"), gloss: 0.08 },
    across = right(LOG.yaw);
  for (const s of shapes) {
    const r = LOG_RADIUS, end = (k: number): V3 => near(LOG.at[0] + across[0] * k, LOG.at[1] - r, LOG.at[2] + across[2] * k);
    s.use(bark).tube([end(-0.95), end(-0.4), end(0.2), end(0.85)], (t) => r * (1.04 - 0.1 * t), 11);
    // Sawn ends with a few rings to count.
    for (const [k, ring] of [[-0.953, 0], [-0.956, 1], [-0.959, 2], [0.853, 0]]) s.use(ring === 1 ? { color: rgb("#a87f52"), gloss: 0.08 } : cut).tube([end(k - 0.004), end(k + 0.004)], () => r * (k < 0 ? 0.94 - ring * 0.3 : 0.84), 11);
    s.use(bark).tube([end(0.5), add(end(0.62), [0, 0.24, 0.05])], (t) => 0.05 - 0.02 * t, 6);

    crate(s, near(CRATE.at[0], -0.03, CRATE.at[2]), 0.5, CRATE.at[1] + 0.03, 0.42, CRATE.yaw + 0.12);
    const stack = near(CRATES[0], 0, CRATES[1]);
    crate(s, stack, 0.62, 0.52, 0.62, 0.25);
    crate(s, add(stack, [0.02, 0.53, 0.02]), 0.46, 0.4, 0.46, -0.15);
    crate(s, near(44.3, 0, -1549.9), 0.73, 0.55, 0.66, 0.4);
    crate(s, near(44.33, 0.56, -1549.9), 0.5, 0.36, 0.46, 0.7);
    firewood(s, near(LOGS[0], 0, LOGS[1]), 0.15);
    telescope(s, (x, z) => near(TELESCOPE[0] + x, 0, TELESCOPE[1] + z));
    desk(s, (x, z) => near(x, 0, z));

    const rnd = random(5);
    for (let i = 0; i < 7; i++) {
      const row = i < 4 ? 0 : 1, a = near(37.6 + (i - row * 3.5) * 0.115 - row * 0.02, 0.05 + row * 0.095, -1559.47 - rnd() * 0.05);
      s.use(i % 2 ? bark : { color: rgb("#7d6249"), gloss: 0.1 }).tube([a, add(a, [0.02 * rnd(), 0, 0.55])], () => 0.048 + rnd() * 0.006, 7);
    }
    const kettle = near(39.32, 0.1, -1561.95);
    s.use({ color: rgb("#3b3f46"), gloss: 0.55 }).lathe([[0.001, 0], [0.09, 0], [0.105, 0.05], [0.085, 0.13], [0.05, 0.155], [0.02, 0.165], [0.001, 0.185]], { at: kettle }, 14);
    s.tube([add(kettle, [0.085, 0.06, 0]), add(kettle, [0.14, 0.12, 0]), add(kettle, [0.16, 0.14, 0])], (t) => 0.02 - 0.008 * t, 6);
    s.ring(0.085, 0.006, { at: add(kettle, [0, 0.14, 0]), turn: [PI / 2, 0, 0] }, 14, 5, PI);
    s.use({ color: rgb("#5c5853"), gloss: 0.12 }).ball(0.13, { at: near(39.32, 0.02, -1561.95) }, 6, [1.25, 0.66, 1]);

    // Stones along the waterline, some of them standing in the shallows.
    const roll = random(88);
    for (let i = 0; i < 34; i++) {
      const x = 14 + 52 * roll() + (i % 3) * 0.4, big = 0.05 + 0.2 * roll() ** 3;
      let z = -1556;
      while (z > -1578 && ground(x, z) > 0.12 - 0.3 * roll()) z -= 0.4;
      const tone = 0.1 + 0.12 * roll();
      stone(s.use({ color: [tone * 1.05, tone, tone * 0.93], gloss: 0.3 }), near(x, big * 0.2, z + 0.7 * (roll() - 0.4)), [big * (1 + 0.6 * roll()), big * 0.7, big], roll);
    }
  }

  // Grass wherever nobody walks: clumps by the water, loose tufts up the slope.
  const rnd = random(4471),
    straw = ["#8f8a56", "#a59a62", "#6f7a4a", "#b8a56c"].map(rgb),
    trodden = (x: number, z: number) =>
      PLANS.some((p) => hypot(p.at[0] - x, p.at[1] - z) < p.size + 1.1) || hypot(FIRE[0] - x, FIRE[1] - z) < 2.6 || [TELESCOPE, LOGS, [LAPTOP[0], LAPTOP[2]]].some(([a, b]) => hypot(a - x, b - z) < 1.2) || Math.abs(x - trailX(z)) < 1.6;
  for (let i = 0; i < 150; i++) {
    const shore = i < 90, x = shore ? [22, 34.6, 40.2, 46.5, 51, 57][i % 6] + (rnd() + rnd() - 1) * 3.4 : 18 + 44 * rnd();
    let z = shore ? -1556 : -1558 + 34 * rnd();
    if (shore) while (z > -1576 && ground(x, z) > 0.34 * rnd()) z -= 0.35;
    if (trodden(x, z)) continue;
    const tall = (shore ? 0.42 : 0.2) * (0.6 + 0.8 * rnd());
    for (let b = 0; b < (shore ? 7 : 5); b++) {
      const a = rnd() * TAU, lean = tall * (0.15 + 0.5 * rnd()), h = tall * (0.6 + 0.5 * rnd()), bx = x + 0.07 * cos(a), bz = z + 0.07 * sin(a), y = max(ground(bx, bz), -0.3),
        at = (k: number, up: number): V3 => [bx + cos(a) * lean * k, y + h * up, bz + sin(a) * lean * k];
      strands.add([at(0, 0), at(0.3, 0.62), at(1, 1)], (t) => 0.014 * (1.05 - t), straw[(rnd() * 4) | 0], (t) => 0.14 * tall * t * t);
    }
  }
}
