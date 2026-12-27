import { abs, atan2, cos, exp, floor, hypot, max, min, PI, random, rgb, sin, smooth, TAU, type V3 } from "./math";
import { INK } from "./robot";
import type { Shape } from "./shape";

/**
 * What stands for each project. The origin is the middle of the plinth's top, the reader looks from +x and
 * has -z on the right. Base does not move; A and B are parts that move by themselves.
 */
export enum Part { Base, A, B }
export const PARTS = 3;

/** Places a moving part: x, y, z, then yaw, pitch, roll. */
type Move = (part: Part, x: number, y: number, z: number, yaw?: number, pitch?: number, roll?: number) => void;
interface Work {
  /** Middle of what one would point at, and how far it reaches from there. */
  middle: number;
  radius: number;
  /** `fine` for the one next to you, otherwise the few big shapes that show from afar and in shadows. */
  build(s: Shape, fine: boolean): void;
  /** `stir` is 1 right after somebody has pointed at it and fades. */
  move?(part: Move, time: number, stir: number): void;
}

const iron = { color: rgb("#33363f"), gloss: 0.45 },
  dark = { color: INK.dark, gloss: 0.4 },
  brass = { color: INK.brass, gloss: 0.8 },
  steel = { color: INK.steel, gloss: 0.6 },
  shell = { color: INK.shell, gloss: 0.65 },
  signal = { color: INK.signal, gloss: 0.5 },
  green = { color: rgb("#1f9d6b"), gloss: 0.5 },
  glass = { color: INK.glass, gloss: 1 },
  sides = [-1, 1];
/** Turns a part modelled around y so that it faces the reader. */
const FACING: V3 = [0, 0, -PI / 2];

/** A soft line through points, for cables and bent rods. */
function curve(p: V3[], steps = 6): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[max(0, i - 1)], p[i], p[i + 1], p[min(p.length - 1, i + 2)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)) as V3);
    }
  }
  return [...out, p[p.length - 1]];
}
/** A bar between two points. */
function rod(s: Shape, a: V3, b: V3, w: number, h = w, bevel = 0) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    flat = hypot(d[0], d[2]);
  s.beam(w, h, hypot(...d), bevel, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], turn: [atan2(-d[1], flat), atan2(d[0], d[2]), 0] });
}
/** The head of a small colleague of the wanderer: a television that looks along -z. */
function face(s: Shape, fine: boolean, k: number) {
  s.use(shell).box(0.42 * k, 0.35 * k, 0.36 * k, 0.12 * k, {}, { taper: 0.95, belly: 0.03, n: fine ? 4 : 0 });
  s.use(glass).box(0.34 * k, 0.24 * k, 0.05 * k, 0.07 * k, { at: [0, 0, -0.165 * k] }, { n: fine ? 2 : 0 });
  if (!fine) return;
  s.use(signal).tube([[0.15 * k, 0.15 * k, 0], [0.16 * k, 0.33 * k, 0.02]], () => 0.009 * k, 4);
  s.ball(0.022 * k, { at: [0.16 * k, 0.34 * k, 0.02] }, 5);
  s.use(steel);
  for (const x of sides) s.drum(0.066 * k, 0.04 * k, 0.01 * k, { at: [x * 0.216 * k, 0, 0], turn: [0, 0, PI / 2] }, 12);
}

/** One link of a chain in the plane of its long axis z and `up`. */
function link(s: Shape, fine: boolean, at: V3, pitch: number, flat: boolean, tone: typeof brass) {
  const p: V3[] = [],
    n = fine ? 20 : 8;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU,
      z = cos(a) * 0.145 + Math.sign(cos(a)) * 0.105 * min(1, abs(cos(a)) * 6),
      v = sin(a) * 0.145;
    p.push(flat ? [v, 0, z] : [0, v, z]);
  }
  s.use(tone).tube(p, () => 0.05, fine ? 8 : 4, { at, turn: [pitch, 0, 0] });
}

/**
 * Thirteen small cubes along every edge are 2197 of them, one for every thousand downloads of the SDK by the end of 2026.
 * The layers are cut into three blocks that turn.
 */
const CELLS = 13,
  CELL = 1.52 / CELLS,
  BLOCKS = [[0, 4], [4, 9], [9, CELLS]],
  GAP = 0.018;

const WORKS: Record<string, Work> = {
  // A benchmark that times agents: a stopwatch taller than its owner
  "harness-bench-fast": {
    middle: 0.95,
    radius: 0.8,
    build(s, fine) {
      const y = 0.9;
      s.on(Part.Base).use(iron);
      // Two cheeks carry the rim, a finger's breadth below the middle of its lower half.
      for (const z of sides) {
        rod(s, [0, 0, z * 0.56], [0, 0.4, z * 0.455], 0.26, 0.11, fine ? 0.012 : 0);
        s.beam(0.42, 0.07, 0.34, fine ? 0.012 : 0, { at: [0, 0.035, z * 0.58] });
      }
      s.group({ at: [0, y, 0], turn: FACING }, () => {
        s.use(brass).drum(0.66, 0.2, 0.05, {}, fine ? 48 : 20);
        if (!fine) return;
        s.use(shell).drum(0.56, 0.216, 0.006, {}, 44);
        s.use(brass).ring(0.585, 0.034, { at: [0, 0.1, 0] }, 44, 7);
        s.use(dark);
        for (let i = 0; i < 60; i += 1) {
          const a = (i / 60) * TAU,
            long = i % 15 === 0,
            mid = i % 5 === 0,
            l = long ? 0.13 : mid ? 0.075 : 0.034;
          s.beam(long ? 0.034 : mid ? 0.022 : 0.008, 0.006, l, 0, { at: [sin(a) * (0.52 - l / 2), 0.111, cos(a) * (0.52 - l / 2)], turn: [0, a, 0] });
        }
        // The small dial that counts laps
        s.use(brass).ring(0.13, 0.008, { at: [0.2, 0.11, 0] }, 20, 5);
        s.use(dark).beam(0.012, 0.006, 0.1, 0, { at: [0.2, 0.113, -0.035], turn: [0, 0.5, 0] });
      });
      s.use(brass).drum(0.075, 0.15, 0.015, { at: [0, y + 0.71, 0] }, 14);
      s.ring(0.12, 0.024, { at: [0, y + 0.88, 0], turn: [0, 0, PI / 2] }, 20, 6);
      s.use(signal).drum(0.05, 0.1, 0.02, { at: [0, y + 0.51, -0.51], turn: [-PI / 4, 0, 0] }, 12);
      s.on(Part.A).use(signal).beam(0.012, 0.56, 0.034, 0, { at: [0, 0.17, 0] });
      if (fine) s.drum(0.05, 0.02, 0.005, { turn: FACING }, 14);
    },
    move(part, time, stir) {
      // Five clicks a second, each with a snap; a push sends the hand spinning.
      const t = time * 5,
        n = floor(t),
        tick = n + smooth(0, 0.35, t - n);
      part(Part.A, 0.122, 0.9, 0, 0, -(tick * 0.2 * TAU) / 12 - stir * stir * 11, 0);
    },
  },

  // A template for an agent you carry from project to project: he comes as a kit, with his memory and his log
  crew_template: {
    middle: 0.95,
    radius: 0.95,
    build(s, fine) {
      const bar = 0.03,
        W = 1.02,
        H = 1.84,
        rows = [0.1, 0.98, H],
        /** Everything lies in one plane. u runs to the reader's right, v upwards. */
        at = (u: number, v: number, x = 0): V3 => [x, v, -u],
        n = fine ? 7 : 4,
        line = (...p: [number, number][]) => s.use(shell).tube(p.map(([u, v]) => at(u, v)), () => bar, n),
        // The thin bridges one cuts through when the parts are taken out.
        gate = (u0: number, v0: number, u1: number, v1: number) => fine && s.use(shell).tube([at(u0, v0), at(u1, v1)], () => 0.011, 5);
      s.on(Part.Base).use(iron);
      for (const z of sides) s.beam(0.34, 0.16, 0.2, fine ? 0.014 : 0, { at: [0, 0.08, z * 0.66] });
      line([-W, rows[0]], [W, rows[0]]);
      line([-W, rows[1]], [W, rows[1]]);
      line([-W, rows[2]], [W, rows[2]]);
      for (const u of [-W, W]) line([u, rows[0]], [u, rows[2]]);
      line([-0.4, rows[0]], [-0.4, rows[1]]);
      line([0.36, rows[0]], [0.36, rows[1]]);
      if (fine) for (const u of [-W, W]) for (const v of rows) s.ball(bar * 1.35, { at: at(u, v) }, 6);
      const part = (u: number, v: number, fn: () => void) => s.group({ at: at(u, v), turn: [0, -PI / 2, 0] }, fn),
        flat = (w: number, h: number, d: number, r: number, k: number) => s.box(w, h, d, r, {}, { taper: k, n: fine ? 3 : 0 });
      // Upper row: head, trunk, and the pack with his memory in it
      part(-0.6, 1.4, () => face(s, fine, 1.18));
      gate(-W, 1.4, -0.86, 1.4), gate(-0.6, 1.2, -0.6, rows[1]);
      part(0.06, 1.42, () => {
        s.use(shell), flat(0.44, 0.52, 0.24, 0.11, 1.14);
        if (!fine) return;
        s.use(dark).beam(0.2, 0.13, 0.012, 0.01, { at: [0, 0.06, -0.122] });
        s.use({ color: INK.light, glow: 0.8 });
        for (const x of [-0.05, 0, 0.05]) s.drum(0.012, 0.01, 0.002, { at: [x, 0.06, -0.13], turn: [PI / 2, 0, 0] }, 8);
      });
      gate(0.06, 1.15, 0.06, rows[1]), gate(0.06, 1.68, 0.06, H), gate(-0.17, 1.46, -0.36, 1.46);
      part(0.66, 1.4, () => {
        s.use(signal), flat(0.42, 0.5, 0.2, 0.09, 0.94);
        if (!fine) return;
        s.use({ color: rgb("#c8330f"), gloss: 0.4 }).box(0.3, 0.17, 0.06, 0.03, { at: [0, -0.1, -0.1] }, { n: 2 });
        for (const x of sides) s.use(dark).beam(0.034, 0.5, 0.012, 0, { at: [x * 0.15, 0, -0.102], turn: [0, 0, 0] });
      });
      gate(0.66, 1.14, 0.66, rows[1]), gate(0.88, 1.4, W, 1.4);
      // Lower row: arms, legs, and the log of what he has done
      const limb = (u: number, top: number, r0: number, r1: number, long: number, foot: boolean) =>
        part(u, top, () => {
          s.use(shell).limb(r0, r1, long, {}, fine ? 3 : 1, fine ? 12 : 6);
          s.use(dark).ball(r1 * 1.12, { at: [0, -long, 0] }, fine ? 6 : 3);
          s.use(shell).limb(r0 * 0.92, r1 * 0.86, long * 0.86, { at: [0, -long, 0] }, fine ? 3 : 1, fine ? 12 : 6);
          if (foot) s.box(0.12, 0.08, 0.2, 0.03, { at: [0, -long * 1.92, -0.03] }, { n: fine ? 2 : 0 });
          else s.box(0.09, 0.11, 0.07, 0.03, { at: [0, -long * 1.96, 0] }, { n: fine ? 2 : 0 });
        });
      for (const [u, k] of [[-0.86, 1], [-0.58, -1]]) limb(u, 0.8, 0.062, 0.05, 0.27, false), gate(u, 0.86, u, rows[1]), gate(u + k * 0.05, 0.46, u - k * 0.14, 0.46);
      for (const u of [-0.17, 0.14]) limb(u, 0.82, 0.08, 0.062, 0.3, true), gate(u, 0.88, u, rows[1]), gate(u, 0.2, u, rows[0]);
      part(0.69, 0.55, () => {
        s.use(brass).beam(0.46, 0.6, 0.034, 0.01);
        s.use({ color: rgb("#f4efe4"), gloss: 0.12 }).beam(0.39, 0.5, 0.012, 0, { at: [0, -0.02, -0.02] });
        if (!fine) return;
        s.use(steel).beam(0.16, 0.05, 0.03, 0.008, { at: [0, 0.27, -0.025] });
        for (let i = 0; i < 6; i++) {
          s.use(i < 4 ? signal : steel).beam(0.03, 0.03, 0.006, 0, { at: [-0.14, 0.16 - i * 0.072, -0.028] });
          s.use(dark).beam(0.18 + 0.05 * sin(i * 5), 0.014, 0.004, 0, { at: [0.02, 0.16 - i * 0.072, -0.028] });
        }
      });
      gate(0.69, 0.86, 0.69, rows[1]), gate(0.69, 0.25, 0.69, rows[0]), gate(0.92, 0.55, W, 0.55);
      // His eyes are the only thing in the kit that is awake.
      s.on(Part.A).use({ color: rgb("#8fe3ff"), glow: 1 });
      for (const z of sides) s.beam(0.016, 0.1, 0.044, 0.012, { at: [0.228, 1.407, 0.6 + z * 0.084] });
    },
    move(part, time, stir) {
      // To blink, they slip behind the glass.
      const shut = (time * 0.29) % 1 < 0.035 || (time * 0.29 + 0.06) % 1 < 0.03 || (stir > 0 && sin(stir * 40) > 0.6);
      part(Part.A, shut ? -0.05 : 0, 0, 0);
    },
  },

  // The SDK with its downloads, a small cube for every thousand
  gigachat: {
    middle: 0.95,
    radius: 1,
    build(s, fine) {
      const side = CELL * CELLS,
        last = CELLS - 1,
        rnd = random(1_000_000),
        // Scarlet below, saffron, then nearly white: the colours of the sails.
        dye = ["#d92b1f", "#ef4a1d", "#fa7c2a", "#ffb14a", "#ffdda8", "#fff2de"].map(rgb);
      s.on(Part.Base).use(iron).drum(0.5, 0.06, 0.012, { at: [0, 0.03, 0] }, fine ? 32 : 12).drum(0.2, 0.05, 0, { at: [0, 0.085, 0] }, fine ? 20 : 8);
      BLOCKS.forEach(([from, to], k) => {
        s.on([Part.Base, Part.A, Part.B][k]);
        const y = 0.11 + from * CELL + k * GAP - (k ? (0.11 + from * CELL + k * GAP) : 0), // moving blocks have their origin at their foot
          high = (to - from) * CELL;
        if (!fine) {
          s.use({ color: dye[k * 2 + (k < 2 ? 1 : 0)], gloss: 0.3 }).beam(side, high, side, 0, { at: [0, y + high / 2, 0] });
          return;
        }
        s.use(dark).beam(side - 0.05, high - 0.012, side - 0.05, 0, { at: [0, y + high / 2, 0] });
        for (let j = from; j < to; j++)
          for (let a = 0; a <= last; a++)
            for (let b = 0; b <= last; b++) {
              // Only what can be seen is there.
              if (a > 0 && a < last && b > 0 && b < last && j < to - 1 && j > from) continue;
              const t = (j + rnd() * 3.4 - 1.7) / CELLS,
                q = max(0, min(0.999, t)) * (dye.length - 1);
              s.use({ color: dye[floor(q + rnd())], gloss: 0.45 });
              s.beam(CELL - 0.01, CELL - 0.01, CELL - 0.01, 0, { at: [(a - last / 2) * CELL, y + (j - from + 0.5) * CELL, (b - last / 2) * CELL] });
            }
      });
    },
    move(part, time, stir) {
      // Like a puzzle somebody is solving: a quarter turn, a rest, the next block.
      const turn = (t: number, every: number) => {
          const n = floor(t / every),
            q = min(1, (t - n * every) / 1.5);
          return (n + q * q * (3 - 2 * q)) * (PI / 2);
        },
        y = (k: number) => 0.11 + BLOCKS[k][0] * CELL + k * GAP,
        extra = PI * (1 - (1 - stir) ** 3);
      part(Part.A, 0, y(1), 0, -turn(time + 3.1, 6.2));
      part(Part.B, 0, y(2), 0, turn(time, 6.2) - extra);
    },
  },

  // GigaChain: a chain to moor a ship with, slung between two trestles of steel
  GigaChain: {
    middle: 0.95,
    radius: 1,
    build(s, fine) {
      const top = 1.62,
        bevel = fine ? 0.012 : 0;
      s.on(Part.Base).use(iron);
      for (const z of sides) {
        for (const x of sides) {
          rod(s, [x * 0.42, 0, z * 1.12], [x * 0.05, top + 0.08, z * 1.02], 0.075, 0.1, bevel);
          s.beam(0.2, 0.03, 0.22, 0, { at: [x * 0.43, 0.015, z * 1.12] });
        }
        s.beam(0.07, 0.08, 0.5, bevel, { at: [0, 0.62, z * 1.08], turn: [0, PI / 2, 0] });
        s.use(brass).drum(0.07, 0.24, 0.014, { at: [0, top, z * 1.02], turn: [0, 0, PI / 2] }, 14).use(iron);
      }
      // The chain hangs from the two pins and swings about the line between them.
      s.on(Part.A);
      const tones = [steel, brass, steel, signal, steel, brass, steel, shell, steel],
        n = tones.length,
        a = 0.62, // catenary: the smaller, the deeper
        half = 1.02,
        cosh = (v: number) => (exp(v) + exp(-v)) / 2,
        sinh = (v: number) => (exp(v) - exp(-v)) / 2,
        // Links are spaced evenly along the curve, not along the ground.
        total = 2 * a * sinh(half / a),
        curve = (l: number): V3 => {
          const z = a * Math.asinh((l * total - total / 2) / a);
          return [0, a * (cosh(z / a) - cosh(half / a)), z];
        };
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          p = curve(t - 0.02), q = curve(t + 0.02);
        link(s, fine, curve(t), atan2(-(q[1] - p[1]), q[2] - p[2]), i % 2 === 1, tones[i]);
      }
    },
    move(part, time, stir) {
      part(Part.A, 0, 1.62, 0, 0, 0, (0.025 + 0.2 * stir) * sin(time * 4.9) * (0.7 + 0.3 * sin(time * 0.37)));
    },
  },

  // gpt2giga: one kind of plug goes in, another comes out
  gpt2giga: {
    middle: 0.8,
    radius: 0.95,
    build(s, fine) {
      s.on(Part.Base).use(iron);
      for (const z of [-0.3, 0.3]) s.beam(0.1, 0.13, 0.72, fine ? 0.014 : 0, { at: [0, 0.065, z], turn: [0, PI / 2, 0] });
      s.use(shell).box(0.7, 0.7, 0.98, 0.13, { at: [0, 0.48, 0] }, { n: fine ? 4 : 0 });
      // The way out: a pair of flat pins
      s.use(dark).drum(0.26, 0.1, 0.03, { at: [0, 0.54, -0.5], turn: [PI / 2, 0, 0] }, fine ? 26 : 10);
      s.use(brass);
      for (const y of sides) s.beam(0.17, 0.055, 0.36, fine ? 0.012 : 0, { at: [0, 0.54 + y * 0.105, -0.71] });
      // The way in: a round green plug with its cable coiled on the stone
      s.use(green).drum(0.22, 0.26, 0.05, { at: [0, 0.54, 0.6], turn: [PI / 2, 0, 0] }, fine ? 24 : 10);
      s.tube(curve([[0, 0.54, 0.7], [0.02, 0.52, 0.86], [0.1, 0.36, 1.0], [0.26, 0.1, 1.0], [0.4, 0.045, 0.86], [0.46, 0.04, 0.62], [0.36, 0.04, 0.44], [0.44, 0.04, 0.22], [0.54, 0.04, 0.02]], fine ? 5 : 2), () => 0.036, fine ? 8 : 4);
      if (fine) {
        s.use(dark).beam(0.71, 0.03, 1.0, 0, { at: [0, 0.28, 0] });
        // On the side: what it does, in one sign
        s.use(signal).beam(0.012, 0.08, 0.36, 0, { at: [0.354, 0.56, 0.05] });
        s.slab([[-0.14, -0.13], [0.06, 0], [-0.14, 0.13]], 0.012, 0, { at: [0.354, 0.56, -0.19], turn: [0, PI / 2, 0] });
        s.use({ color: rgb("#8dffcf"), glow: 0.9 }).drum(0.035, 0.02, 0.006, { at: [0.35, 0.72, 0.34], turn: FACING }, 10);
        s.use({ color: INK.light, glow: 0.9 }).drum(0.035, 0.02, 0.006, { at: [0.35, 0.72, -0.36], turn: FACING }, 10);
      }
      // A mast on the lid carries the axle of the turning arrows.
      s.use(dark).drum(0.1, 0.05, 0.012, { at: [0, 0.85, 0] }, 14);
      s.use(steel).drum(0.028, 0.42, 0.004, { at: [0, 1.06, 0] }, 10);
      s.drum(0.026, 0.16, 0.004, { at: [0.05, 1.26, 0], turn: FACING }, 10);
      s.on(Part.A).use(brass).drum(0.06, 0.06, 0.01, { turn: FACING }, 14);
      for (const k of sides) {
        s.use(k > 0 ? signal : green);
        const from = k > 0 ? 0 : PI,
          R = 0.29;
        s.tube(Array.from({ length: 11 }, (_, i) => { const a = from + (i / 10) * 2.35; return [0, cos(a) * R, -sin(a) * R] as V3; }), () => 0.032, fine ? 8 : 4);
        const a = from + 2.35 + 0.12;
        s.slab([[-0.09, -0.075], [0.09, 0], [-0.09, 0.075]], 0.055, 0, { at: [0, cos(a) * R, -sin(a) * R], turn: [-a - 0.1, PI / 2, 0] });
        s.use(steel);
        rod(s, [0, cos(from + 1.2) * 0.05, -sin(from + 1.2) * 0.05], [0, cos(from + 1.2) * (R - 0.01), -sin(from + 1.2) * (R - 0.01)], 0.018);
      }
    },
    move(part, time, stir) {
      part(Part.A, 0.14, 1.26, 0, 0, -time * 1.1 - 7 * (1 - (1 - stir) ** 3), 0);
    },
  },

  // LangChain's parrot in a link of its chain
  "langchain-gigachat": {
    middle: 1.05,
    radius: 0.7,
    build(s, fine) {
      const y = 1.08;
      s.on(Part.Base).use(iron).drum(0.36, 0.05, 0.012, { at: [0, 0.025, 0] }, fine ? 32 : 12).drum(0.12, 0.05, 0.012, { at: [0, 0.07, 0] }, fine ? 18 : 8);
      s.use(brass).drum(0.036, 0.54, 0.008, { at: [0, 0.34, 0] }, 12);
      s.use(steel).ring(0.46, 0.056, { at: [0, y, 0], turn: [0, 0, PI / 2] }, fine ? 40 : 18, fine ? 9 : 5);
      s.use(brass).drum(0.078, 0.1, 0.02, { at: [0, y - 0.46, 0] }, 14);
      const coat = { color: rgb("#33b060"), gloss: 0.5 },
        leaf = { color: rgb("#1c8a5c"), gloss: 0.5 },
        slice = (v: number, z: number, w: number, d: number) => ({ at: [0, v, z] as V3, a: [w, 0, 0] as V3, b: [0, 0, d] as V3 });
      // The body leans back over the tail; the origin is where the feet grip the ring.
      s.on(Part.A).use(coat).hull([slice(0.02, 0.05, 0.06, 0.07), slice(0.1, 0.02, 0.13, 0.13), slice(0.24, -0.015, 0.15, 0.145), slice(0.37, -0.03, 0.115, 0.11), slice(0.44, -0.03, 0.08, 0.08)], fine ? 14 : 8);
      if (fine) {
        s.use({ color: rgb("#f3c64a"), gloss: 0.4 }).hull([slice(0.07, -0.085, 0.06, 0.03), slice(0.2, -0.13, 0.095, 0.05), slice(0.33, -0.115, 0.07, 0.04), slice(0.4, -0.08, 0.04, 0.03)], 10);
        s.use(dark);
        for (const x of sides) for (const k of sides) s.limb(0.012, 0.009, 0.06, { at: [x * 0.06, 0.02, -0.01 + k * 0.012], turn: [k * 0.9, 0, 0] }, 1, 5);
      }
      for (const x of sides) {
        s.use(leaf).ball(0.12, { at: [x * 0.14, 0.22, 0.035] }, fine ? 7 : 4, [0.3, 1.4, 0.8]);
        if (fine) s.use(signal).ball(0.07, { at: [x * 0.158, 0.3, 0.02] }, 5, [0.3, 1, 0.9]);
      }
      s.use(leaf).beam(0.11, 0.02, 0.42, 0, { at: [0, -0.12, 0.17], turn: [-1.15, 0, 0] });
      s.use(signal).beam(0.05, 0.024, 0.5, 0, { at: [0, -0.14, 0.185], turn: [-1.15, 0, 0] });
      // The head has its own bone, so it can cock.
      s.on(Part.B).use(coat).ball(0.115, { at: [0, 0.06, 0] }, fine ? 8 : 4, [1, 1, 1.08]);
      s.use(glass).box(0.185, 0.085, 0.06, 0.028, { at: [0, 0.085, -0.085] }, { n: fine ? 2 : 0 });
      s.use({ color: rgb("#ffd9a0"), glow: 1 });
      for (const x of sides) s.beam(0.022, 0.044, 0.01, 0.007, { at: [x * 0.042, 0.086, -0.116] });
      s.use({ color: rgb("#efab3c"), gloss: 0.5 }).tube([[0, 0.035, -0.09], [0, 0.02, -0.165], [0, -0.03, -0.185]], (t) => 0.045 - 0.036 * t, fine ? 7 : 4);
      s.use(signal);
      for (const k of [-1, 0, 1]) s.tube([[0, 0.15, 0.02], [k * 0.02, 0.23, 0.04 + k * 0.01], [k * 0.05, 0.27, 0.1]], (t) => 0.02 - 0.016 * t, 4);
    },
    move(part, time, stir) {
      // He keeps his balance in the wind and looks at you first with one eye, then with the other.
      const flap = stir * sin(time * 24) * 0.12,
        y = 1.08 - 0.404 + stir * 0.05 * abs(sin(time * 11)),
        turn = -0.95 + 0.2 * sin(time * 0.5),
        pit = 0.1 * sin(time * 2.1) + flap;
      part(Part.A, 0, y, 0, turn, pit, 0.06 * sin(time * 1.4));
      const cock = 0.35 * smooth(-0.3, 0.3, sin(time * 0.6)) - 0.17;
      part(Part.B, -sin(turn) * -0.03, y + 0.43, -0.03 * cos(turn), turn - 0.45 + 0.35 * sin(time * 0.9), 0.05 + 0.08 * sin(time * 3.1) * (1 + stir * 3), cock);
    },
  },

  // The Telegram support bot: a paper plane on a bent rod, turning into the wind like a weather vane
  gigachain_telegram_bot: {
    middle: 1.35,
    radius: 1,
    build(s, fine) {
      s.on(Part.Base).use(iron).drum(0.34, 0.05, 0.012, { at: [0, 0.025, 0.5] }, fine ? 30 : 12);
      s.use(steel).tube(curve([[0, 0.02, 0.5], [0, 0.42, 0.5], [0, 0.8, 0.38], [0, 1.08, 0.15], [0, 1.26, 0]], fine ? 6 : 2), (t) => 0.04 - 0.014 * t, fine ? 10 : 5);
      s.use(brass).drum(0.036, 0.05, 0.01, { at: [0, 1.26, 0] }, 12);
      s.on(Part.A);
      const wing = (p: V3[], hex: string) => {
        s.use({ color: rgb(hex), gloss: 0.3 }).mesh(p, [0, 1, 2]);
        s.mesh([p[0], p[2], p[1]], [0, 1, 2]);
      };
      for (const x of sides) {
        const nose: V3 = [0, 0.04, -1.12], tip: V3 = [x * 0.77, 0.22, 0.81], root: V3 = [x * 0.082, 0.055, 0.88], keel: V3 = [0, -0.28, 0.72];
        wing([nose, tip, root], "#fbfaf6");
        wing([nose, root, keel], x > 0 ? "#45b1f0" : "#2b8fd0");
        if (fine) wing([[x * 0.012, 0.047, -1.08], [x * 0.17, 0.092, 0.22], [x * 0.055, 0.056, 0.22]], "#dfe9f2");
      }
    },
    move(part, time, stir) {
      const gust = 0.6 * sin(time * 0.5) + 0.3 * sin(time * 1.3 + 1),
        shake = stir * sin(time * 9);
      part(Part.A, 0, 1.425, 0, -0.18 + 0.32 * gust + 0.5 * shake, 0.26 + 0.05 * sin(time * 1.7) + 0.1 * shake, 0.1 * sin(time * 0.9) - 0.14 * gust);
    },
  },

};
/** A project without a work of its own gets the cube. */
export const work = (name: string) => WORKS[name] ?? WORKS.gigachat;
