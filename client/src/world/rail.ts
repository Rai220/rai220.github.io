import type { View } from "./engine";
import { add, atan2, clamp, cos, hypot, mix3, norm, PI, sin, sub, type V3 } from "./math";

/** A place in the document: a section and how far through it the reader is (0 top, 1 bottom). */
export type Anchor = [section: string, at: number];

/** One camera position. Angles are in degrees; yaw 0 looks down the valley, 180 looks back up. */
export interface Knot {
  at: Anchor;
  eye: V3;
  yaw: number;
  pitch: number;
  fov: number;
  shift?: [number, number];
  roll?: number;
  /** 0 dawn, 1 morning, 2 noon, 3 gold, 4 dusk, 5 night */
  mood: number;
  /** Cloud sea opacity and whiteout inside it. */
  sea?: number;
  white?: number;
  /** Darkens (-1) or lightens (1) the side of the picture that carries text. */
  veil?: number;
  /** 1 keeps the veil to the bottom corner, 0 runs it along the whole side. */
  corner?: number;
  /** Come to rest here instead of flying through. */
  rest?: boolean;
}
/** What a moment on the rail amounts to. */
export interface Frame {
  view: View;
  mood: number;
  sea: number;
  white: number;
  veil: number;
  corner: number;
}

/** Eases from one camera to another, turning the shorter way round. */
export function mixView(a: View, b: View, t: number): View {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const da = norm(sub(a.at, a.eye)),
    db = norm(sub(b.at, b.eye)),
    eye = mix3(a.eye, b.eye, t),
    lerp = (p = 0, q = 0) => p + (q - p) * t;
  return {
    eye,
    at: add(eye, norm(mix3(da, db, t)), 50),
    fov: lerp(a.fov, b.fov),
    roll: lerp(a.roll, b.roll),
    shift: [lerp(a.shift?.[0], b.shift?.[0]), lerp(a.shift?.[1], b.shift?.[1])],
  };
}

const FIELDS = 14;
const pack = (k: Knot) => [
  ...k.eye, k.yaw, k.pitch, k.fov, k.shift?.[0] ?? 0, k.shift?.[1] ?? 0, k.roll ?? 0, k.mood, k.sea ?? 0, k.white ?? 0, k.veil ?? 0, k.corner ?? 0,
];

/** Yaw and pitch that look from one point at another; `near` picks the closest full turn. */
export function towards(eye: V3, target: V3, near = 0): { yaw: number; pitch: number } {
  const d = sub(target, eye),
    pitch = (atan2(d[1], hypot(d[0], d[2])) * 180) / PI;
  let yaw = (atan2(d[0], -d[2]) * 180) / PI;
  while (yaw - near > 180) yaw -= 360;
  while (yaw - near < -180) yaw += 360;
  return { yaw, pitch };
}

/**
 * Cubic path through the knots by scroll position. The camera flies between places and
 * settles wherever a knot says `rest`, so text is read against a calm picture.
 */
export class Rail {
  private s: number[] = [];
  private v: number[][] = [];
  private m: number[][] = [];
  constructor(private knots: () => Knot[]) {}

  /** Call after layout changes. `locate` turns an anchor into a scroll position in pixels. */
  measure(locate: (a: Anchor) => number) {
    const rows = this.knots().map((k) => ({ s: locate(k.at), k, v: pack(k) })).sort((a, b) => a.s - b.s);
    // Neighbouring scenes may describe the same heading a full turn apart.
    // Unwrap before finding the tangents, so e.g. 289° to 9° keeps turning
    // across north instead of spinning backwards over the salt flat.
    for (let i = 1; i < rows.length; i++) {
      const angles = rows[i].v, previous = rows[i - 1].v[3];
      while (angles[3] - previous > 180) angles[3] -= 360;
      while (angles[3] - previous < -180) angles[3] += 360;
    }
    this.s = rows.map((r) => r.s);
    this.v = rows.map((r) => r.v);
    this.m = rows.map((r, i) => {
      const a = rows[i - 1],
        b = rows[i + 1];
      if (r.k.rest || !a || !b) return new Array(FIELDS).fill(0);
      // Tangents that never overshoot: a value that turns around here turns gently.
      return r.v.map((v, q) => {
        const h0 = r.s - a.s || 1,
          h1 = b.s - r.s || 1,
          d0 = (v - a.v[q]) / h0,
          d1 = (b.v[q] - v) / h1;
        return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
      });
    });
  }
  at(s: number): Frame {
    const n = this.s.length;
    let i = 0;
    while (i < n - 2 && s > this.s[i + 1]) i++;
    const h = this.s[i + 1] - this.s[i] || 1,
      t = clamp((s - this.s[i]) / h),
      t2 = t * t,
      t3 = t2 * t;
    const o = this.v[i].map(
      (a, q) =>
        a * (2 * t3 - 3 * t2 + 1) + this.v[i + 1][q] * (3 * t2 - 2 * t3) + h * (this.m[i][q] * (t3 - 2 * t2 + t) + this.m[i + 1][q] * (t3 - t2)),
    );
    const yaw = (o[3] * PI) / 180,
      pitch = (o[4] * PI) / 180;
    return {
      view: {
        eye: [o[0], o[1], o[2]],
        at: [o[0] + sin(yaw) * cos(pitch) * 50, o[1] + sin(pitch) * 50, o[2] - cos(yaw) * cos(pitch) * 50],
        fov: o[5],
        shift: [o[6], o[7]],
        roll: o[8],
      },
      mood: o[9],
      sea: clamp(o[10]),
      white: clamp(o[11]),
      veil: clamp(o[12], -1, 1),
      corner: clamp(o[13]),
    };
  }
}
