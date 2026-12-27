import { cos, floor, max, min, random, sin, sqrt, TAU } from "./math";

export const TILE = 512;

/**
 * A repeating tile of broken stone: normal x, normal z, relief, tint. Angular blocks of four sizes
 * lie on one another, the way frost leaves them. Close by it is gravel, stretched wide it is a
 * boulder field, turned upright it is a cliff.
 */
export function scree(): Uint8Array {
  const N = TILE,
    M = N - 1,
    h = new Float32Array(N * N),
    tint = new Float32Array(N * N).fill(0.5),
    rnd = random(90210);
  // Coarse blocks last: they lie on top of the rubble.
  for (const [cells, reach, top, chance] of [[58, 0.7, 0.24, 1], [27, 0.66, 0.42, 0.95], [12, 0.6, 0.66, 0.7], [6, 0.56, 0.95, 0.42]]) {
    const cell = N / cells;
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) {
        const skip = rnd() > chance,
          cx = (i + 0.1 + 0.8 * rnd()) * cell,
          cy = (j + 0.1 + 0.8 * rnd()) * cell,
          r = cell * reach * (0.62 + 0.5 * rnd()),
          turn = rnd() * TAU,
          long = 0.62 + 0.38 * rnd(),
          tx = (rnd() - 0.5) * 0.7,
          ty = (rnd() - 0.5) * 0.7,
          lift = top * (0.6 + 0.4 * rnd()),
          shade = rnd(),
          sides = 5 + floor(rnd() * 3),
          edges: number[] = [];
        for (let k = 0; k < sides; k++) {
          const a = ((k + 0.7 * rnd()) / sides) * TAU;
          edges.push(cos(a), sin(a), 1 / (0.72 + 0.28 * rnd()));
        }
        if (skip) continue;
        const c = cos(turn) / r,
          s = sin(turn) / r,
          R = Math.ceil(r * 1.25);
        for (let y = -R; y <= R; y++)
          for (let x = -R; x <= R; x++) {
            const u = x * c + y * s,
              v = (y * c - x * s) / long;
            if (u * u + v * v > 1.7) continue;
            let d = 0;
            for (let k = 0; k < edges.length; k += 3) d = max(d, (u * edges[k] + v * edges[k + 1]) * edges[k + 2]);
            if (d >= 1) continue;
            // A bevel all round, then a top that leans to one side.
            const e = min(1, (1 - d) * 2.6),
              z = lift * (e * (2 - e) * 0.8 + 0.2 + u * tx * 0.5 + v * ty * 0.5),
              o = ((floor(cy) + y) & M) * N + ((floor(cx) + x) & M);
            if (z > h[o]) {
              h[o] = z;
              tint[o] = shade;
            }
          }
      }
  }
  // Weathering: fine pitting that breaks the flat faces.
  for (let i = 0; i < h.length; i++) h[i] += (rnd() - 0.5) * 0.035;
  const soft = blur(blur(h, N, 7), N, 7),
    out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const at = (a: number, b: number) => h[((y + b) & M) * N + ((x + a) & M)],
        gx = (at(1, 0) - at(-1, 0)) * 5.5 + (at(2, 0) - at(-2, 0)) * 2,
        gy = (at(0, 1) - at(0, -1)) * 5.5 + (at(0, 2) - at(0, -2)) * 2,
        l = 1 / sqrt(gx * gx + gy * gy + 1),
        o = y * N + x;
      out[o * 4] = 127.5 - gx * l * 127;
      out[o * 4 + 1] = 127.5 - gy * l * 127;
      out[o * 4 + 2] = max(0, min(255, 128 + (h[o] - soft[o]) * 300));
      out[o * 4 + 3] = tint[o] * 255;
    }
  return out;
}

function blur(src: Float32Array, n: number, r: number) {
  const m = n - 1,
    a = new Float32Array(n * n),
    b = new Float32Array(n * n),
    k = 1 / (2 * r + 1);
  for (const [from, to, across] of [[src, a, true], [a, b, false]] as const)
    for (let line = 0; line < n; line++) {
      const at = (i: number) => (across ? line * n + (i & m) : (i & m) * n + line);
      let s = 0;
      for (let i = -r; i <= r; i++) s += from[at(i)];
      for (let i = 0; i < n; i++) {
        to[at(i)] = s * k;
        s += from[at(i + r + 1)] - from[at(i - r)];
      }
    }
  return b;
}
