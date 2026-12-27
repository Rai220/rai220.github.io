import { clamp, floor, max, mix, mix3, polar, rgb, sqrt, type V3 } from "./math";
import { MOODS, type MoodName } from "./moods";

/**
 * Light by time of day. The sky is painted by hand on a grid: columns run around the
 * horizon measured from the sun, rows climb from the horizon to the zenith. Everything
 * far away fades into the same picture, so one table sets the colour of a whole scene.
 */
export interface Mood {
  /** Where the sun is in the sky: azimuth and elevation in degrees. 0 is the direction of travel. */
  sun: [number, number];
  /** Where the light comes from when that is not the sun: afterglow, then the moon. */
  key?: [number, number];
  /** Degrees from the sun, ascending from -180 to 180. */
  x: number[];
  /** Height of the view direction, 0 at the horizon and 1 overhead. */
  y: number[];
  sky: string[][];
  /** Sunlit cloud, shaded cloud and the darkest silhouettes, by the same columns. */
  lit: string[];
  dim: string[];
  deep: string[];
  /**
   * The same for a view across the clouds, where distance changes the colour: rows from 100 m to 3 km.
   * In its own shade, rims with the sun behind them, shoulders under the open sky; and stone where mist begins.
   */
  vapour?: { y: number[]; body: string[][]; rim: string[][]; top: string[][]; soft: string[] };
  light: [string, number];
  up: [string, number];
  down: [string, number];
  glow: [string, number];
  /** Density by distance, falloff with height, base height. */
  haze: [number, number, number];
  exposure: number;
  stars: number;
  moon: number;
  /** Snow line, sparkle of sand and snow. */
  snow: number;
  sparkle: number;
  /** 1 fans high cirrus out of a large, low sun. */
  fan?: number;
}

const W = 128,
  SKY = 48,
  H = 96;
export const SKY_SIZE = [W, H] as const;

/** Inverse of the tone curve in `finish`, so painted colours reach the screen unchanged. */
const scene = (c: V3): V3 =>
  c.map((v) => {
    const y = v * 0.985,
      a = 2.51 - 2.43 * y,
      b = 0.03 - 0.59 * y;
    return (-b + sqrt(b * b + 0.56 * a * y)) / (2 * a);
  }) as V3;
/** The curve itself, scene light to screen colour. */
const shown = (v: number) => clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)) ** (1 / 2.2);
const lab = ([r, g, b]: V3): V3 => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const linear = ([L, a, b]: V3): V3 => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
};
function sample(xs: number[], v: number): [number, number] {
  let i = 0;
  while (i < xs.length - 2 && v > xs[i + 1]) i++;
  const t = clamp((v - xs[i]) / (xs[i + 1] - xs[i]));
  return [i, t * t * (3 - 2 * t) * 0.5 + t * 0.5];
}

export interface Light {
  /** RGBA, W x H: sky, bands of sunlit cloud, shaded cloud and silhouettes, then vapour by distance in screen colours. */
  sky: Float32Array;
  /** Main light, disc of the sun, moon. */
  sun: V3;
  disc: V3;
  moon: V3;
  azimuth: number;
  numbers: Float32Array;
}
const NUMBERS = 26,
  /** A young moon follows the sun down, south of the valley. */
  MOON = polar(157, 19);

function paint(m: Mood): Light {
  const sky = new Float32Array(W * H * 4),
    grid = [...m.sky, m.lit, m.dim, m.deep].map((row) => row.map((c) => lab(scene(rgb(c)))));
  // Vapour is mixed in screen colours. Without a table of its own it looks the same near and far.
  const row = (colours: string[]) => colours.map((c) => lab(rgb(c))),
    halfway = (a: string[], b: string[], t: number) => row(a).map((c, i) => mix3(c, row(b)[i], t)),
    v = m.vapour,
    top = halfway(m.dim, m.lit, 0.6),
    depths = v?.y ?? [0, 1],
    bands = v ? [v.body, v.rim, v.top].map((rows) => rows.map(row)) : [m.dim, m.lit].map((c) => [row(c), row(c)]).concat([[top, top]]),
    soft = v ? row(v.soft) : halfway(m.deep, m.dim, 0.5);
  for (let i = 0; i < W; i++) {
    const [k, u] = sample(m.x, ((i + 0.5) / W) * 360 - 180);
    const at = (row: V3[]) => mix3(row[k], row[k + 1], u);
    for (let j = 0; j < H; j++) {
      let c: V3;
      if (j < SKY) {
        const [r, t] = sample(m.y, (j / (SKY - 1)) ** 2);
        c = linear(mix3(at(grid[r]), at(grid[r + 1]), t));
      } else if (j < 64) c = linear(at(grid[m.y.length + (j < SKY + 5 ? 0 : j < SKY + 10 ? 1 : 2)]));
      else {
        const rows = bands[floor((j - 64) / 10)],
          [r, t] = sample(depths, ((j - 64) % 10) / 9);
        c = scene(linear(rows ? mix3(at(rows[r]), at(rows[r + 1]), t) : at(soft))).map((v) => shown(v * m.exposure)) as V3;
      }
      sky.set([...c, 1], (j * W + i) * 4);
    }
  }
  const tint = ([hex, k]: [string, number]) => rgb(hex).map((c) => c * k);
  const key = m.key ?? m.sun;
  return {
    sky,
    sun: polar(...key),
    disc: polar(...m.sun),
    moon: MOON,
    azimuth: m.sun[0],
    numbers: Float32Array.from([
      ...tint(m.light), ...tint(m.up), ...tint(m.down), ...tint(m.glow), ...m.haze,
      m.exposure, m.stars, m.moon, m.snow, m.sparkle, ...m.sun, m.glow[1], ...key, m.fan ?? 0,
    ]),
  };
}

const painted = new Map<MoodName, Light>();
const get = (name: MoodName) => {
  let p = painted.get(name);
  if (!p) painted.set(name, (p = paint(MOODS[name] as Mood)));
  return p;
};
/** Blends two moods; `out` is reused between frames. */
export function blend(a: MoodName, b: MoodName, t: number, out?: Light): Light {
  const p = get(a),
    q = get(b);
  out ??= { sky: new Float32Array(W * H * 4), sun: MOON, disc: MOON, moon: MOON, azimuth: 0, numbers: new Float32Array(NUMBERS) };
  for (let i = 0; i < out.sky.length; i++) out.sky[i] = p.sky[i] + (q.sky[i] - p.sky[i]) * t;
  for (let i = 0; i < NUMBERS; i++) out.numbers[i] = mix(p.numbers[i], q.numbers[i], t);
  out.azimuth = out.numbers[N.azimuth];
  out.disc = polar(out.azimuth, out.numbers[N.azimuth + 1]);
  out.sun = polar(out.numbers[N.key], out.numbers[N.key + 1]);
  return out;
}
export const N = {
  light: 0, up: 3, down: 6, glow: 9, haze: 12, exposure: 15, stars: 16, moon: 17, snow: 18, sparkle: 19, azimuth: 20, glowK: 22, key: 23, fan: 25,
};
