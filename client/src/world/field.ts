import { cover } from "./alpine";
import { decode } from "./codec";
import { abs, clamp, floor, hypot, max, min, smooth, sqrt } from "./math";
import { axis } from "./places";

/** The shipped map is 2 m per sample; the world is drawn from a refined 1 m copy. */
export const LX = 512,
  LZ = 1024,
  HX = LX * 2,
  HZ = LZ * 2,
  EAST = 512,
  NORTH = 256;

export interface Field {
  /** Metres, HX x HZ, row 0 at z = NORTH. */
  height: Float32Array;
  /** Same surface at the shipped resolution, for cheap filtered lookups. */
  relief: Float32Array;
  /** 10-bit normal x, normal z and ambient occlusion; 2 bits say what covers the ground. */
  normal: Uint32Array;
}

function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function value(x: number, y: number) {
  const i = floor(x),
    j = floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  const a = hash(i, j),
    b = hash(i + 1, j),
    c = hash(i, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + hash(i + 1, j + 1)) * u * v;
}

function blur(src: Float32Array, r: number) {
  const tmp = new Float32Array(src.length),
    out = new Float32Array(src.length),
    k = 1 / (2 * r + 1);
  for (let j = 0; j < LZ; j++) {
    const o = j * LX;
    let s = src[o] * (r + 1);
    for (let i = 0; i < r; i++) s += src[o + i];
    for (let i = 0; i < LX; i++) {
      s += src[o + min(LX - 1, i + r)] - (i ? src[o + max(0, i - r - 1)] : src[o]);
      tmp[o + i] = s * k;
    }
  }
  for (let i = 0; i < LX; i++) {
    let s = tmp[i] * (r + 1);
    for (let j = 0; j < r; j++) s += tmp[j * LX + i];
    for (let j = 0; j < LZ; j++) {
      s += tmp[min(LZ - 1, j + r) * LX + i] - (j ? tmp[max(0, j - r - 1) * LX + i] : tmp[i]);
      out[j * LX + i] = s * k;
    }
  }
  return out;
}

export function build(bytes: Uint8Array): Field {
  const relief = decode(bytes, LX, LZ);
  // Smooth interpolation weights a quarter of a sample either side of the centre.
  const W = [0.0104, 0.2431, 0.7131, 0.0334];
  const wide = new Float32Array(HX * LZ),
    height = new Float32Array(HX * HZ);
  for (let j = 0; j < LZ; j++) {
    const o = j * LX;
    for (let i = 0; i < LX; i++) {
      const a = relief[o + max(0, i - 2)],
        b = relief[o + max(0, i - 1)],
        c = relief[o + i],
        d = relief[o + min(LX - 1, i + 1)],
        e = relief[o + min(LX - 1, i + 2)];
      wide[j * HX + 2 * i] = a * W[0] + b * W[1] + c * W[2] + d * W[3];
      wide[j * HX + 2 * i + 1] = b * W[3] + c * W[2] + d * W[1] + e * W[0];
    }
  }
  for (let j = 0; j < LZ; j++) {
    const a = max(0, j - 2) * HX,
      b = max(0, j - 1) * HX,
      c = j * HX,
      d = min(LZ - 1, j + 1) * HX,
      e = min(LZ - 1, j + 2) * HX,
      o = 2 * j * HX;
    for (let i = 0; i < HX; i++) {
      height[o + i] = wide[a + i] * W[0] + wide[b + i] * W[1] + wide[c + i] * W[2] + wide[d + i] * W[3];
      height[o + HX + i] =
        wide[b + i] * W[3] + wide[c + i] * W[2] + wide[d + i] * W[1] + wide[e + i] * W[0];
    }
  }
  // Fractured rock on steep ground. Sand, salt and lake bed stay smooth.
  for (let j = 1; j < HZ - 1; j++) {
    const z = NORTH - j - 0.5;
    for (let i = 1; i < HX - 1; i++) {
      const o = j * HX + i,
        g = hypot(height[o + 1] - height[o - 1], height[o + HX] - height[o - HX]) * 0.5,
        steep = smooth(0.42, 0.95, g);
      if (steep <= 0) continue;
      const x = i - EAST + 0.5,
        w = 1 - smooth(-930, -1000, z) * smooth(260, 215, abs(x - axis(z)));
      if (w <= 0) continue;
      const n = 1 - abs(2 * value(x * 0.21, z * 0.21) - 1),
        m = 1 - abs(2 * value(x * 0.47 + 9, z * 0.47) - 1);
      height[o] += steep * w * (1.5 * (n - 0.5) + 0.6 * (m - 0.5));
    }
  }
  const near = blur(relief, 3),
    far = blur(relief, 14),
    normal = new Uint32Array(HX * HZ);
  let seed = 7;
  for (let j = 0; j < HZ; j++) {
    const up = max(0, j - 1) * HX,
      down = min(HZ - 1, j + 1) * HX,
      row = j * HX,
      low = (j >> 1) * LX;
    for (let i = 0; i < HX; i++) {
      // Row index grows towards -z.
      const gx = (height[row + min(HX - 1, i + 1)] - height[row + max(0, i - 1)]) * 0.5,
        gz = (height[up + i] - height[down + i]) * 0.5,
        l = 1 / sqrt(gx * gx + gz * gz + 1),
        q = low + (i >> 1),
        h = relief[q],
        ao = clamp(1 - max(0, near[q] - h) * 0.1 - max(0, far[q] - h) * 0.017, 0.25, 1);
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const r = ((seed >>> 8) & 1023) / 1024;
      normal[row + i] =
        ((floor((-gx * l * 0.5 + 0.5) * 1022 + r) & 1023) |
          ((floor((-gz * l * 0.5 + 0.5) * 1022 + r) & 1023) << 10) |
          ((floor(ao * 1022 + r) & 1023) << 20) |
          (floor(cover(i - EAST + 0.5, NORTH - j - 0.5) + r) << 30)) >>>
        0;
    }
  }
  return { height, relief, normal };
}
