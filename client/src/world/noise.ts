import { texture, type GL } from "./gl";
import { floor, random, TAU, cos, sin } from "./math";

const N = 256;

/** One tiling texture serves every surface: soft noise, ridges, sparkle dust, second soft noise. */
export function noiseTexture(gl: GL) {
  const data = new Uint8Array(N * N * 4),
    rnd = random(4211);
  const layer = (freq: number) => {
    const g = new Float32Array(freq * freq * 2);
    for (let i = 0; i < g.length; i += 2) {
      const a = rnd() * TAU;
      g[i] = cos(a);
      g[i + 1] = sin(a);
    }
    return (x: number, y: number) => {
      const u = (x / N) * freq,
        v = (y / N) * freq,
        i = floor(u),
        j = floor(v),
        f = u - i,
        h = v - j,
        s = f * f * f * (f * (f * 6 - 15) + 10),
        t = h * h * h * (h * (h * 6 - 15) + 10);
      const at = (a: number, b: number) => {
        const k = (((j + b) % freq) * freq + ((i + a) % freq)) * 2;
        return g[k] * (f - a) + g[k + 1] * (h - b);
      };
      const p = at(0, 0) + (at(1, 0) - at(0, 0)) * s,
        q = at(0, 1) + (at(1, 1) - at(0, 1)) * s;
      return p + (q - p) * t;
    };
  };
  const A = [4, 8, 16, 32, 64].map(layer),
    B = [4, 8, 16, 32, 64].map(layer),
    C = [6, 12, 24, 48].map(layer);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let a = 0,
        b = 0,
        c = 0,
        k = 0.62;
      for (let o = 0; o < 5; o++, k *= 0.52) {
        a += k * A[o](x, y);
        b += k * (0.36 - 1.25 * Math.abs(B[o](x, y)));
        if (o < 4) c += k * C[o](x, y);
      }
      const o = (y * N + x) * 4;
      data[o] = 128 + a * 170;
      data[o + 1] = Math.max(0, Math.min(255, 96 + b * 235));
      data[o + 2] = rnd() * 256;
      data[o + 3] = 128 + c * 170;
    }
  return texture(gl, "tNoise", [gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE], N, N, data, {
    mips: true,
    wrap: gl.REPEAT,
    aniso: 2,
  });
}
