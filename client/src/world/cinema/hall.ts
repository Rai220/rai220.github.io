import { cos, mix, PI, random, rgb, sin, TAU, type V3 } from "../math";
import { INK } from "../robot";
import type { Shape } from "../shape";
import { HIGH, LOW, WIDE } from "./film";

const iron = { color: rgb("#2c2f37"), gloss: 0.45 },
  enamel = { color: rgb("#1f3b3a"), gloss: 0.6 },
  dark = { color: INK.dark, gloss: 0.4 },
  brass = { color: INK.brass, gloss: 0.8 },
  steel = { color: INK.steel, gloss: 0.6 },
  wood = { color: rgb("#8a5a36"), gloss: 0.2 },
  pale = { color: rgb("#b07a48"), gloss: 0.14 },
  signal = { color: INK.signal, gloss: 0.4 },
  sides = [-1, 1];

/** Height of the masts beside the cloth, and how far apart they stand from its edge. */
export const MAST = LOW + HIGH + 0.75,
  BESIDE = WIDE / 2 + 0.32;

/** Two masts with a beam across the top and two loudspeakers. Everyone here knows what they look like: Cubic has grown up. */
export function stage(s: Shape, ground: (u: number, w: number) => number) {
  for (const k of sides) {
    const foot = ground(k * BESIDE, 0);
    s.use(iron).tube([[k * BESIDE, foot - 0.3, 0], [k * BESIDE, MAST, 0]], (t) => mix(0.062, 0.045, t), 8);
    s.beam(0.5, 0.05, 0.5, 0.01, { at: [k * BESIDE, foot + 0.02, 0] });
    s.use(brass).ball(0.075, { at: [k * BESIDE, MAST + 0.04, 0] }, 8);
    s.use(steel);
    for (const y of [LOW - 0.02, LOW + HIGH + 0.06]) s.ring(0.075, 0.016, { at: [k * BESIDE, y, 0] }, 14, 6);
    const e = 0.66, u = k * (BESIDE + 0.95), y = ground(u, 0.5) + e / 2 - 0.05, z = 0.5 + e / 2;
    s.group({ at: [u, y, 0.5], turn: [-0.08, -k * 0.16, 0] }, () => {
      s.use({ color: rgb("#f4f1ea"), gloss: 0.62 }).box(e, e, e, 0.07, {}, { n: 3 });
      s.use({ color: rgb("#0b0b10"), gloss: 1 }).box(e - 0.056, e - 0.056, 0.06, 0.04, { at: [0, 0, z - 0.5 - 0.02] }, { n: 2 });
      s.use({ color: rgb("#8a74ff"), glow: 0.3 });
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU;
        s.beam(0.014, 0.006, 0.062, 0, { at: [cos(a) * 0.2, sin(a) * 0.2, z - 0.5 + 0.012], turn: [PI / 2, 0, a + PI / 2] });
      }
    });
  }
  // The lower edge of the cloth is laced to a bar of its own.
  s.use(iron).tube([[-BESIDE, LOW - 0.06, 0], [BESIDE, LOW - 0.06, 0]], () => 0.03, 6);
}
/** The bar the cloth hangs from. It slides down the masts when the show is over. */
export function yard(s: Shape) {
  s.use(iron).tube([[-BESIDE, 0, 0], [BESIDE, 0, 0]], () => 0.035, 6);
  s.use(steel);
  for (const k of sides) s.drum(0.07, 0.12, 0.012, { at: [k * BESIDE, 0, 0] }, 12);
  for (let i = 0; i <= 18; i++) s.ring(0.045, 0.009, { at: [(i / 18 - 0.5) * WIDE, -0.02, 0], turn: [0, 0, PI / 2] }, 8, 4);
}

/** The bones of the projector. Its head tilts up to the cloth, reels and crank turn in the head. */
export enum Q { Stand, Head, Front, Rear, Crank }
/** Where things sit in the head: the lens, both reels, the axle of the crank and the length of its arm. */
export const LENS: V3 = [0, 0.02, -0.46],
  REELS: [V3, V3] = [[0.03, 0.4, -0.2], [0.03, 0.36, 0.24]],
  AXLE: V3 = [-0.16, -0.02, 0.06],
  ARM = 0.1,
  /** Height of the head above the ground. */
  TABLE = 1.17;

/** A film projector on three wooden legs, cranked by hand. It looks along -z, its operator stands on the left. */
export function projector(s: Shape) {
  s.on(Q.Stand);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 6, x = sin(a), z = cos(a);
    s.use(wood).tube([[x * 0.09, TABLE - 0.24, z * 0.09], [x * 0.5, -0.06, z * 0.5]], (t) => mix(0.028, 0.02, t), 6);
    s.use(brass).tube([[x * 0.29, (TABLE - 0.24) * 0.51, z * 0.29], [0, (TABLE - 0.24) * 0.47, 0]], () => 0.007, 4);
  }
  s.use(brass).drum(0.12, 0.05, 0.012, { at: [0, TABLE - 0.225, 0] }, 20);
  s.use(iron).drum(0.05, 0.12, 0.01, { at: [0, TABLE - 0.16, 0] }, 12);

  s.on(Q.Head).use(enamel).box(0.24, 0.3, 0.44, 0.05, {}, { n: 3 });
  s.use(dark).box(0.2, 0.26, 0.2, 0.04, { at: [0, 0.01, 0.29] }, { n: 2 });
  // The lamp shines through the slots of its house.
  s.use({ color: rgb("#ffb45e"), glow: 0.95 });
  for (const k of sides) for (let i = 0; i < 4; i++) s.beam(0.006, 0.016, 0.11, 0, { at: [k * 0.1015, -0.05 + i * 0.042, 0.29] });
  s.use(dark).drum(0.05, 0.1, 0.012, { at: [0, 0.18, 0.29] }, 14).drum(0.068, 0.018, 0.006, { at: [0, 0.235, 0.29] }, 14);
  s.use(brass);
  for (const [z, r, l] of [[-0.27, 0.074, 0.1], [-0.36, 0.06, 0.12], [-0.44, 0.068, 0.04]]) s.drum(r, l, 0.008, { at: [0, 0.02, z], turn: [PI / 2, 0, 0] }, 22);
  s.use({ color: rgb("#fff3d8"), glow: 1 }).drum(0.05, 0.01, 0, { at: [0, 0.02, -0.462], turn: [PI / 2, 0, 0] }, 16);
  // Arms for the reels, and the film between them and the gate.
  s.use(iron);
  s.beam(0.03, 0.05, 0.3, 0.008, { at: [0.03, 0.27, -0.16], turn: [PI / 2 - 0.25, 0, 0] });
  s.beam(0.03, 0.05, 0.28, 0.008, { at: [0.03, 0.25, 0.19], turn: [PI / 2 + 0.3, 0, 0] });
  s.use({ color: rgb("#3a2a22"), gloss: 0.9 });
  for (const [[, y0, z0], [y1, z1]] of [[REELS[0], [0.14, -0.13]], [REELS[1], [0.14, 0.12]]] as const)
    s.tube([[0.03, y0 - 0.03, z0 + (z0 < 0 ? 0.13 : -0.13)], [0.03, y1, z1]], () => 0.009, 4);
  s.use(brass).beam(0.004, 0.07, 0.16, 0, { at: [-0.121, 0.03, 0.03] });

  for (const bone of [Q.Front, Q.Rear]) {
    s.on(bone).use(steel);
    for (const k of sides) s.ring(0.2, 0.009, { at: [k * 0.026, 0, 0], turn: [0, 0, PI / 2] }, 30, 6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      for (const k of sides) s.tube([[k * 0.026, 0, 0], [k * 0.026, cos(a) * 0.2, sin(a) * 0.2]], () => 0.007, 4);
    }
    s.use(brass).drum(0.034, 0.075, 0.006, { turn: [0, 0, PI / 2] }, 12);
    s.use({ color: rgb("#2b1f1a"), gloss: 0.75 }).drum(bone === Q.Front ? 0.15 : 0.105, 0.036, 0.004, { turn: [0, 0, PI / 2] }, 28);
  }
  s.on(Q.Crank).use(steel).beam(0.016, ARM + 0.03, 0.026, 0.003, { at: [-0.02, ARM / 2, 0] });
  s.use(brass).drum(0.022, 0.09, 0.004, { at: [0.012, 0, 0], turn: [0, 0, PI / 2] }, 12);
  s.use(wood).drum(0.016, 0.1, 0.005, { at: [-0.07, ARM, 0], turn: [0, 0, PI / 2] }, 10);
}
/** Boxes his staff leans on, and the films that are still to come, in round tins. */
export function store(s: Shape) {
  const board = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) =>
    s.group({ at: [x, y, z], turn: [0, yaw, 0] }, () => {
      s.use(pale).beam(w, h, d, 0.008, { at: [0, h / 2, 0] });
      s.use(wood);
      for (const k of sides) for (const v of [0.04, h - 0.04]) s.beam(w + 0.014, 0.06, 0.026, 0, { at: [0, v, (k * d) / 2] }).beam(0.026, 0.06, d + 0.014, 0, { at: [(k * w) / 2, v, 0] });
    });
  board(0, 0, 0, 0.62, 0.42, 0.46, 0.1);
  board(0.03, 0.42, 0.01, 0.52, 0.36, 0.4, -0.16);
  for (let i = 0; i < 5; i++) s.use(i === 3 ? signal : steel).drum(0.19 - (i % 2) * 0.012, 0.042, 0.007, { at: [0.02 + 0.012 * sin(i * 4), 0.8 + i * 0.044, 0.012 * cos(i * 7)] }, 26);
}

/** Somebody in the audience: place across and towards the lens, make, paint and size. */
type Guest = [u: number, w: number, make: number, paint: string, size: number];
export const GUESTS: Guest[] = [
  [-0.9, 7.2, 0, "#4a86c8", 1], [0.5, 7.0, 2, "#efe8da", 0.96], [2.0, 7.2, 1, "#c8503c", 1.04], [3.4, 7.1, 3, "#5aa07a", 0.94],
  [-1.6, 9.0, 3, "#d9a23c", 1.02], [-0.1, 9.2, 1, "#7f74c4", 1], [0.95, 8.95, 4, "#efe8da", 0.66], [1.65, 9.15, 0, "#efe8da", 1.03], [3.1, 9.1, 2, "#4a86c8", 1.05],
];
/** Height of a stool, and of the neck above it. */
const STOOL = 0.4,
  NECK = 0.56;
export const neck = ([, , , , k]: Guest) => STOOL + NECK * k;

/**
 * The first rows from behind: stools, backs and heads against the light of the film. They face -z here. Each head has
 * a bone of its own, everything else belongs to bone 0. Nobody sees their faces, so they have none.
 */
export function audience(s: Shape, ground: (u: number, w: number) => number) {
  const rnd = random(77);
  GUESTS.forEach(([u, w, make, paint, k], i) => {
    const coat = { color: rgb(paint), gloss: 0.6 };
    s.on(0).group({ at: [u, ground(u, w), w], turn: [0, 0.12 * (rnd() - 0.5) - u * 0.03, 0] }, () => {
      s.use(wood).drum(0.2, 0.035, 0.008, { at: [0, STOOL - 0.02, 0] }, 18);
      for (let n = 0; n < 3; n++) {
        const a = (n / 3) * TAU + i;
        s.tube([[sin(a) * 0.1, STOOL - 0.03, cos(a) * 0.1], [sin(a) * 0.21, -0.04, cos(a) * 0.21]], () => 0.016, 5);
      }
      // Hips, back, shoulders; arms rest on the knees.
      s.use(coat).loft(
        [[STOOL, 0.13 * k, 0.12 * k, 0.12 * k], [STOOL + 0.1 * k, 0.15 * k, 0.12 * k, 0.13 * k], [STOOL + 0.3 * k, 0.17 * k, 0.11 * k, 0.13 * k, 0, -0.03 * k], [STOOL + 0.42 * k, 0.16 * k, 0.09 * k, 0.1 * k, 0, -0.05 * k], [STOOL + 0.47 * k, 0.09 * k, 0.06 * k, 0.07 * k, 0, -0.055 * k]],
        {}, { segments: 18, steps: 2 },
      );
      s.use(dark).drum(0.05 * k, 0.12 * k, 0.01, { at: [0, STOOL + 0.5 * k, -0.055 * k] }, 10);
      s.use(brass).beam(0.11 * k, 0.05 * k, 0.012, 0.003, { at: [0, STOOL + 0.31 * k, 0.103 * k] });
      for (const x of sides) {
        s.use(coat).ball(0.062 * k, { at: [x * 0.19 * k, STOOL + 0.39 * k, -0.045 * k] }, 8);
        s.use(dark).tube([[x * 0.2 * k, STOOL + 0.38 * k, -0.05 * k], [x * 0.26 * k, STOOL + 0.16 * k, -0.1 * k], [x * 0.17 * k, STOOL + 0.1 * k, -0.3 * k]], () => 0.036 * k, 6);
        s.tube([[x * 0.08 * k, STOOL + 0.05 * k, -0.06 * k], [x * 0.12 * k, STOOL + 0.05 * k, -0.4 * k], [x * 0.12 * k, 0.06, -0.42 * k]], () => 0.05 * k, 6);
        s.use(coat).box(0.1 * k, 0.07, 0.2 * k, 0.03, { at: [x * 0.12 * k, 0.035, -0.46 * k] }, { n: 1 });
      }
    });
    // Head, from the neck up.
    s.on(1 + i).use(coat);
    const aerial = (x: number, h: number) => {
      s.use(steel).tube([[x, 0.3 * k, 0.03], [x + 0.02, (0.3 + h) * k, 0.05]], () => 0.007, 4);
      s.use(signal).ball(0.018, { at: [x + 0.02, (0.3 + h) * k, 0.05] }, 6);
    };
    if (make === 0) {
      s.box(0.36 * k, 0.3 * k, 0.3 * k, 0.09 * k, { at: [0, 0.18 * k, 0] }, { n: 3, taper: 0.96, belly: 0.02 });
      s.use(steel);
      for (const x of sides) s.drum(0.06 * k, 0.04 * k, 0.01, { at: [x * 0.19 * k, 0.17 * k, 0], turn: [0, 0, PI / 2] }, 14);
      aerial(0.1 * k, 0.2);
    } else if (make === 1) {
      // A dome with a band, like a kettle.
      s.lathe([[0.001, 0.02], [0.12, 0.02], [0.18, 0.05], [0.185, 0.16], [0.165, 0.26], [0.1, 0.34], [0.001, 0.36]].map(([r, y]) => [r * k, y * k] as [number, number]), {}, 24);
      s.use(brass).hoop(0.192 * k, 0.03 * k, 0.012, { at: [0, 0.13 * k, 0] }, 24);
      aerial(0, 0.16);
    } else if (make === 2) {
      // A knitted cap against the cold of the evening.
      s.box(0.35 * k, 0.27 * k, 0.3 * k, 0.1 * k, { at: [0, 0.16 * k, 0] }, { n: 3 });
      s.use({ color: rgb(i % 2 ? "#ffcf4a" : "#e4572e"), gloss: 0.04 }).box(0.38 * k, 0.17 * k, 0.33 * k, 0.12 * k, { at: [0, 0.3 * k, 0] }, { n: 3, taper: 0.7 });
      s.ball(0.045 * k, { at: [0, 0.41 * k, 0] }, 8);
    } else if (make === 3) {
      // Tall and narrow, with two ears that turn.
      s.box(0.27 * k, 0.36 * k, 0.27 * k, 0.07 * k, { at: [0, 0.21 * k, 0] }, { n: 2 });
      s.use(dark);
      for (const x of sides) s.tube([[x * 0.08 * k, 0.38 * k, 0], [x * 0.13 * k, 0.56 * k, 0.02]], (t) => mix(0.026, 0.012, t) * k, 6);
    } else {
      // The smallest of them all has a propeller.
      s.box(0.36 * k, 0.32 * k, 0.32 * k, 0.11 * k, { at: [0, 0.19 * k, 0] }, { n: 3 });
      s.use(signal).drum(0.03, 0.08, 0.008, { at: [0, 0.38 * k, 0] }, 10).beam(0.34 * k, 0.01, 0.05, 0, { at: [0, 0.38 * k + 0.05, 0], turn: [0, 0.7, 0] });
    }
  });
}

/** A paper plane, a metre from nose to tail, that looks along -z. It carries a light, so the paper glows from below. */
export function plane(s: Shape) {
  const wing = (p: V3[], hex: string, glow: number) => {
    s.use({ color: rgb(hex), gloss: 0.3, glow }).mesh(p, [0, 1, 2]);
    s.mesh([p[0], p[2], p[1]], [0, 1, 2]);
  };
  for (const x of sides) {
    const nose: V3 = [0, 0.03, -0.58], tip: V3 = [x * 0.4, 0.13, 0.42], root: V3 = [x * 0.045, 0.035, 0.46], keel: V3 = [0, -0.15, 0.38];
    wing([nose, tip, root], "#fbf3e2", 0.16);
    wing([nose, root, keel], x > 0 ? "#ffd9a0" : "#ffc987", 0.34);
  }
}
/** A string between two points that sags by its own weight. */
export const sagging = (a: V3, b: V3, sag: number, n: number): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [mix(a[0], b[0], t), mix(a[1], b[1], t) - 4 * sag * t * (1 - t), mix(a[2], b[2], t)];
  });
/** Two poles hold the far ends of the strings of lights. */
export function pole(s: Shape, [x, y, z]: V3, high: number) {
  s.use(wood).tube([[x, y - 0.2, z], [x, y + high, z]], (t) => mix(0.05, 0.036, t), 7);
  s.use(brass).ball(0.06, { at: [x, y + high + 0.03, z] }, 7);
}
