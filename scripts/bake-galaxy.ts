// Paints the heart of the Milky Way: npx tsx scripts/bake-galaxy.ts out.png
// then: cwebp -q 62 out.png -o client/src/world/galaxy.webp   (any WebP encoder will do)
// Galactic longitude -24..64 runs along the picture, latitude -22..22 across it. Star clouds and dust
// lanes stand where they stand in the real sky; noise adds what no list can. Values are light to the
// power 1/2.2, black is "adds nothing". The single stars are drawn live on top (sky.ts).
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const SCALE = 12, W = 88 * SCALE, H = 44 * SCALE; // pixels per degree
const { floor, abs, min, max, sin, cos, exp, sqrt, PI, hypot } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function hash(x: number, y: number, s: number) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function gn(x: number, y: number, s: number) { // gradient noise, about [-1, 1]
  const ix = floor(x), iy = floor(y), fx = x - ix, fy = y - iy;
  const g = (a: number, b: number) => { const t = hash(ix + a, iy + b, s) * 2 * PI; return cos(t) * (fx - a) + sin(t) * (fy - b); };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return 1.55 * mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v);
}
const fbm = (x: number, y: number, s: number, o = 5, r = 0.5) => { let a = 1, f = 1, v = 0, n = 0; for (let i = 0; i < o; i++) { v += a * gn(x * f, y * f, s + i * 17); n += a; a *= r; f *= 2.03; } return v / n; };
/** Thin crests: filaments of dust. */
const veins = (x: number, y: number, s: number, o = 5) => { let a = 0.5, f = 1, v = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - abs(gn(x * f, y * f, s + i * 31)); n *= n * w; v += n * a; w = clamp(n * 1.6); a *= 0.55; f *= 2.05; } return v; };
/** Soft blot: longitude, latitude, radii, strength. */
type Blot = [l: number, b: number, rl: number, rb: number, k: number];
const blots = (list: Blot[], l: number, b: number) => list.reduce((s, [x, y, u, v, k]) => s + k * exp(-(((l - x) / u) ** 2) - ((b - y) / v) ** 2), 0);
const CLOUDS: Blot[] = [[1.5, -4.2, 5.5, 2.9, 0.62], [12.7, -1.7, 1.7, 1.0, 0.5], [27, -2.9, 3.9, 2.2, 0.5], [19, -3.6, 4, 2.0, 0.2], [-8, -3.4, 5, 2.6, 0.3], [-17, -1.5, 5, 3, 0.26], [37, -3.6, 5, 2.6, 0.22], [33, 4.6, 5, 1.8, 0.13], [46, 2.6, 6, 2.2, 0.2], [55, -1.4, 6, 3, 0.26]];
// The Great Rift, the Dark Horse with its legs, the streamers of Ophiuchus, small holes in the star clouds.
const DUST: Blot[] = [[2.5, 4.2, 4.6, 1.5, 1.7], [-1, 6.8, 2.4, 2.3, 1.5], [6.5, 6.6, 1.3, 3.2, 1.1], [0.5, 10.5, 1.1, 3.6, 0.8], [-6.5, 12.5, 4, 1.0, 0.7], [-7, 16, 3, 2, 0.8], [9, 1.0, 5, 0.8, 0.9], [19, 2.3, 7, 1.7, 1.5], [31, 2.0, 7, 2.0, 1.9], [43, -0.4, 8, 1.7, 1.5], [57, 2.6, 8, 1.6, 1.4], [-13, 1.6, 7, 1.6, 1.3], [-21, -3.4, 4, 1.8, 1.2], [23.5, -4.8, 2.0, 0.6, 0.6], [5, -7.4, 1.0, 1.4, 0.45], [-3, -6.8, 3.0, 0.6, 0.45]];
const NEBULAE: Blot[] = [[6, -1.2, 0.62, 0.42, 1], [7, -0.3, 0.25, 0.25, 0.5], [15.1, -0.7, 0.36, 0.3, 0.75], [17, 0.8, 0.42, 0.36, 0.6], [-8.6, 0.8, 0.4, 0.4, 0.5], [-7, 0.7, 0.5, 0.3, 0.45], [28.8, 3.5, 0.5, 0.45, 0.35], [49.3, -0.4, 0.4, 0.3, 0.4]];

const out = new Uint8Array((W * 3 + 1) * H);
let peak = 0;
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const l = (i + 0.5) / SCALE - 24, b = 22 - (j + 0.5) / SCALE;
  // Everything is torn by the same turbulence, slow and fast.
  const wl = l + 2.6 * fbm(l / 9, b / 7, 3, 5) + 0.5 * fbm(l / 1.7, b / 1.4, 91, 4), wb = b + 1.9 * fbm(l / 9 + 9, b / 7 - 4, 13, 5) + 0.42 * fbm(l / 1.7 + 5, b / 1.4, 95, 4);
  const bulge = exp(-1.25 * sqrt((wl / 11.5) ** 2 + ((wb + 1.4) / 6.2) ** 2)), far = 0.5 + 0.5 * exp(-((l / 40) ** 2));
  const disc = 0.6 * far * exp(-sqrt((wb + 0.6) ** 2 + 0.6) / 3.1) + 0.1 * far * exp(-((wb / 9) ** 2));
  let stars = disc * (1 + 0.4 * fbm(l / 5, b / 2.6, 41, 5)) + bulge * (1 + 0.24 * fbm(l / 4, b / 3, 47, 5)) + blots(CLOUDS, wl, wb) * (1 + 0.5 * fbm(l / 2.4, b / 1.8, 53, 5));
  // Millions of stars too faint to tell apart leave a fine grain.
  stars *= 1 + 0.26 * fbm(l * 1.5, b * 1.5, 59, 4) + 0.5 * max(0, gn(l * 5.1, b * 5.1, 67)) ** 2;
  // Dust thins out away from the plane but keeps throwing threads into the glow.
  const plane = exp(-(((wb - 1.1) / 3.6) ** 2)), sheet = exp(-(((wb - 1.5) / 6) ** 2));
  const lanes = ss(0.46, 1.0, veins(wl / 13 + 2, wb / 4.2, 201, 6)) * plane * 2.2 + ss(0.56, 1.05, veins(wl / 4.4, wb / 2.1 + 7, 233, 5)) * sheet * 0.8;
  const tau = blots(DUST, wl, wb) * (0.62 + 0.75 * veins(wl / 3.1 + 4, wb / 2.2, 271, 5)) + lanes;
  const warm = clamp(bulge * 1.3 + 0.25 * exp(-((l / 26) ** 2)));
  const pink = blots(NEBULAE, l + 0.25 * fbm(l * 1.3, b * 1.3, 301, 3), b + 0.25 * fbm(l * 1.3, b * 1.3, 307, 3));
  const edge = ss(22, 9, abs(b)) * ss(-24, -15, l) * ss(64, 44, l);
  for (let c = 0; c < 3; c++) {
    const tint = mix([0.80, 0.90, 1.08][c], [1.08, 0.88, 0.64][c], warm), near = [0.78, 0.92, 1.12][c];
    let v = stars * (tint * exp(-tau * [0.86, 1.04, 1.3][c]) * 0.9 + near * 0.1) + pink * [0.34, 0.1, 0.17][c];
    v *= edge;
    peak = max(peak, v);
    out[j * (W * 3 + 1) + 1 + i * 3 + c] = Math.round(clamp((v / 1.7) ** (1 / 2.2)) * 255);
  }
}

const crc = (b: Uint8Array) => { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const chunk = (type: string, data: Uint8Array) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); b.set(data, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 2, 0, 0, 0], 8);
writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(out, { level: 9 })), chunk("IEND", new Uint8Array(0))]));
console.log("peak", peak.toFixed(2), hypot(W, H) | 0);
