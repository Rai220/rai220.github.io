/**
 * The stele in its own coordinates, metres: u runs to the right as the visitor sees it, v up from
 * the plaza, w out of the wall towards him. The tile setter (scripts/bake-mosaic.ts) and the scene
 * share these numbers.
 */
export interface Box {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
/** The picture. It has the shape of a video, because sometimes it shows one. */
export const PANEL: Box = { u0: -10.6, u1: 10.6, v0: 3, v1: 14.925 };
/** The band with the name of the channel. */
export const FRIEZE: Box = { u0: -10.6, u1: 10.6, v0: 0.85, v1: 2.8 };
/** The concrete block around both. */
export const SLAB: Box = { u0: -11.4, u1: 11.4, v0: 0.5, v1: 15.3 };
export const DEPTH = 1.9;
/** The sun rises over the top edge; its flames are part of the silhouette. */
export const SUN = { u: -4.3, v: 11.7, r: 4.4, flames: 32, long: 1.235, short: 1.13 };
/** How deep the mosaic lies in the concrete. */
export const RECESS = 0.09;

/** Floodlights on the sand in front, one per bay, and the height on the wall they are aimed at. */
export const FLOODS: [u: number, v: number, w: number][] = [-8.8, -4.4, 0, 4.4, 8.8].map((u) => [u, 0.62, 6.4]);
export const AIM = 13;
/** Light of one lamp that arrives at a point, before the angle of the surface counts. The same formula runs in GLSL. */
export function beam([u, v, w]: number[], [fu, fv, fw]: number[]) {
  const d = [u - fu, v - fv, w - fw],
    square = d[0] ** 2 + d[1] ** 2 + d[2] ** 2,
    axis = Math.hypot(AIM - fv, fw),
    along = (d[1] * (AIM - fv) - d[2] * fw) / axis / Math.sqrt(square);
  return (0.07 + 0.22 * Math.exp(-0.42 * d[0] ** 2 - 0.16 * v * v) + Math.exp((along - 1) * 20)) / square;
}

const { atan2, hypot, PI, sin } = Math;
/** Outline of the flames as seen from the centre of the sun, by angle. */
export function flame(angle: number, grow = 0) {
  const { r, flames, long, short } = SUN,
    step = (2 * PI) / flames,
    k = Math.floor(angle / step),
    f = Math.abs(angle / step - k - 0.5) * 2,
    tip = r * (((k % 2) + 2) % 2 ? short : long);
  // A straight edge from the tip to the foot, in polar form.
  const half = (step / 2) * 0.86,
    a = Math.min(f * (step / 2), half),
    x = r - 0.12,
    edge = (tip * x * sin(half)) / (tip * sin(a) + x * sin(half - a));
  return (f * (step / 2) > half ? x : edge) + grow;
}
export const crown = (u: number, v: number, grow = 0) =>
  hypot(u - SUN.u, v - SUN.v) < Math.max(SUN.r + grow, flame(atan2(v - SUN.v, u - SUN.u), grow));
export const within = (b: Box, u: number, v: number) => u > b.u0 && u < b.u1 && v > b.v0 && v < b.v1;

/** Glass from the smalt kilns, darkest first within a family. `gilt` is gold leaf under glass. */
export const SMALT = {
  ink: "#0b1226", night: "#0c1a40", navy: "#0f2558", ultra: "#15378c", cobalt: "#1a4fb4", azure: "#2b7fd4", sky: "#5fb0e6", ice: "#b2dcee",
  petrol: "#0c4660", teal: "#11798a", turq: "#1fa89f", mint: "#68cfba", foam: "#b9ead8",
  maroon: "#570e18", crimson: "#94161d", cinnabar: "#c5251a", vermil: "#e4421d", orange: "#f26b26", amber: "#f8982c", yellow: "#ffc440", lemon: "#ffe291",
  bone: "#e2d6ba", ivory: "#f6ebd2", white: "#fffaf0", slate: "#3a4a66", steel: "#6c7f98",
  gilt: "#ffcc6b", rose: "#ffb366", pale: "#ffe099", bronze: "#db9e52",
} as const;
export type Smalt = keyof typeof SMALT;
export const SMALTS = Object.keys(SMALT) as Smalt[];
export const isGold = (i: number) => i >= SMALTS.indexOf("gilt");
