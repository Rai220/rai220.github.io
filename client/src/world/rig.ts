import { add, atan2, clamp, cross, dot, hypot, norm, sqrt, sub, type M4, type V3 } from "./math";

/** Matrix whose -y runs from `a` to `b` and whose -z leans towards `pole`: one straight limb. */
export function limbMatrix(o: M4, a: V3, b: V3, pole: V3) {
  const y = norm(sub(a, b));
  let z = add(pole, y, -dot(pole, y));
  z = norm([-z[0], -z[1], -z[2]]);
  const x = cross(y, z);
  o.set([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]);
  return o;
}
/** Joint position of a two-bone chain bending towards `pole`. */
export function joint(a: V3, c: V3, upper: number, lower: number, pole: V3): V3 {
  const d = sub(c, a),
    full = hypot(...d),
    l = clamp(full, Math.abs(upper - lower) + 1e-3, upper + lower - 1e-3),
    u = norm(d),
    along = (upper * upper + l * l - lower * lower) / (2 * l),
    out = sqrt(Math.max(0, upper * upper - along * along)),
    side = norm(add(pole, u, -dot(pole, u)));
  return [0, 1, 2].map((i) => a[i] + u[i] * along + side[i] * out) as V3;
}
/** Where the limb really ends when the target is out of reach. */
export function reach(a: V3, c: V3, length: number): V3 {
  const d = sub(c, a),
    l = hypot(...d);
  return l <= length ? c : add(a, d, length / l);
}
export const heading = (dx: number, dz: number) => atan2(-dx, -dz);
/** The shorter way round from one heading to another. */
export const turnTo = (a: number, b: number) => atan2(Math.sin(b - a), Math.cos(b - a));
export const forward = (yaw: number): V3 => [-Math.sin(yaw), 0, -Math.cos(yaw)];
export const right = (yaw: number): V3 => [Math.cos(yaw), 0, -Math.sin(yaw)];

export interface Step {
  at: V3;
  yaw: number;
  pitch: number;
  /** Sideways lean of the ground under it. */
  roll?: number;
  /** 1 while the foot carries weight. */
  down: number;
}
/** A path by distance: position on the plan and direction of travel. */
export type Track = (s: number) => { x: number; z: number; yaw: number };

/** Smooth track through points, measured in metres along the way. Runs straight on at both ends. */
export function path(points: [number, number][]): Track & { total: number } {
  const xs: number[] = [],
    zs: number[] = [],
    at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 48; k++) {
      const t = k / 48,
        f = (q: 0 | 1) =>
          0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
      xs.push(f(0));
      zs.push(f(1));
    }
  }
  const end = points[points.length - 1];
  xs.push(end[0]);
  zs.push(end[1]);
  const far = [0];
  for (let i = 1; i < xs.length; i++) far.push(far[i - 1] + hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  const length = far[far.length - 1],
    point = (s: number) => {
      let lo = 0,
        hi = far.length - 2;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (far[m] <= s) lo = m;
        else hi = m - 1;
      }
      const t = (s - far[lo]) / (far[lo + 1] - far[lo]);
      return [xs[lo] + (xs[lo + 1] - xs[lo]) * t, zs[lo] + (zs[lo + 1] - zs[lo]) * t];
    };
  const track = (s: number) => {
    const p = point(s),
      a = point(s - 0.6),
      b = point(s + 0.6);
    return { x: p[0], z: p[1], yaw: heading(b[0] - a[0], b[1] - a[1]) };
  };
  return Object.assign(track, { total: length });
}

/**
 * Footfall for a walker that has travelled `s` metres. A foot stays exactly where it
 * landed for the whole of its stance, so nothing ever slides.
 */
export function footfall(
  s: number,
  track: Track,
  ground: (x: number, z: number) => number,
  {
    stride,
    offset,
    side,
    ahead = 0,
    lift,
    duty = 0.62,
    ankle,
    roll = 1,
  }: {
    stride: number;
    offset: number;
    side: number;
    ahead?: number;
    lift: number;
    duty?: number;
    ankle: number;
    roll?: number;
  },
): Step {
  const u = s / stride + offset,
    cycle = Math.floor(u),
    f = u - cycle;
  const plant = (n: number) => {
    const p = track((n + duty / 2 - offset) * stride + ahead),
      r = right(p.yaw),
      x = p.x + r[0] * side,
      z = p.z + r[2] * side;
    return { x, z, y: ground(x, z), yaw: p.yaw };
  };
  const a = plant(cycle);
  if (f < duty) {
    // Heel lands first, the sole flattens, then the heel peels off.
    const heel = 1 - clamp(f / 0.1),
      toe = clamp((f - duty + 0.17) / 0.17);
    return {
      at: [a.x, a.y + ankle + toe * toe * 0.055 * roll, a.z],
      yaw: a.yaw,
      pitch: (heel * 0.3 - toe * toe * 0.62) * roll,
      down: 1,
    };
  }
  const b = plant(cycle + 1),
    q = (f - duty) / (1 - duty),
    e = q * q * (3 - 2 * q),
    arc = Math.sin(Math.PI * q);
  return {
    at: [
      a.x + (b.x - a.x) * e,
      a.y + (b.y - a.y) * e + ankle + arc * lift + (1 - q) ** 2 * 0.055 * roll,
      a.z + (b.z - a.z) * e,
    ],
    yaw: a.yaw + (b.yaw - a.yaw) * e,
    pitch: (-0.62 * (1 - q) ** 2 + 0.3 * q * q) * roll,
    down: 0,
  };
}
