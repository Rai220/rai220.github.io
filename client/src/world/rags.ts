import { abs, clamp, cos, floor, hypot, max, min, mix, PI, random, sin } from "./math";
import outlines from "./word.json";

export type Cut = keyof typeof outlines;
type Font = Record<string, [advance: number, ...loops: number[][]]>;

/** How the letters lie between the masts and the reader. */
export interface Spread {
  cut: Cut;
  /** Metres from one letter to the next. */
  gap: number;
  /** Lowest and highest edge of the cloth above the ground. */
  foot: number;
  head: number;
  /** Metres per unit of letter width (one unit is the height of a capital). */
  width: number;
  /** Slant of the letters, metres ahead per metre of cloth, and how much more the outer ones lean inwards. */
  lean: number;
  toe: number;
}

/** Texels of the atlas per letter, across and down, with a margin on every side. */
const CELL = 96,
  TALL = 72,
  PAD = 8,
  UNIT = TALL - PAD * 2; // texels per cap height
/** Distances from half black to white, in cap heights. */
export const RANGE = PAD / UNIT;
/** How deep the masts stand in their stone: height of their lower end above the sand. */
const SOCKET = 0.2;
/** Overlap of neighbouring rags across and down, as fractions of a letter. */
const SIDE = 0.07,
  LEVEL = 0.1;

/** Signed distance to the outline of every letter, side by side in one small picture. One letter per bite. */
export function* atlas(word: string, cut: Cut) {
  const w = CELL * word.length,
    data = new Uint8Array(w * TALL),
    far = new Float32Array(CELL * TALL),
    font = outlines[cut] as unknown as Font;
  for (const [n, char] of [...word].entries()) {
    const [advance, ...loops] = font[char],
      left = (CELL - (advance / 1000) * UNIT) / 2,
      cross: number[][] = Array.from({ length: TALL }, () => []);
    far.fill(PAD);
    for (const loop of loops)
      for (let i = 0; i < loop.length; i += 2) {
        const j = (i + 2) % loop.length,
          ax = left + (loop[i] / 1000) * UNIT, ay = PAD + (loop[i + 1] / 1000) * UNIT,
          bx = left + (loop[j] / 1000) * UNIT, by = PAD + (loop[j + 1] / 1000) * UNIT,
          dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
        for (let y = max(0, floor(min(ay, by) - PAD)); y < min(TALL, max(ay, by) + PAD); y++)
          for (let x = max(0, floor(min(ax, bx) - PAD)); x < min(CELL, max(ax, bx) + PAD); x++) {
            const px = x + 0.5 - ax, py = y + 0.5 - ay, t = clamp((px * dx + py * dy) / l), o = y * CELL + x;
            far[o] = min(far[o], hypot(px - dx * t, py - dy * t));
          }
        for (let y = 0; y < TALL; y++) {
          const v = y + 0.5;
          if (ay > v !== by > v) cross[y].push(ax + ((v - ay) / dy) * dx);
        }
      }
    for (let y = 0; y < TALL; y++)
      for (let x = 0; x < CELL; x++) {
        const inside = cross[y].filter((c) => c < x + 0.5).length & 1;
        data[y * w + n * CELL + x] = Math.round(clamp(0.5 + ((inside ? 0.5 : -0.5) * far[y * CELL + x]) / PAD) * 255);
      }
    yield;
  }
  return { data, width: w, height: TALL };
}

/**
 * How far the masts of a pair lean at the head, in metres: towards the sun (+) or the reader (-).
 * The first one is tall and flies the lowest and the highest rag, the second flies the one between.
 * As they lean apart, the rows of a letter change places for anyone but the sun.
 */
const LEANS = [
  [3.5, -1.5],
  [-1.4, 3.6],
  [2.6, -0.9],
  [-1.7, 2.7],
  [3.2, 0.4],
  [-0.8, 3.3],
  [2.9, -1.7],
];

/** All masts and flags as one mesh: twelve floats per vertex (see the vertex shader). */
export interface Rig {
  vertices: number[];
  cloth: number[];
  poles: number[];
  /** Spars and stays, too thin to throw a shadow this far. */
  lines: number[];
}

/** Cuts the flags for a word. */
export function rags(word: string, s: Spread, picture: Uint8Array): Rig {
  const count = word.length,
    font = outlines[s.cut] as unknown as Font,
    vertices: number[] = [],
    cloth: number[] = [],
    poles: number[] = [],
    lines: number[] = [],
    rnd = random(9127);
  let letter = 0;
  const vertex = (...v: number[]) => vertices.push(...v) / 12 - 1;
  /** A round stick between two points given as ahead, up, across, towards the sun. */
  const stick = (into: number[], a: number[], b: number[], r0: number, r1: number, sides: number, steps = 1, spar?: number) => {
    const at = vertices.length / 12;
    for (let i = 0; i <= steps; i++)
      for (let k = 0; k < sides; k++) {
        const t = i / steps, q = (k / sides) * PI * 2;
        vertex(...a.map((v, j) => mix(v, b[j], t)), spar ?? 0, 0, letter, spar === undefined ? 1 : 2, cos(q), sin(q), mix(r0, r1, t), 0);
      }
    for (let i = 0; i < steps; i++)
      for (let k = 0; k < sides; k++) {
        const o = at + i * sides, j = (k + 1) % sides;
        into.push(o + k, o + j, o + sides + j, o + k, o + sides + j, o + sides + k);
      }
  };

  const total = [...word].reduce((sum, c) => sum + font[c][0], 0) / 1000,
    space = s.gap - (total * s.width) / count;
  let left = (-s.gap * count) / 2;
  [...word].forEach((char, n) => {
    letter = n;
    const advance = font[char][0] / 1000,
      size = advance * s.width,
      place = n + 0.5 - count / 2,
      centre = left + space / 2 + size / 2 - place * s.gap,
      tall = s.head - s.foot,
      // Letters at the ends lean inwards, against the spread of the perspective.
      lean = s.lean - place * s.toe,
      height = (v: number) => s.head - v * tall,
      ahead = (u: number, v: number) => centre + (u - 0.5) * size + (height(v) - (s.foot + s.head) / 2) * lean,
      cell = (u: number) => 0.5 + ((u - 0.5) * advance * UNIT) / CELL,
      ink = (u: number, v: number) => picture[clamp(floor(PAD + v * UNIT), 0, TALL - 1) * CELL * count + n * CELL + clamp(floor(cell(u) * CELL), 0, CELL - 1)] > 150;
    left += space + size;

    const columns = s.cut === "tall" ? 2 : advance > 1.3 ? 4 : 3,
      cuts = Array.from({ length: columns + 1 }, (_, c) => {
        const inner = c > 0 && c < columns, u = c / columns + (inner ? (rnd() - 0.5) * 0.12 : 0), tilt = inner ? (rnd() - 0.5) * 0.34 : 0;
        return (v: number) => u + tilt * (v - 0.5);
      });
    for (let c = 0; c < columns; c++) {
      const slope = (rnd() - 0.5) * 0.6,
        levels = [-1, 0.33 + (rnd() - 0.5) * 0.12, 0.67 + (rnd() - 0.5) * 0.12, 2],
        seam = (r: number, u: number) => levels[r] + slope * (u - (c + 0.5) / columns),
        leans = LEANS[(n * 3 + c) % LEANS.length],
        masts: { top: number[]; base: number[] }[] = [];
      // Row 0 is the foot of the letter and hangs highest.
      for (let row = 0; row < 3; row++) {
        const inside = (u: number, v: number) => u > cuts[c](v) && u < cuts[c + 1](v) && v > seam(row, u) && v < seam(row + 1, u) && ink(u, v);
        // The rag is tied to its pole where its upper edge has most cloth to hold on to.
        let head = -1, grip = (c + 0.5) / columns;
        for (let v = 0; v < 1 && head < 0; v += 0.04) {
          let run = 0, best = 0;
          for (let u = 0; u <= 1; u += 0.02) {
            run = inside(u, v) ? run + 1 : 0;
            if (run > best) {
              best = run;
              grip = u - run * 0.01;
            }
          }
          if (best > 3) head = v;
        }
        if (head < 0) continue;
        let mast = masts[row & 1];
        if (!mast) {
          const x = ahead(grip, head),
            tip = height(head) + 0.2,
            away = leans[row & 1],
            // They rise from one narrow stone and spread as they climb.
            root = clamp(x * 0.42, -1.6, 1.6);
          mast = masts[row & 1] = {
            top: [x, tip, 0, away],
            base: [root + (row & 1 ? 0.09 : -0.09), SOCKET, away > 0 ? -0.1 : 0.1, 0],
          };
          stick(poles, mast.base, mast.top, 0.046, 0.02, 6, 2);
          if (abs(away) > 1) stick(lines, mast.top, [-Math.sign(root) * 1.7, SOCKET + 0.12, 0, 0], 0.009, 0.009, 3);
        }
        const { top, base } = mast,
          at = (h: number, i: number) => mix(base[i], top[i], clamp((h - base[1]) / (top[1] - base[1]))),
          hold = height(head),
          reach = clamp(ahead(grip, head) - at(hold, 0), -7, 7),
          tied = Math.round((reach + 8) * 100) + rnd() * 0.98,
          nx = 6, ny = 3, ids: number[] = [];
        // Where the pole does not pass behind the rag, a spar carries it; it draws in together with the cloth.
        if (abs(reach) > 0.3) stick(lines, [at(hold, 0), hold, at(hold, 2), at(hold, 3)], [at(hold, 0) + reach + Math.sign(reach) * 0.35, hold + 0.04, at(hold, 2), at(hold, 3)], 0.02, 0.012, 4, 1, at(hold, 0));
        for (let j = 0; j <= ny; j++)
          for (let i = 0; i <= nx; i++) {
            const u1 = i / nx, um = mix(cuts[c](0.5), cuts[c + 1](0.5), u1),
              v = mix(max(-0.03, seam(row, um) - LEVEL), min(1.03, seam(row + 1, um) + LEVEL), j / ny),
              a = cuts[c](v) - (c ? SIDE : 0.03), b = cuts[c + 1](v) + (c < columns - 1 ? SIDE : 0.03),
              u = mix(a, b, u1), h = height(v);
            // Metres to the nearest tear. The outer edges are the letter's own and have none.
            const tear = min(c ? (u - a) * size : 9, c < columns - 1 ? (b - u) * size : 9, (v - seam(row, u) + LEVEL) * tall * 2, (seam(row + 1, u) + LEVEL - v) * tall * 2);
            ids.push(vertex(ahead(u, v), h, at(h, 2), at(h, 3), at(h, 0), tied, letter, 0, (n + cell(u)) / count, (PAD + v * UNIT) / TALL, tear, clamp((v - head) * 2.6)));
          }
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            const o = j * (nx + 1) + i;
            cloth.push(ids[o], ids[o + 1], ids[o + nx + 2], ids[o], ids[o + nx + 2], ids[o + nx + 1]);
          }
      }
    }
  });
  return { vertices, cloth, poles, lines };
}
