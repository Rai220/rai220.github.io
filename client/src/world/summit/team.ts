import { abs, add, clamp, cos, floor, hypot, max, min, mix, PI, sin, sqrt, TAU, type V3 } from "../math";
import { footfall, forward, heading, joint, right, type Track } from "../rig";

/** Top of a letter in metres: left and right end, height, front edge, and how far it reaches back. */
export interface Ledge {
  left: number;
  right: number;
  top: number;
  front: number;
  depth: number;
}

/** Everything is measured on somebody of our hero's build; this is his stride, two steps long, and his pace. */
const STRIDE = 1.1,
  PACE = 0.78,
  THIGH = 0.45,
  SHIN = 0.44,
  /** The boot: length behind and before the ankle, half its height. */
  HEEL = 0.1,
  TOE = 0.19,
  SOLE = 0.05,
  /** The rope is tied in at the belt. */
  BELT = 0.98,
  /** Where the hand holds the pole, and how long the pole is. */
  GRIP = 1.02,
  POLE = 1.3,
  /** How close to the edge they walk, and how wide they take the corners. */
  INSET = 0.42,
  BEND = 1.3,
  /** Pieces of a body, and at most of the rope to the next one. */
  BODY = 13,
  LINKS = 6;

/**
 * A rope team on its way round the top of a letter, in single file. All of it is made of straight pieces
 * between two points, so it has the right outline from every side while it turns the corner.
 */
export class Team {
  /** For every piece both ends, each with half its thickness, in metres. */
  readonly pieces: Float32Array;
  count = 0;
  constructor(most: number) {
    this.pieces = new Float32Array((most * BODY + (most - 1) * LINKS) * 8);
  }

  /** Six seconds after sunrise the team is in the middle of the front edge. `apart` is the distance from one to the next. */
  walk(time: number, on: Ledge, people: number, apart: number) {
    const width = people * apart + 1.3,
      size = (on.right - on.left) / width,
      way = round(width, on.depth / size),
      lead = (width + (people - 1) * apart) / 2 - INSET - BEND + (time - 6) * PACE,
      belts: V3[] = [];
    this.count = 0;
    const { pieces } = this,
      end = (o: number, p: V3, thick: number) => {
        pieces[o] = on.left + p[0] * size;
        pieces[o + 1] = on.top + p[1] * size;
        pieces[o + 2] = on.front + p[2] * size;
        pieces[o + 3] = thick * size;
      },
      put: Put = (a, b, thick, thin = thick) => {
        const o = this.count++ * 8;
        end(o, a, thick);
        end(o + 4, b, thin);
      };
    for (let i = 0; i < people; i++) belts.push(wanderer(lead - i * apart, way, put));
    for (let i = 1; i < people; i++) rope(belts[i], belts[i - 1], apart * 1.035, put);
  }
}

/** The way round, clockwise from above: a rectangle with rounded corners that starts at the left end of the front edge. */
function round(width: number, depth: number): Track {
  const w = width - 2 * (INSET + BEND),
    d = max(0.1, depth - 2 * (INSET + BEND)),
    arc = (BEND * PI) / 2,
    lap = 2 * (w + d) + 4 * arc;
  return (s) => {
    s = ((s % lap) + lap) % lap;
    // Side by side, each with the corner at its end: where it starts, and which way it runs.
    let x = INSET + BEND,
      z = -INSET,
      dx = 1,
      dz = 0;
    for (let side = 0; ; side++) {
      const straight = side % 2 ? d : w,
        k = min(s, straight),
        a = clamp((s - straight) / BEND, 0, PI / 2),
        go = k + sin(a) * BEND,
        aside = (1 - cos(a)) * BEND;
      // To the left of ahead lies (dz, -dx).
      x += dx * go + dz * aside;
      z += dz * go - dx * aside;
      s -= straight + arc;
      if (s <= 0 || side === 3) return { x, z, yaw: heading(dx, dz) + a };
      [dx, dz] = [dz, -dx];
    }
  };
}

type Put = (a: V3, b: V3, thick: number, thin?: number) => void;

/** One of the team after `s` metres of the way: head like a television, aerial, backpack, a pole in the right hand. Returns his belt. */
function wanderer(s: number, way: Track, put: Put): V3 {
  const { x, z, yaw } = way(s),
    ahead = forward(yaw),
    aside = right(yaw),
    flat = () => 0,
    turn = (s / STRIDE) * TAU,
    /** A point of the body: to the right, up, forwards. */
    at = (r: number, y: number, f: number): V3 => [x + aside[0] * r + ahead[0] * f, y, z + aside[2] * r + ahead[2] * f],
    // The body rides highest over a leg that stands straight, and sinks with both feet on the ground.
    hip = 0.925 + 0.022 * cos(2 * turn - 0.62 * TAU),
    neck = hip + 0.52;
  for (const k of [0, 1]) {
    const side = k ? 0.1 : -0.1,
      { at: ankle, pitch, yaw: toes } = footfall(s, way, flat, { stride: STRIDE, offset: k / 2, side, lift: 0.1, ankle: 0.085 }),
      // It rolls over heel and toe, and neither of them ever goes into the stone.
      low = 0.035 + SOLE + sin(abs(pitch)) * (pitch < 0 ? TOE : HEEL);
    ankle[1] = max(ankle[1], low);
    const top = at(side, hip, 0),
      knee = joint(top, ankle, THIGH, SHIN, ahead),
      sole = forward(toes),
      along = (m: number): V3 => [ankle[0] + sole[0] * cos(pitch) * m, ankle[1] - 0.035 + sin(pitch) * m, ankle[2] + sole[2] * cos(pitch) * m];
    put(top, knee, 0.085, 0.065);
    put(knee, ankle, 0.065, 0.055);
    put(along(-HEEL), along(TOE), SOLE);
  }
  put(at(0, hip - 0.06, 0), at(0, neck + 0.04, 0.09), 0.11, 0.12);
  put(at(0, hip + 0.08, -0.17), at(0, hip + 0.56, -0.11), 0.125, 0.135);
  put(at(0, neck + 0.05, 0.12), at(0, neck + 0.41, 0.12), 0.225);
  put(at(0.1, neck + 0.39, 0.08), at(0.12, neck + 0.77, -0.02), 0.012);
  // The pole goes down together with the left foot and stands still until he has passed it.
  const { at: tip } = footfall(s, way, flat, { stride: STRIDE, offset: 0, side: 0.27, ahead: 0.36, lift: 0.12, duty: 0.58, ankle: 0, roll: 0 }),
    lead = (tip[0] - x) * ahead[0] + (tip[2] - z) * ahead[2],
    reach = 0.27 + (lead - 0.36) * 0.35,
    away = (tip[0] - x) * aside[0] + (tip[2] - z) * aside[2],
    hand = at(away, 0, reach);
  hand[1] = tip[1] + sqrt(GRIP ** 2 - hypot(hand[0] - tip[0], hand[2] - tip[2]) ** 2);
  put(at(0.15, neck - 0.05, 0.07), hand, 0.06, 0.05);
  put(tip, [0, 1, 2].map((i) => mix(tip[i], hand[i], POLE / GRIP)) as V3, 0.014);
  // The other arm swings against the leg on its side.
  put(at(-0.15, neck - 0.05, 0.07), at(-0.19, neck - 0.56, 0.1 - 0.2 * cos(turn)), 0.055);
  return at(0, hip - 0.925 + BELT, 0);
}

/** Hangs `length` metres of rope between two belts. Where the way bends it sags deeper, but never into the stone. */
function rope(a: V3, b: V3, length: number, put: Put) {
  const span = hypot(b[0] - a[0], b[2] - a[2]),
    sag = sqrt(max(0, length - span) * span * 0.375),
    links = min(LINKS, floor(length * 1.95)),
    point = (i: number): V3 => {
      const t = i / links,
        p = add(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t);
      return [p[0], max(0.03, p[1] - 4 * sag * t * (1 - t)), p[2]];
    };
  for (let i = 0; i < links; i++) put(point(i), point(i + 1), 0.012);
}
