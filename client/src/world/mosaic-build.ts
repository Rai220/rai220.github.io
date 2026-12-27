import { Decoder } from "./codec";
import { clamp, cos, floor, hypot, max, min, PI, random, sin, sqrt } from "./math";
import { MAP, transfer, UNIT } from "./mosaic-format";
import { isGold, PANEL, RECESS, SMALT, SMALTS, within, type Smalt } from "./wall";

/** Tiles per row of the data texture, and texels per tile. */
export const ROW = 128,
  TEXELS = 3;
/** Corner offsets are stored in bytes of this many metres. */
export const CORNER = 1 / 400;

/** Everything the scene needs to know about the tiles. Coordinates are those of wall.ts. */
export interface Stock {
  count: number;
  /**
   * Texture of integers, three texels per tile. 0: seat u v w and delay of the picture wave (floats).
   * 1: corners, corners, lean + light + chance, colour + kind (bytes). 2: place in the heap u v w, chance (floats).
   */
  tiles: Int32Array;
  /** RGBA map of the bed: normal u v, light, height. */
  bed: Uint8Array;
  /** When a tile leaves its heap, 0..1 of the whole assembly; 2 means never. */
  order: Float32Array;
  /** 1 / seconds in the air. */
  pace: Float32Array;
  delay: Float32Array;
  /** Height of the edge of the finished part at 0, 1/32 ... 1 of the assembly. */
  edge: Float32Array;
}

/** Glass is delivered sorted: one heap per family of colour, u and w on the sand. */
const HEAPS: { glass: [first: Smalt, last: Smalt][]; at: [number, number] }[] = [
  { glass: [["ink", "ice"]], at: [1.2, 4.3] },
  { glass: [["petrol", "foam"]], at: [9.3, 3.9] },
  { glass: [["maroon", "orange"]], at: [-4.4, 4.5] },
  { glass: [["amber", "lemon"], ["gilt", "bronze"]], at: [-8.9, 4] },
  { glass: [["bone", "steel"]], at: [5.7, 4.5] },
];
/** Height above radius of a heap of loose glass. */
const REPOSE = 0.62,
  THICK = 0.05;

export function build(bytes: Uint8Array): Stock {
  const plan = transfer(new Decoder(bytes)),
    n = plan.smalt.length,
    rnd = random(20261226),
    bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.87;

  // The bed: height in metres, smoothed over one sample, and its slope.
  const { w: W, h: H } = MAP,
    high = new Float32Array(W * H),
    bed = new Uint8Array(W * H * 4),
    raw = (i: number, j: number) => plan.relief[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)] / 100;
  for (let j = 0, p = 0; j < H; j++)
    for (let i = 0; i < W; i++, p++) high[p] = (raw(i, j) * 4 + raw(i - 1, j) + raw(i + 1, j) + raw(i, j - 1) + raw(i, j + 1)) / 8;
  const slope = (p: number, step: number, edge: boolean) => (edge ? 0 : (high[p - step] - high[p + step]) / (2 * MAP.cell));
  for (let j = 0, p = 0; j < H; j++)
    for (let i = 0; i < W; i++, p++) {
      const x = slope(p, 1, !i || i === W - 1),
        y = slope(p, W, !j || j === H - 1),
        l = hypot(x, y, 1);
      bed.set([(x / l) * 127 + 128, (y / l) * 127 + 128, plan.light[p] * 17, clamp(high[p] / 1.2) * 255], p * 4);
    }
  const sample = (u: number, v: number, get: (p: number) => number) => {
    const x = clamp((u - MAP.left) / MAP.cell - 0.5, 0, W - 1.01),
      y = clamp((v - MAP.foot) / MAP.cell - 0.5, 0, H - 1.01),
      p = floor(y) * W + floor(x),
      a = x % 1,
      b = y % 1;
    return (get(p) * (1 - a) + get(p + 1) * a) * (1 - b) + (get(p + W) * (1 - a) + get(p + W + 1) * a) * b;
  };

  // Seats, shapes and colours.
  const tiles = new Int32Array(Math.ceil(n / ROW) * ROW * TEXELS * 4),
    floats = new Float32Array(tiles.buffer),
    bytes_ = new Int8Array(tiles.buffer),
    unsigned = new Uint8Array(tiles.buffer),
    delay = new Float32Array(n),
    us = new Float32Array(n),
    vs = new Float32Array(n),
    glass = SMALTS.map((k) => [1, 3, 5].map((i) => parseInt(SMALT[k].slice(i, i + 2), 16) / 255));
  for (let i = 0; i < n; i++) {
    const c = plan.corners.subarray(i * 8, i * 8 + 8),
      u = (c[0] + c[2] + c[4] + c[6]) / 4 / UNIT + MAP.left,
      v = (c[1] + c[3] + c[5] + c[7]) / 4 / UNIT + MAP.foot,
      o = i * TEXELS * 4,
      b = o * 4 + 16,
      gold = isGold(plan.smalt[i]),
      picture = within(PANEL, u, v),
      // No two tiles are pressed in alike. Gold is set loosest, so that some of it always finds a lamp.
      lean = gold ? 0.115 : 0.075;
    us[i] = u;
    vs[i] = v;
    // Pictures spread from the side where the list is.
    delay[i] = picture ? 0.036 * (hypot(u - PANEL.u0 + 1.5, (v - 8) * 0.8) - 1.5) + 0.06 * rnd() : 1e6;
    floats.set([u, v, sample(u, v, (p) => high[p]) - RECESS + rnd() * 0.012, delay[i]], o);
    for (let k = 0; k < 4; k++) {
      bytes_[b + k * 2] = clamp((c[k * 2] / UNIT + MAP.left - u) / CORNER, -127, 127);
      bytes_[b + k * 2 + 1] = clamp((c[k * 2 + 1] / UNIT + MAP.foot - v) / CORNER, -127, 127);
    }
    const x = clamp(sample(u, v, (p) => bed[p * 4]) / 127 - 1.008, -0.75, 0.75) + bell() * lean,
      y = clamp(sample(u, v, (p) => bed[p * 4 + 1]) / 127 - 1.008, -0.75, 0.75) + bell() * lean,
      l = max(1, hypot(x, y) / 0.85);
    bytes_[b + 8] = (x / l) * 127;
    bytes_[b + 9] = (y / l) * 127;
    unsigned[b + 10] = sample(u, v, (p) => bed[p * 4 + 2]);
    unsigned[b + 11] = rnd() * 255;
    // Colours are stored as square roots of light: more precision in the darks.
    const tint = 1 + bell() * (gold ? 0.05 : 0.09),
      warm = gold ? 0 : bell() * 0.03;
    glass[plan.smalt[i]].forEach((g, k) => (unsigned[b + 12 + k] = 255 * clamp(g * tint + warm * (1 - k)) ** 1.1));
    unsigned[b + 15] = (gold ? 1 : 0) + (picture ? 2 : 0);
  }

  // The wall is filled from the foot upwards, a little untidily. A few tiles were lost long ago.
  const rank = Array.from({ length: n }, (_, i) => i),
    height = Float32Array.from(vs, (v, i) => v + 0.7 * sin(us[i] * 0.55 + 1) + 0.5 * sin(us[i] * 1.7) + rnd() * 1.1),
    order = new Float32Array(n),
    pace = Float32Array.from({ length: n }, () => 1 / (1.5 + 0.5 * rnd()));
  rank.sort((a, b) => height[a] - height[b]).forEach((i, k) => (order[i] = k / n));
  const edge = Float32Array.from({ length: 33 }, (_, k) => height[rank[min(n - 1, floor((k / 32) * n))]]);
  for (const { glass: kinds, at } of HEAPS) {
    const pile = rank.filter((i) => kinds.some(([a, b]) => plan.smalt[i] >= SMALTS.indexOf(a) && plan.smalt[i] <= SMALTS.indexOf(b)));
    // Volume of the glass sets the size of the heap; whoever leaves first lies on top.
    const radius = Math.cbrt((pile.length * 0.0029 * 3) / (PI * REPOSE));
    pile.forEach((i, k) => {
      const depth = Math.cbrt((k + 0.5) / pile.length),
        stray = rnd() < 0.07,
        a = rnd() * 2 * PI,
        r = stray ? radius * (0.9 + 0.8 * rnd() ** 1.6) : radius * depth * sqrt(min(1, 0.3 + 0.7 * rnd())),
        o = i * TEXELS * 4 + 8;
      floats[o] = at[0] + cos(a) * r * 1.15;
      floats[o + 1] = stray ? 0.03 : radius * REPOSE * (1 - depth) + THICK / 2;
      floats[o + 2] = at[1] + sin(a) * r * 0.82;
      floats[o + 3] = rnd();
      if (rnd() < 0.006) {
        // Lost: it lies where it fell, and its seat stays empty.
        order[i] = 2;
        floats.set([us[i] + bell() * 1.6, 0.03, 2.9 + rnd() * 1.6], o);
      }
    });
  }
  return { count: n, tiles, bed, order, pace, delay, edge };
}
