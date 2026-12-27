/**
 * The mosaic as it is shipped. Writing and reading are one function: the encoder passes real values
 * through it, the decoder passes blanks and gets them filled in, so both always agree on the layout.
 */
export interface Bits {
  /** Codes one bit with an adaptive probability and returns it. A reader ignores `v`. */
  bit(p: Uint16Array, i: number, v: number): number;
}
export interface Plan {
  /** Four corners per tile, x and y in units of 1 / UNIT metres, joints not yet cut. */
  corners: Int16Array;
  /** Index into SMALTS. */
  smalt: Uint8Array;
  /** Height of the bed in centimetres, and how much of the floodlight reaches it (0..15). */
  relief: Int16Array;
  light: Uint8Array;
}
export const UNIT = 200;
/** The relief map: 10 cm per sample, first sample at (LEFT, FOOT). */
export const MAP = { w: 224, h: 176, cell: 0.1, left: -11.2, foot: 0.5 };

const { abs, clz32, min } = Math,
  SLOTS = 48;

/** Signed integer: zero flag, sign, length, then digits. Every decision learns its own odds. */
function int(io: Bits, p: Uint16Array, context: number, v: number) {
  const at = context * SLOTS,
    a = abs(v);
  if (!io.bit(p, at, a ? 1 : 0)) return 0;
  const minus = io.bit(p, at + 1, v < 0 ? 1 : 0),
    length = 31 - clz32(a);
  let n = 0;
  while (io.bit(p, at + 2 + n, n < length ? 1 : 0)) n++;
  let x = 1;
  for (let q = n - 1; q >= 0; q--) x = x * 2 + io.bit(p, at + (q === n - 1 ? 14 + n : q === n - 2 ? 26 + n : 38 + min(q, 9)), (a >> q) & 1);
  return minus ? -x : x;
}
const size = (v: number) => (v === 0 ? 0 : v < 3 ? 1 : v < 9 ? 2 : 3);

export function transfer(io: Bits, m?: Plan): Plan {
  const p = new Uint16Array(64 * SLOTS).fill(2048),
    count = int(io, p, 63, m ? m.smalt.length : 0),
    corners = m?.corners ?? new Int16Array(count * 8),
    smalt = m?.smalt ?? new Uint8Array(count),
    n = MAP.w * MAP.h,
    relief = m?.relief ?? new Int16Array(n),
    light = m?.light ?? new Uint8Array(n);

  // A tile usually starts where its neighbour ended and is about as long.
  let rough = 0;
  for (let i = 0; i < count; i++) {
    const o = i * 8,
      was = (k: number) => (i ? corners[o - 8 + k] : 0);
    let sum = 0;
    for (const k of [0, 6, 2, 4])
      for (let c = 0; c < 2; c++) {
        const guess = k === 0 ? was(2 + c) : k === 6 ? was(4 + c) + corners[o + c] - was(2 + c) : k === 2 ? corners[o + c] + was(2 + c) - was(c) : corners[o + 2 + c] + corners[o + 6 + c] - corners[o + c],
          d = int(io, p, (k >> 1) * 4 + size(k ? sum : rough), corners[o + k + c] - guess);
        corners[o + k + c] = guess + d;
        sum += abs(d);
      }
    rough = min(99, sum >> 2);
  }
  const tree = new Uint16Array(64 * 64).fill(2048);
  for (let i = 0; i < count; i++) {
    let node = 1;
    for (let q = 5; q >= 0; q--) node = node * 2 + io.bit(tree, (i ? smalt[i - 1] : 0) * 64 + node, (smalt[i] >> q) & 1);
    smalt[i] = node & 63;
  }
  // Smooth maps: each sample is guessed from a plane through three known ones.
  const plane = (map: Int16Array | Uint8Array, first: number) => {
    const slack = new Uint8Array(MAP.w);
    for (let j = 0, o = 0; j < MAP.h; j++)
      for (let i = 0, left = 0; i < MAP.w; i++, o++) {
        const a = i ? map[o - 1] : 0,
          b = j ? map[o - MAP.w] : 0,
          guess = a + b - (i && j ? map[o - MAP.w - 1] : 0),
          d = int(io, p, first + size(left + slack[i]), map[o] - guess);
        map[o] = guess + d;
        slack[i] = left = min(99, abs(d));
      }
  };
  plane(relief, 20);
  plane(light, 28);
  return { corners, smalt, relief, light };
}
