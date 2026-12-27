import type { Puff } from "../clouds";
import type { View } from "../engine";
import type { Cut } from "../letters";
import { add, atan2, max, min, mix, PI, random, smooth, type V3 } from "../math";
import { CRAG } from "../places";

/** Where the picture is taken from: behind the wanderer, at the height of his eyes. The crag was baked for this point. */
export const EYE: V3 = add(CRAG, [-0.2, 1.88, 6.7]),
  /** Height of the cloud sea. */
  SEA = EYE[1] - 45;

/** The picture in the pixels of a reference screen, as a painter would lay it out. */
export interface Layout {
  w: number;
  h: number;
  /** Focal length, and where the horizon meets the optical axis. */
  f: number;
  axis: [number, number];
  sun: [number, number];
  birds: [number, number];
  cut: Cut;
  rows: { z: number; width: number; cx: number; foot: number; stretch: number; depth: number; track: number; mist: number }[];
  /** Half the width of the cloud sea by distance. */
  half: number;
  /** How far below the foot of the second name the cloud in front of it lies. */
  bank: number;
  /** Mountains around the name: kind, middle, foot, width and height, distance, haze, darkness, mirrored. */
  peaks: [kind: number, cx: number, foot: number, w: number, h: number, d: number, haze: number, dark: number, flip?: boolean][];
}
export const WIDE: Layout = {
  w: 1440, h: 900, f: 1250, axis: [920, 395], sun: [905, 150], birds: [506, 104], cut: "wide", half: 0.98, bank: 3,
  rows: [
    { z: 2600, width: 1150, cx: 720, foot: 262, stretch: 1.35, depth: 1.2, track: 0.012, mist: 4.6 },
    { z: 1700, width: 1228, cx: 719, foot: 428, stretch: 1.35, depth: 1.1, track: 0.012, mist: 6 },
  ],
  peaks: [
    [6, 118, 338, 600, 158, 4300, 0.38, 0], [7, 1360, 336, 520, 158, 4500, 0.38, 0], [8, 412, 336, 340, 130, 2260, 0.12, 0],
    [9, -76, 462, 540, 277, 1360, 0, 0.25], [10, 1434, 460, 430, 256, 1400, 0, 0.25], [11, 1364, 625, 625, 244, 420, 0.08, 0.50],
    // The far slopes of both, for windows much wider than a screen.
    [9, -430, 460, 580, 236, 1480, 0.03, 0.22, true], [10, 1716, 458, 520, 210, 1520, 0.03, 0.22, true],
  ],
};
export const TALL: Layout = {
  w: 390, h: 844, f: 840, axis: [194, 300], sun: [184, 104], birds: [92, 78], cut: "tall", half: 0.42, bank: 11,
  rows: [
    { z: 2600, width: 334, cx: 195, foot: 182, stretch: 1.32, depth: 0.5, track: 0.072, mist: 6.5 },
    { z: 1700, width: 352, cx: 195, foot: 279, stretch: 1.32, depth: 0.5, track: 0.072, mist: 7.5 },
  ],
  peaks: [
    [6, 30, 237, 250, 92, 4300, 0.38, 0], [7, 368, 237, 230, 92, 4500, 0.38, 0], [8, 116, 233, 152, 78, 2260, 0.3, 0],
    [9, -36, 340, 206, 146, 1360, 0, 0.3], [10, 416, 340, 176, 132, 1400, 0, 0.3],
  ],
};
/** World point behind a reference pixel at a given distance. */
export const at = (L: Layout, px: number, py: number, d: number): V3 => [
  EYE[0] + ((px - L.axis[0]) / L.f) * d,
  EYE[1] + ((L.axis[1] - py) / L.f) * d,
  EYE[2] - d,
];
/** Place of the sun on the picture plane. */
export const sunAt = (L: Layout): [number, number] => [(L.sun[0] - L.axis[0]) / L.f, (L.axis[1] - L.sun[1]) / L.f];

/** Fits the reference picture into a window: nothing of the name is ever lost, extra room fills with sky and rock. */
export function fit(L: Layout, w: number, h: number, fold: number): Pick<View, "fov"> & { shift: [number, number] } {
  const tall = L === TALL,
    // On phones the words own the bottom of the screen; the ledge has to end above them.
    s = tall ? min(w / L.w, (h * fold - 212) / 556) : min(h / L.h, w / 1300),
    x = w / 2 + (L.axis[0] - L.w / 2) * s,
    y = L.axis[1] * s + (tall ? 0 : (h - L.h * s) * 0.4);
  return { fov: (2 * atan2(h / 2, L.f * s) * 180) / PI, shift: [(x / w) * 2 - 1, 1 - (y / h) * 2] };
}

/**
 * The sea of clouds, the bank between the two names, mist at their feet, and the mountains among it all.
 * Without `rich` a third of the small billows stays away; the level surface below fills the gaps.
 */
export function weather(L: Layout, rich: boolean): Puff[] {
  const out: Puff[] = [],
    rnd = random(4242),
    pick = (...a: number[]) => a[(rnd() * a.length) | 0],
    [back, front] = L.rows,
    k = L.f / 1250,
    lattice = Float32Array.from({ length: 1024 }, () => rnd()),
    field = (x: number, y: number) => {
      const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), g = (a: number, b: number) => lattice[((a & 31) + ((b & 31) << 5)) & 1023];
      return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v);
    };
  const puff = (p: V3, width: number, height: number, kind: number, drift: number, sun = 1, alpha = 1) =>
    out.push({ at: p, width, height, kind, drift, sun, alpha, flip: rnd() < 0.5 });
  // Rolling backs everywhere, crisp billows only where the noise field allows. Rows are spaced on the screen.
  for (let py = 432, row = 0; py < 985; row++) {
    const gap = 10 + 0.168 * (py - 432), d = (1250 * 45) / (py - 395);
    py += gap;
    if (d > 1640) continue;
    const half = d * L.half, w = ((gap * 13 + 40) / 1250) * d, n = Math.ceil((2 * half) / (w * (py < 480 ? 0.42 : 0.6))),
      deep = () => EYE[2] - d * (1 + (rnd() - 0.5) * 0.09);
    for (let i = 0; i < n; i++) {
      const wide = 0.7 + rnd() * 0.75, x = -half + (i + rnd() * 0.9) * ((2 * half) / n), h = (max(gap * (2.3 + rnd() * 1.1), 26) / 1250) * d;
      puff([EYE[0] + x, SEA - h * 0.62, deep()], w * wide * 0.84, h, pick(2, 3, 2, 3, 0), -0.5 - rnd() * 0.5, 0.85);
    }
    for (let i = 0; i < n * 2; i++) {
      const x = -half + rnd() * 2 * half, q = field((x / d) * 5.5 + 9, row * 0.42 + 3);
      if (q < (rich ? 0.56 : 0.64)) continue;
      const h = ((gap * 3.1 * (0.55 + (q - 0.56) * 3.2) * (0.8 + rnd() * 0.5)) / 1250) * d;
      puff([EYE[0] + x, SEA - h * 0.4, deep()], h * (2.1 + rnd() * 0.9), h, pick(0, 1, 4, 0, 4), -0.7 - rnd() * 0.6);
    }
  }
  for (const [kind, cx, foot, w, h, d, haze, dark, flip] of L.peaks)
    out.push({ at: at(L, cx, foot, d), width: (w / L.f) * d, height: (h / L.f) * d, kind, sun: haze, dark, flip });
  const put = (px: number, py: number, d: number, w: number, h: number, kind: number, drift: number, sun = 1, alpha = 1) => {
    const p = at(L, px, py, d);
    puff([p[0], p[1] - ((h * 0.5 * k) / L.f) * d, p[2]], (w / L.f) * d, (h / L.f) * d, kind, drift, sun, alpha);
  };
  // The first name rises out of a tall bank; mist lies at the feet of the second.
  for (let j = 0; j < 6; j += rich ? 1 : 2) {
    const d = 2540 - j * 130, top = mix(back.foot + 8, front.foot - 26 * k, j / 5.2), n = Math.ceil((L.w * 1.2) / (128 * k));
    for (let i = 0; i < n; i++) {
      const w = (230 + rnd() * 130) * k;
      put(-0.1 * L.w + ((i + rnd()) * L.w * 1.2) / n, top + (46 + rnd() * 16) * k, d, w, w * 0.5, pick(0, 1, 3, 4, 2), -1.4);
    }
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0, n = Math.ceil((L.w * 1.12) / (122 * k)); i < n; i++) {
      const w = (150 + rnd() * 110) * k;
      put(-0.05 * L.w + ((i + rnd()) * L.w * 1.12) / n, front.foot + L.bank + (j * 8 + rnd() * 10) * k, 1660 - j * 70 - rnd() * 40, w, w * 0.46, pick(2, 4, 0, 5), -1);
    }
  // Thin veils drift across the letters: that is what puts them kilometres away.
  const veils = L === TALL ? 6 : 9;
  for (let i = 0; i < veils; i++)
    put((-0.02 + (i * 1.15) / veils + rnd() * 0.05) * L.w, front.foot - (8 + rnd() * 35) * k, 1600 - rnd() * 40, (260 + rnd() * 170) * k, (46 + rnd() * 34) * k, 5, -2.2 - rnd(), 1.1, 0.28 + rnd() * 0.24);
  for (let i = 0; i < 6; i++)
    put((0.06 + i * 0.17 + rnd() * 0.08) * L.w, back.foot - (3 + rnd() * 24) * k, 2570 - rnd() * 10, (280 + rnd() * 160) * k, (44 + rnd() * 26) * k, 5, -2.6, 1.2, (0.3 + rnd() * 0.22) * k);
  // Puffs hide where the near mountains meet the sea.
  for (const [kind, cx, , w, , d] of L.peaks) {
    if (d > 2000) continue;
    const near = d < 1000, py = L.axis[1] + (L.f * 45) / (d - (near ? 24 : 60));
    for (let i = 0; i < (near ? 11 : 9); i++) {
      const s = (near ? 120 + rnd() * 90 : 150 + rnd() * 120) * k;
      put(cx - w / 2 + ((i + rnd()) * w) / (near ? 11 : 9), py + (near ? 4 + rnd() * 10 : -(3 + rnd() * 7)) * k, d - (near ? 34 + rnd() * 16 : 70 + rnd() * 40), s, s * (0.26 + rnd() * 0.16), pick(2, 4, 2, 5, kind > 10 ? 0 : 3), near ? -0.5 : -0.9);
    }
  }
  // Taller heaps near the ledge break the rows of swells. Even a light breeze
  // brings the nearer ones across the picture.
  if (L === TALL) {
    put(372, 427, 310, 189, 116, 1, -0.03);
    put(320, 444, 277, 194, 84, 4, -0.03);
    put(80, 469, 221, 198, 101, 0, -0.025);
  } else {
    put(1162, 612, 277, 284, 155, 1, -0.03);
    put(1254, 644, 245, 312, 141, 4, -0.025);
    put(694, 622, 267, 294, 135, 0, -0.035);
  }
  return out;
}

/** What the dive goes through: a carpet of cloud that is out of the picture at rest, and soft layers that brush the lens. */
export function plunge(): Puff[] {
  const rnd = random(17),
    out: Puff[] = [];
  const put = (x: number, y: number, d: number, w: number, h: number, kind: number, alpha: number) =>
    out.push({ at: [EYE[0] + x, y, EYE[2] - d], width: w, height: h, kind, drift: -0.4 - rnd() * 0.4, alpha, sun: 0.95, flip: rnd() < 0.5 });
  for (let d = 122, row = 0; d > 10; d -= 9, row++) {
    const w = 38 + rnd() * 10,
      n = 6;
    for (let i = 0; i < n; i++) {
      const h = w * (0.34 + rnd() * 0.16);
      put(((i + 0.5 + (row % 2 ? 0.25 : -0.25)) / n - 0.5) * (92 + d * 0.9) + (rnd() - 0.5) * 10, SEA - h * 0.5 + rnd() * 3, d + rnd() * 7, w * (0.9 + rnd() * 0.5), h, [2, 0, 3, 4, 2, 0, 3][(i * 3 + row) % 7], 1);
    }
  }
  for (let i = 0; i < 16; i++) {
    const t = i / 15,
      d = mix(34, 150, t),
      w = mix(24, 44, t) * (0.8 + rnd() * 0.5);
    put((rnd() - 0.5) * d * 0.9, EYE[1] - 12 - d * 0.3 - rnd() * 9, d, w, w * (0.3 + rnd() * 0.12), [3, 5, 2, 5][i % 4], 0.45 + rnd() * 0.35);
  }
  return out;
}
