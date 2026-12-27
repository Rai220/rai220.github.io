import type { V3 } from "./math";

/** Where things stand, in world metres. The terrain is baked around these places too. */

/** The valley axis wanders gently from side to side. */
export const axis = (z: number) =>
  46 * Math.sin(z / 330 + 0.4) + 22 * Math.sin(z / 148 + 2);

/** Top of the crag, between the wanderer's boots. */
export const CRAG: V3 = [0.62, 189.1, 1.2];
/**
 * The footpath: along a shoulder under the clouds, then in bends down to the salt flat.
 * The whole journey can be seen from its upper part.
 */
export const TRAIL: V3[] = [
  [-160, 135, -180], [-156, 131.5, -205], [-151.5, 128, -230], [-147, 124, -255], [-142, 119.5, -280], [-135, 114, -303],
  [-122, 107.5, -322], [-104, 100.5, -338], [-90, 93, -358], [-86, 86, -384], [-92, 79.5, -415], [-88, 73, -446], [-70, 67, -478],
  [-48, 62, -508], [-36, 58.5, -540], [-40, 55, -575], [-34, 51.5, -612], [-36, 46.5, -650],
];
/** Underside of the cloud the camera falls through between the summit and the valley. */
export const DECK = 149.5;
/** The stretch he walks while the reader is with him. */
export const WALK: [number, number][] = TRAIL.slice(0, 8).map(([x, , z]) => [x, z]);
/** Centre of the salt flat, a dry lake bed as level as a table. */
export const FLAT: V3 = [-38, 45, -770];
/**
 * Middle of the gallery in the dunes. Works and masts stand in one line across the valley (along x), which is kept
 * level here, and the sand in front of it (towards -z) is smooth for their long shadows.
 */
export const LINE: V3 = [8, 31, -1166];
/** Plaza of the mosaic, facing down the valley (towards -z). */
export const PLAZA: V3 = [8, 25, -1408];
/** Foot of the screen of the open-air cinema, on the terrace between the wall and the camp, and the way it looks. */
export const CINEMA: [x: number, z: number] = [31, -1466],
  SHOW = -0.36;
/** Metres a point lies in front of that screen, below 0 behind it. */
export const before = ([x, , z]: V3) => (CINEMA[0] - x) * Math.sin(SHOW) + (CINEMA[1] - z) * Math.cos(SHOW);
/** Camp on the northern shore, low enough to be mirrored; the water level of the lake is 0. */
export const CAMP: V3 = [36, 1.05, -1546];
export const LAKE: V3 = [54, 0, -1672];
/** The last bends of the footpath, from the camp up to the ridge: z from, z to, and where it runs. */
export const BENDS = [-1546, -1477] as const;
export const trailX = (z: number) => {
  const u = z - BENDS[0];
  return 42 - 13 * Math.sin(u * 0.19) + 0.12 * u;
};
