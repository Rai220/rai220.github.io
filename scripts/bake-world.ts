// Bakes the terrain: npx tsx scripts/bake-world.ts [preview.f32]
// 1024 m x 2048 m at 2 m per sample, summit at z = 0, lake at z = -1670. Mountains are cut by
// simulated rain, sand slides to its angle of repose, and roads are levelled where feet must stand.
import { writeFileSync } from "node:fs";
import { Model, STEPS, TILE, bucket, decode } from "../client/src/world/codec";
import { axis, CAMP, FLAT, LINE, PLAZA, TRAIL } from "../client/src/world/places";

const NX = 512, NZ = 1024, CELL = 2;
const X = (i: number) => (i - NX / 2 + 0.5) * CELL, Z = (j: number) => 256 - (j + 0.5) * CELL;
const { floor, abs, min, max, sin, cos, sqrt, exp, PI, hypot } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function hash(x: number, y: number, s: number) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function gn(x: number, y: number, s: number) { // gradient noise, about [-1, 1]
  const ix = floor(x), iy = floor(y), fx = x - ix, fy = y - iy;
  const g = (a: number, b: number) => { const t = hash(ix + a, iy + b, s) * 2 * PI; return cos(t) * (fx - a) + sin(t) * (fy - b); };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return 1.55 * mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v);
}
const smax = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (a - b)) / k); return mix(b, a, h) + k * h * (1 - h); };
const fbm = (x: number, y: number, s: number, o = 5, r = 0.5) => { let a = 1, f = 1, v = 0, n = 0; for (let i = 0; i < o; i++) { v += a * gn(x * f, y * f, s + i * 17); n += a; a *= r; f *= 2.03; } return v / n; };
const ridged = (x: number, y: number, s: number, o = 6) => { let a = 0.5, f = 1, v = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - abs(gn(x * f, y * f, s + i * 31)); n *= n * w; v += n * a; w = clamp(n * 1.7); a *= 0.5; f *= 2.07; } return v; }; // 0..1

// Valley floor, metres, by distance down the route.
const FLOOR: [number, number][] = [[256, 120], [60, 128], [-40, 104], [-130, 84], [-300, 74], [-520, 58], [-640, 46], [-880, 44], [-960, 33], [-1420, 25], [-1500, 13], [-1560, 3], [-1640, -7], [-1700, -7], [-1792, 1]];
const floorAt = (z: number) => { for (let i = 1; i < FLOOR.length; i++) if (z >= FLOOR[i][0]) { const [a, ha] = FLOOR[i - 1], [b, hb] = FLOOR[i], t = (z - a) / (b - a); return mix(ha, hb, t * t * (3 - 2 * t)); } return FLOOR[FLOOR.length - 1][1]; };
const WIDTH: [number, number][] = [[256, 60], [0, 70], [-200, 120], [-600, 165], [-900, 190], [-1200, 235], [-1500, 215], [-1792, 230]];
const widthAt = (z: number) => { for (let i = 1; i < WIDTH.length; i++) if (z >= WIDTH[i][0]) { const [a, ha] = WIDTH[i - 1], [b, hb] = WIDTH[i]; return mix(ha, hb, (z - a) / (b - a)); } return 230; };
// Lone peaks that break through the cloud sea in front of the summit: x, z, radius, height above floor.
const PEAKS: [number, number, number, number][] = [[-168, -205, 92, 78], [212, -262, 104, 96], [96, -372, 74, 58], [-250, -430, 120, 120], [-60, -590, 80, 62], [286, -560, 130, 128], [-330, -700, 120, 116]];

// Where a point lies relative to the footpath: metres to the side (positive towards the valley), height of the path, metres along it.
function trail(x: number, z: number) {
  let q = 1e9, y = 0, s = 0, run = 0;
  for (let k = 0; k < TRAIL.length - 1; k++) {
    const [ax, ay, az] = TRAIL[k], [bx, by, bz] = TRAIL[k + 1], ux = bx - ax, uz = bz - az, l = hypot(ux, uz), t = clamp(((x - ax) * ux + (z - az) * uz) / (l * l)), dx = x - ax - ux * t, dz = z - az - uz * t, d = hypot(dx, dz);
    if (d < abs(q)) { q = d * (dz * ux - dx * uz > 0 ? 1 : -1); y = mix(ay, by, t); s = run + l * t; }
    run += l;
  }
  return { q, y, s };
}

/** How far above the path its shoulder reaches, measured up the slope. It sinks early, or it would hide the salt flat. */
const crest = (s: number) => mix(46, 4, ss(28, 112, s));

const H = new Float32Array(NX * NZ);
/** `second` adds what the story needs: a shoulder for the footpath, and no lone peak between it and the salt flat. */
function raise(second: boolean) {
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X(i), z = Z(j), wx = x + 34 * fbm(x / 210, z / 210, 5, 3), wz = z + 34 * fbm(x / 210 + 7, z / 210 - 3, 9, 3);
    const d = abs(wx - axis(z)), w = widthAt(z), e = ss(w * 0.8, w + 235, d);
    const amp = mix(205, 138, ss(-500, -1700, z)), r = ridged(wx / 330, wz / 330, 101), r2 = ridged(wx / 118 + 3, wz / 118, 131, 5);
    let h = floorAt(z) + 7 * fbm(x / 95, z / 95, 41, 4) * ss(-1500, -900, z) + e ** 1.25 * amp * (0.2 + 0.98 * r + 0.2 * r2);
    // the summit massif the wanderer stands on
    const s = hypot(wx - 6, (wz - 34) * 0.62); h = max(h, 189 - 0.98 * s - 0.0009 * s * s + 34 * (r2 - 0.45) * ss(6, 60, s) );
    PEAKS.forEach(([px, pz, pr, ph], k) => { const q = hypot(wx - px, wz - pz) / pr; if (q < 1.9) h += (second && k === 4 ? 9 : second && k === 0 ? ph * ss(12, -10, trail(x, z).q) : ph) * exp(-2.1 * q ** 1.35) * (0.72 + 0.62 * r2) * (1 - ss(1.3, 1.9, q)); });
    if (second && z < -120 && z > -460 && x < 20) {
      // A rib with the path on its valley side: a snow slope above, a steep fall below. It sinks as the path goes on, so the view opens.
      const { q, y, s } = trail(x, z), up = max(0, -q), top = crest(s) + 9 * fbm(z / 60, 3, 503, 2) * ss(110, 60, s);
      const rib = y - 0.92 * max(0, q) + 0.7 * min(up, top) - 0.85 * max(0, up - top) + (9 * (r2 - 0.45) + 4 * fbm(x / 34, z / 34, 509, 3)) * ss(5, 34, abs(q));
      h = mix(h, smax(h, rib, 7), ss(-400, -330, z) * ss(-130, -180, z));
    }
    H[j * NX + i] = h;
  }
  H0 = H.slice();
  erode(520000, 91237);
  talus(1.55, 6);
  return H.slice();
}

// Hydraulic erosion: droplets carry sediment downhill, cut gullies on steep ground and fill the flats.
let H0 = H.slice();
function erode(drops: number, seed: number) {
  let s = seed; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const R = 3, br: [number, number, number][] = []; let tot = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const w = max(0, R - hypot(x, y)); if (w) { br.push([x, y, w]); tot += w; } } br.forEach((b) => (b[2] /= tot));
  for (let n = 0; n < drops; n++) {
    let px = R + 1 + rnd() * (NX - 2 * R - 3), py = R + 1 + rnd() * (NZ - 2 * R - 3), dx = 0, dy = 0, v = 1, water = 1, sed = 0;
    for (let k = 0; k < 56; k++) {
      const ix = px | 0, iy = py | 0, u = px - ix, w = py - iy, o = iy * NX + ix, a = H[o], b = H[o + 1], c = H[o + NX], d = H[o + NX + 1];
      const gx = (b - a) * (1 - w) + (d - c) * w, gy = (c - a) * (1 - u) + (d - b) * u, h0 = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w;
      dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; const l = hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l; px += dx; py += dy;
      if (px < R + 1 || py < R + 1 || px >= NX - R - 2 || py >= NZ - R - 2) break;
      const jx = px | 0, jy = py | 0, u2 = px - jx, w2 = py - jy, q = jy * NX + jx, h1 = H[q] * (1 - u2) * (1 - w2) + H[q + 1] * u2 * (1 - w2) + H[q + NX] * (1 - u2) * w2 + H[q + NX + 1] * u2 * w2, dh = h1 - h0;
      const cap = max(-dh, 0.012) * min(v, 3.4) * water * 1.9;
      if (sed > cap || dh > 0) { const dep = dh > 0 ? min(dh, sed) : (sed - cap) * 0.28; sed -= dep; H[o] += dep * (1 - u) * (1 - w); H[o + 1] += dep * u * (1 - w); H[o + NX] += dep * (1 - u) * w; H[o + NX + 1] += dep * u * w; }
      else { const er = min((cap - sed) * 0.24, -dh * 0.8, 0.35); sed += er; for (const [bx, by, bw] of br) { const q2 = (iy + by) * NX + ix + bx; H[q2] = max(H[q2] - er * bw, H0[q2] - 26); } }
      v = sqrt(max(0.01, v * v - dh * 0.9)); water *= 0.975;
    }
  }
}
// Loose material slides until no slope is steeper than the limit.
function talus(limit: number, passes: number, mask?: (i: number, j: number) => number) {
  const t = limit * CELL; for (let p = 0; p < passes; p++) for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const o = j * NX + i, m = mask ? mask(i, j) : 1; if (m <= 0) continue;
    for (const [q, k] of [[o + 1, 1], [o - 1, 1], [o + NX, 1], [o - NX, 1]] as const) { const d = H[o] - H[q] - t * k; if (d > 0) { H[o] -= d * 0.22 * m; H[q] += d * 0.22 * m; } } }
}
const t0 = Date.now();
// Rain spreads small changes far, so the second mountain only replaces the first where it was needed.
const first = raise(false), changed = raise(true);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const x = X(i), z = Z(j), o = j * NX + i, shoulder = ss(-120, -165, z) * ss(-475, -400, z) * ss(40, -40, x) * ss(-340, -280, x);
  H[o] = mix(first[o], changed[o], max(shoulder, ss(195, 130, hypot(x + 60, z + 590))));
}

// Sand: drifts pile up over the rock floor. Two crossing families of asymmetric dunes with sharp brinks.
const dune = (x: number, z: number, k: number, ang: number, w1: number, w2: number, s: number, c: number) => {
  const u = x / 512, v = z / 512, ph = k * (u * cos(ang) + v * sin(ang)) + w1 * fbm(u * 2.6, v * 2.6, s, 2) * 1.7 + w2 * fbm(u * 6.5, v * 6.5, s + 3, 2) * 1.7 + 0.1 * gn(u * 17, v * 17, s + 5);
  const f = ph - floor(ph); return f < c ? sin(((f / c) * PI) / 2) ** 1.25 : clamp((1 - f) / (1 - c)) ** 1.12; };
const sandMask = (x: number, z: number) => ss(-905, -985, z) * ss(-1520, -1420, z);
const S = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X(i), z = Z(j), m = sandMask(x, z); if (!m) continue;
  const A = clamp(0.62 + 0.75 * fbm(x / 210, z / 210, 61, 2), 0.14, 1.08), fade = ss(-930, -1040, z) * ss(-1450, -1340, z);
  const h = 20 * A * fade * dune(x, z, 5.6, 0.16, 1.05, 0.42, 71, 0.74) + 2.6 * clamp(0.55 + 0.9 * fbm(x / 130, z / 130, 83, 2)) * dune(x, z, 19, -0.3, 1.5, 0.7, 97, 0.7) * (0.35 + 0.65 * fade);
  S[j * NX + i] = floorAt(z) - 5 + h + 3 * (1 - fade); }
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const o = j * NX + i, x = X(i), z = Z(j), m = sandMask(x, z);
  if (m > 0) { const rock = H[o], d = abs(x - axis(z)), low = mix(rock, floorAt(z) - 9, m * (1 - ss(widthAt(z) * 0.62, widthAt(z) * 1.05, d))); H[o] = mix(rock, smax(low, S[o], 3), m); }
  // The salt flat: a dry lake bed fills the valley level.
  const f = ss(-628, -668, z) * ss(-915, -868, z); if (f > 0) { const lvl = 45, r = H[o], q = hypot((x - axis(-770)) * 0.86, (z + 770) * 1.12) + 26 * fbm(x / 85, z / 85, 211, 4), inner = 1 - ss(104, 158, q); H[o] = mix(r, smax(mix(r, lvl - 6, inner), lvl, 2.2), f); }
  // The lake bed.
  const l = hypot((x - axis(-1650) - 14) / 196, (z + 1672) / 112) + 0.17 * fbm(x / 78, z / 78, 307, 4) + 0.05 * gn(x / 23, z / 23, 311); if (l < 1.7) { const bed = -8 + 9.5 * ss(0.55, 1.12, l) + 5 * ss(1.05, 1.7, l); H[o] = mix(bed + 0.8 * fbm(x / 40, z / 40, 7, 3) * ss(0.7, 1.2, l), H[o], ss(1.05, 1.65, l)); } }
talus(0.66, 10, (i, j) => sandMask(X(i), Z(j)));

// Level ground where the story needs it. Each place blends into what the wind and rain left around it.
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const o = j * NX + i, x = X(i), z = Z(j);
  // The line of the gallery and the smooth apron in front of it that catches the long shadows. The apron ends
  // in a sharp brink: the slip face below lies in its own shade, a calm place for words.
  const v = z - LINE[2], along = ss(262, 205, abs(x) + 12 * fbm(x / 40, z / 40, 409, 2));
  if (along > 0 && v > -112 && v < 170) {
    const n = 15 * fbm(x / 58, z / 58, 401, 3), brink = -32.5 + 3 * sin(x / 29 + 1.1) + 1.6 * sin(x / 12.5 + 0.6) + 0.7 * sin(x / 5.6 + 2);
    // Dunes behind it stay low enough for the evening sun to reach the line.
    const cap = LINE[1] + 1 + 0.15 * max(0, v - 8), over = H[o] - cap;
    if (v > 8 && over > -3) H[o] = mix(H[o], cap - 3 + 3 * (1 - exp(-(over + 3) / 3)), along * ss(170, 130, v));
    // One long dune lies across the wind behind the line. Its lee side is always in shade, so the works
    // and the words beside them have a quiet background. Its own shadow ends before the line.
    const crest = 47 + 9 * sin(x / 41 + 0.5) + 5 * sin(x / 17 + 2), tall = min(0.185 * (crest - 9), 6.4 + 1.5 * sin(x / 53 + 1) + 0.9 * sin(x / 23) + 5 * fbm(x / 60, 3.7, 411, 2)),
      ridge = LINE[1] + 0.4 - 0.25 * max(0, v - 62) + max(0, tall - (v > crest ? 0.13 * (v - crest) : 0.6 * (crest - v)));
    if (v > 12 && v < 120) H[o] = mix(H[o], smax(H[o], ridge, 1.6), along * ss(12, 20, v));
    const swell = LINE[1] + 1.1 * sin(x / 47) + 0.5 * sin(x / 21 + 2) - 0.018 * max(0, -v - 4) + 0.5 * ss(4, 16, v),
      hollow = mix(29, 17 + 1.6 * fbm(x / 34, z / 21, 405, 2), ss(246, 168, abs(x) + 22 * fbm(x / 50, z / 50, 417, 2))), face = swell - 0.62 * max(0, brink - v);
    H[o] = mix(H[o], smax(face, hollow, 2.4), ss(-104, -66, v + n * 1.6) * ss(34, 9, v + n * ss(8, 26, v)) * along);
  }
  // The footpath: a bench as wide as two people. Above it lies an even snow slope, below it the ground rolls over an edge.
  if (z < -150 && z > -680 && x < 60 && x > -230) {
    const { q, y, s } = trail(x, z), a = abs(q), upper = ss(260, 175, s);
    if (a < 40 && upper > 0) {
      const rise = q < 0 ? min(0.68 * (sqrt((a - 3) ** 2 + 5) + a - 3) * 0.5 - 0.3, 0.7 * crest(s) + 0.02 * a) : -0.36 * (sqrt((a - 2.6) ** 2 + 2) + a - 2.6) + 0.24;
      const calm = y + rise + (1.1 * fbm(x / 17, z / 17, 521, 3) + 0.05 * sin(s / 3.7)) * ss(2.4, 11, a), keep = q < 0 ? ss(16, 36, a) : ss(3.5, 13, a);
      H[o] = mix(H[o], mix(calm, H[o], 0.12 * ss(4, 12, a) + keep * (1 - 0.12 * ss(4, 12, a))), upper);
    }
  }
  // Plaza of the mosaic, and the shelf the camp stands on.
  H[o] = mix(H[o], PLAZA[1], ss(58, 30, hypot((x - PLAZA[0]) * 0.8, z - PLAZA[2])));
  H[o] = mix(H[o], CAMP[1] + 0.03 * (z - CAMP[2]), ss(34, 17, hypot((x - CAMP[0]) * 0.62, (z - CAMP[2]) * 1.25)));
  if (hypot(x - FLAT[0], z - FLAT[2]) < 96) H[o] = FLAT[1];
}
// Around the line the reshaped sand settles once more, so no face is steeper than sand can hold.
talus(0.64, 16, (i, j) => ss(-985, -1010, Z(j)) * ss(-1330, -1300, Z(j)) * ss(285, 245, abs(X(i))));
if (process.argv[2]) writeFileSync(process.argv[2], Buffer.from(H.buffer));

class Encoder { low = 0; range = 0xffffffff; cache = 0; size = 1; out: number[] = [];
  shift() { if (this.low < 0xff000000 || this.low > 0xffffffff) { const carry = this.low > 0xffffffff ? 1 : 0; let c = this.cache; do { this.out.push((c + carry) & 255); c = 255; } while (--this.size); this.cache = Math.floor(this.low / 0x1000000) & 255; } this.size++; this.low = (this.low % 0x1000000) * 256; }
  bit(p: Uint16Array, i: number, v: number) { const bound = Math.imul(this.range >>> 12, p[i]) >>> 0; if (!v) { this.range = bound; p[i] += (4096 - p[i]) >> 5; } else { this.low += bound; this.range = (this.range - bound) >>> 0; p[i] -= p[i] >> 5; } while (this.range < 0x1000000) { this.range = (this.range << 8) >>> 0; this.shift(); } }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.out.slice(1)); } }
const enc = new Encoder(), m = new Model(), T = new Uint8Array((NX / TILE) * (NZ / TILE));
// Fine steps along the route, coarse ones on the far slopes.
for (let j = 0; j < NZ / TILE; j++) for (let i = 0; i < NX / TILE; i++) { const x = (i * TILE + 8 - 256) * 2, z = 256 - (j * TILE + 8) * 2, d = Math.abs(x - axis(z)); T[j * (NX / TILE) + i] = d < 110 || (z < -640 && d < 200) || (z < -170 && z > -400 && x > -210 && x < 0) ? 0 : d < 260 ? 1 : 2; }
{ let prev = 0; for (const t of T) { const a = t >> 1, b = t & 1; enc.bit(m.tile, prev, a); enc.bit(m.tile, 4 + a, b); prev = a * 2 + b * (a ? 0 : 1); } }
const R = new Float32Array(NX * NZ), E = new Uint16Array(NX * 2);
for (let j = 0; j < NZ; j++) { const row = j * NX, cur = (j & 1) * NX, up = NX - cur; for (let i = 0; i < NX; i++) {
  const t = T[((j / TILE) | 0) * (NX / TILE) + ((i / TILE) | 0)], o = row + i, a = i ? R[o - 1] : j ? R[o - NX] : 0, b = j ? R[o - NX] : a, c = i && j ? R[o - NX - 1] : a, pred = i && j ? a + b - c : i ? a : b;
  const k = t * 12 + bucket(((i ? E[cur + i - 1] : 0) * 2 + E[up + i] + (i + 1 < NX ? E[up + i + 1] : 0)) / 4), v = Math.round((H[o] - pred) / STEPS[t]);
  enc.bit(m.zero, k, v ? 1 : 0); if (v) { enc.bit(m.sign, t, v < 0 ? 1 : 0); let u = Math.abs(v) - 1; for (let q = 0; q < 13; q++) { enc.bit(m.una, k * 14 + q, u > q ? 1 : 0); if (u <= q) break; }
    if (u >= 13) { const x = u - 13 + 1, n = 31 - Math.clz32(x); for (let q = 0; q < n; q++) enc.bit(m.esc, t * 40 + q, 1); enc.bit(m.esc, t * 40 + n, 0); for (let q = n; q--; ) enc.bit(m.esc, t * 40 + 20 + q, (x >> q) & 1); } }
  E[cur + i] = Math.abs(v); R[o] = pred + v * STEPS[t]; } }
const out = enc.end();
writeFileSync("client/src/world/terrain.bin", out);
const back = decode(out, NX, NZ);
let worst = 0;
for (let i = 0; i < H.length; i++) worst = max(worst, abs(back[i] - H[i]));
if (worst > STEPS[2]) throw Error("Decoder disagrees with the encoder");
console.log(`terrain.bin ${out.length} bytes, largest error ${worst.toFixed(3)} m, ${Date.now() - t0} ms`);
