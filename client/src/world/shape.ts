import { abs, cos, cross, hypot, max, min, norm, PI, pose, mat4, mul, sin, sub, TAU, apply, type M4, type V3 } from "./math";

type P2 = [number, number];
/** Cross-section of a hull: its middle and two half axes. `e` above 2 squares it off. */
export interface Ring {
  at: V3;
  a: V3;
  b: V3;
  e?: number;
}
export interface Paint {
  color: V3;
  /** 0 is cloth, 1 is polished enamel. */
  gloss?: number;
  /** Light given off, on top of the painted colour. */
  glow?: number;
  /** Distance in metres from the nearest joint between panels, engraved as a fine dark line. Asked in the part's own frame. */
  seam?: (p: V3) => number;
}
interface Place {
  at?: V3;
  /** Pitch, yaw, roll in radians. */
  turn?: V3;
}
/** Cross-section of a loft: height, half width, half depth in front and behind, middle in x and z. */
export type Row = [y: number, rx: number, front: number, back: number, x?: number, z?: number];

/** Half width, half depth in front and behind, and middle of a loft at a height, along a smooth curve through its rows. */
function section(rows: Row[], y: number): number[] {
  let i = 0;
  while (i < rows.length - 2 && y > rows[i + 1][0]) i++;
  const last = rows.length - 1,
    p = rows[max(0, i - 1)],
    q = rows[i],
    r = rows[min(last, i + 1)],
    s = rows[min(last, i + 2)],
    t = max(0, min(1, (y - q[0]) / (r[0] - q[0]))),
    out = [0, 0, 0, 0, 0];
  for (let k = 1; k < 6; k++) {
    const e = p[k] ?? 0, f = q[k] ?? 0, g = r[k] ?? 0, h = s[k] ?? 0;
    out[k - 1] = 0.5 * (2 * f + (g - e) * t + (2 * e - 5 * f + 4 * g - h) * t * t + (3 * f - e - 3 * g + h) * t * t * t);
  }
  return out;
}
/** Point on a loft at a height and an angle: 0 is +x, a quarter turn is +z. `lift` raises it off the surface. */
export function skin(rows: Row[], y: number, a: number, square = 2.4, lift = 0): V3 {
  const c = section(rows, y),
    u = cos(a),
    v = sin(a),
    k = 2 / square;
  return [c[3] + (c[0] + lift) * Math.sign(u) * Math.abs(u) ** k, y, c[4] + (c[v < 0 ? 1 : 2] + lift) * Math.sign(v) * Math.abs(v) ** k];
}

/**
 * Collects parts modelled in code into one mesh. Each part belongs to a bone, so a
 * whole character is a single draw call. Normals are averaged by area, which keeps
 * large faces flat and lets only the rounded edges catch the light.
 */
export class Shape {
  /** x y z, nx ny nz, r g b, gloss, glow, bone */
  data: number[] = [];
  /** Beside every vertex: metres to the nearest seam, and the share of open sky it sees. */
  fine: number[] = [];
  index: number[] = [];
  /** Vertices that are corners of a printed label: 1 top left, 2 top right, 3 bottom left, 4 bottom right. */
  labels = new Map<number, number>();
  private paint: Omit<Required<Paint>, "seam"> & Pick<Paint, "seam"> = { color: [1, 1, 1], gloss: 0.2, glow: 0 };
  private bone = 0;
  private frame: M4 | null = null;

  /** `detail` scales how finely round parts are divided. */
  constructor(readonly detail = 1) {}
  private seg(n: number, least = 6) {
    return max(least, Math.round(n * this.detail));
  }

  use(paint: Paint) {
    this.paint = { gloss: 0.2, glow: 0, ...paint };
    return this;
  }
  on(bone: number) {
    this.bone = bone;
    return this;
  }
  /** Everything built inside `fn` is placed by this transform. */
  group({ at = [0, 0, 0], turn = [0, 0, 0] }: Place, fn: () => void) {
    const before = this.frame,
      m = pose(mat4(), at[0], at[1], at[2], turn[1], turn[0], turn[2]);
    this.frame = before ? mul(mat4(), before, m) : m;
    fn();
    this.frame = before;
    return this;
  }
  mesh(points: V3[], faces: number[], { at = [0, 0, 0], turn }: Place = {}) {
    // Plain numbers in flat arrays: a whole character passes through here while the page starts.
    const m = pose(mat4(), at[0], at[1], at[2], turn?.[1], turn?.[0], turn?.[2]),
      f = this.frame,
      count = points.length,
      p = new Float64Array(count * 3),
      n = new Float64Array(count * 3),
      base = this.data.length / 12,
      { color, gloss, glow, seam } = this.paint;
    for (let i = 0, o = 0; i < count; i++, o += 3) {
      const [a, b, c] = points[i];
      let x = m[0] * a + m[4] * b + m[8] * c + m[12],
        y = m[1] * a + m[5] * b + m[9] * c + m[13],
        z = m[2] * a + m[6] * b + m[10] * c + m[14];
      if (f) {
        const q = f[0] * x + f[4] * y + f[8] * z + f[12],
          r = f[1] * x + f[5] * y + f[9] * z + f[13];
        z = f[2] * x + f[6] * y + f[10] * z + f[14];
        x = q;
        y = r;
      }
      p[o] = x;
      p[o + 1] = y;
      p[o + 2] = z;
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] * 3,
        b = faces[i + 1] * 3,
        c = faces[i + 2] * 3,
        ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2],
        vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2],
        x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z;
      n[b] += x; n[b + 1] += y; n[b + 2] += z;
      n[c] += x; n[c + 1] += y; n[c + 2] += z;
      this.index.push(base + faces[i], base + faces[i + 1], base + faces[i + 2]);
    }
    for (let i = 0, o = 0; i < count; i++, o += 3) {
      const l = 1 / (Math.sqrt(n[o] * n[o] + n[o + 1] * n[o + 1] + n[o + 2] * n[o + 2]) || 1);
      this.data.push(p[o], p[o + 1], p[o + 2], n[o] * l, n[o + 1] * l, n[o + 2] * l, color[0], color[1], color[2], gloss, glow, this.bone);
      this.fine.push(seam ? seam(points[i]) : 1, 1);
    }
    return this;
  }

  /** First hit of a ray running along -side*x at this height and depth, on what is built so far. */
  flank(side: number, y: number, z: number, lift: number): V3 | null {
    let best: V3 | null = null,
      top = -Infinity;
    const d = this.data;
    for (let i = 0; i < this.index.length; i += 3) {
      const [a, b, c] = [this.index[i] * 12, this.index[i + 1] * 12, this.index[i + 2] * 12],
        e = (d[b + 1] - d[a + 1]) * (d[c + 2] - d[a + 2]) - (d[c + 1] - d[a + 1]) * (d[b + 2] - d[a + 2]);
      if (Math.abs(e) < 1e-9) continue;
      const u = ((y - d[a + 1]) * (d[c + 2] - d[a + 2]) - (d[c + 1] - d[a + 1]) * (z - d[a + 2])) / e,
        v = ((d[b + 1] - d[a + 1]) * (z - d[a + 2]) - (y - d[a + 1]) * (d[b + 2] - d[a + 2])) / e;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const x = d[a] + u * (d[b] - d[a]) + v * (d[c] - d[a]);
      if (x * side <= top) continue;
      top = x * side;
      const n = norm([3, 4, 5].map((k) => d[a + k] + u * (d[b + k] - d[a + k]) + v * (d[c + k] - d[a + k])) as V3);
      best = [x + n[0] * lift, y + n[1] * lift, z + n[2] * lift];
    }
    return best;
  }
  vertex(p: V3, n: V3) {
    const { color, gloss, glow } = this.paint;
    this.data.push(...p, ...n, ...color, gloss, glow, this.bone);
    this.fine.push(1, 1);
  }
  /** A flat label, its corners in reading order. The text comes from the row given by the actor. */
  label(corners: [V3, V3, V3, V3]) {
    const at = this.data.length / 12;
    this.mesh(corners, [0, 2, 1, 1, 2, 3]);
    corners.forEach((_, i) => this.labels.set(at + i, i + 1));
    return this;
  }

  /**
   * Shell over a stack of cross-sections, like the hull of a boat. `square` 2 is an ellipse, 4 nearly a box.
   * Each end closes in a dome of that height, or below 0 turns inwards as an open edge of that thickness.
   */
  loft(rows: Row[], place: Place = {}, { segments = 24, steps = 3, square = 2.4, low = 0.012, high = 0.012 } = {}) {
    segments = this.seg(segments, 8);
    steps = this.seg(steps, 1);
    const points: V3[] = [],
      faces: number[] = [],
      rings: number[] = [],
      power = 2 / square,
      // The outline is the same at every height, only its size changes.
      round = (v: number) => Math.sign(v) * Math.abs(v) ** power,
      xs = Array.from({ length: segments }, (_, i) => round(cos((i / segments) * TAU))),
      zs = Array.from({ length: segments }, (_, i) => round(sin((i / segments) * TAU)));
    const ring = (y: number, k: number, lift: number, dy: number) => {
      rings.push(points.length);
      const [rx, front, back, cx, cz] = section(rows, y),
        mid = cz + (back - front) / 2;
      for (let i = 0; i < segments; i++) {
        const z = cz + ((zs[i] < 0 ? front : back) + lift) * zs[i];
        points.push([cx + (rx + lift) * xs[i] * k, y + dy, mid + (z - mid) * k]);
      }
    };
    const end = (y: number, h: number, up: number) => {
      const n = this.seg(4, 2),
        list: (() => void)[] = [];
      if (h > 0) for (let i = 1; i <= n; i++) { const a = (i / n) * (PI / 2); list.push(() => ring(y, max(0.004, cos(a)), 0, up * sin(a) * h)); }
      else for (const [lift, dy] of [[-0.35, 0.25], [-1, 0], [-1.1, -3]]) list.push(() => ring(y, 1, -lift * h, up * dy * -h));
      return up > 0 ? list : list.reverse();
    };
    end(rows[0][0], low, -1).forEach((f) => f());
    for (let i = 0; i < rows.length - 1; i++)
      for (let k = 0; k < steps; k++) ring(rows[i][0] + ((rows[i + 1][0] - rows[i][0]) * k) / steps, 1, 0, 0);
    ring(rows[rows.length - 1][0], 1, 0, 0);
    end(rows[rows.length - 1][0], high, 1).forEach((f) => f());
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < segments; i++) {
        const a = rings[j] + i,
          b = rings[j] + ((i + 1) % segments),
          c = rings[j + 1] + i,
          d = rings[j + 1] + ((i + 1) % segments);
        faces.push(a, c, d, a, d, b);
      }
    return this.mesh(points, faces, place);
  }
  /** Flat belt along a path, `outs` say which way is up from the surface under it. */
  band(path: V3[], outs: V3[], width: number, thick: number, place: Place = {}) {
    const points: V3[] = [],
      faces: number[] = [],
      w = width / 2,
      h = thick,
      profile: P2[] = [[-w, -h * 0.4], [-w, h * 0.55], [-w * 0.86, h], [w * 0.86, h], [w, h * 0.55], [w, -h * 0.4]],
      n = profile.length;
    path.forEach((p, i) => {
      const t = norm(sub(path[min(path.length - 1, i + 1)], path[max(0, i - 1)])),
        side = norm(cross(outs[i], t)),
        up = cross(t, side);
      for (const [a, b] of profile) points.push([p[0] + side[0] * a + up[0] * b, p[1] + side[1] * a + up[1] * b, p[2] + side[2] * a + up[2] * b]);
    });
    for (let i = 0; i < path.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = i * n + j,
          b = i * n + ((j + 1) % n);
        faces.push(a, a + n, b + n, a, b + n, b);
      }
    return this.mesh(points, faces, place);
  }

  /** Box with rounded edges. `taper` scales the top, `belly` swells the middle; `n` 0 only planes the edges off. */
  box(
    w: number,
    h: number,
    d: number,
    r: number,
    place: Place = {},
    look: { taper?: number; taperZ?: number; belly?: number; n?: number; lean?: number } = {},
  ) {
    if (look.n === 0) return this.beam(w, h, d, min(r, w / 2, h / 2) * 0.6, place);
    const { taper = 1, belly = 0, lean = 0 } = look,
      taperZ = look.taperZ ?? taper,
      n = this.seg(look.n ?? 3, 1);
    r = min(r, w / 2, h / 2, d / 2);
    const ts: P2[] = [];
    for (let i = 0; i <= n; i++) ts.push([-1 + i / n, -1]);
    for (let i = 0; i <= n; i++) ts.push([i / n, 1]);
    const k = ts.length,
      half: V3 = [w / 2 - r, h / 2 - r, d / 2 - r],
      points: V3[] = [],
      faces: number[] = [],
      seen = new Map<number, number>();
    const put = (q: V3, s: V3) => {
      // Neighbouring faces share the points on their common edge.
      const key = (((Math.round(q[0] * 500) + 500) * 1001 + Math.round(q[1] * 500) + 500) * 1001 + Math.round(q[2] * 500) + 500) * 8 + (s[0] > 0 ? 4 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 1 : 0);
      let id = seen.get(key);
      if (id === undefined) {
        const e = q.map((v) => Math.tan((v * PI) / 4)) as V3,
          l = hypot(...e),
          v = e.map((c, a) => (c / l) * r + s[a] * half[a]) as V3,
          t = v[1] / h + 0.5,
          swell = 1 + belly * (1 - (2 * t - 1) ** 2);
        v[0] *= (1 + (taper - 1) * t) * swell;
        v[2] = v[2] * (1 + (taperZ - 1) * t) * swell + lean * t;
        seen.set(key, (id = points.length));
        points.push(v);
      }
      return id;
    };
    for (let axis = 0; axis < 3; axis++)
      for (const side of [-1, 1]) {
        const ids: number[] = [];
        for (const [v, sv] of ts)
          for (const [u, su] of ts) {
            const q: V3 = [0, 0, 0],
              s: V3 = [0, 0, 0];
            q[axis] = s[axis] = side;
            q[(axis + 1) % 3] = u;
            s[(axis + 1) % 3] = su;
            q[(axis + 2) % 3] = v;
            s[(axis + 2) % 3] = sv;
            ids.push(put(q, s));
          }
        for (let j = 0; j < k - 1; j++)
          for (let i = 0; i < k - 1; i++) {
            const a = ids[j * k + i],
              b = ids[j * k + i + 1],
              c = ids[(j + 1) * k + i],
              e = ids[(j + 1) * k + i + 1];
            if (side > 0) faces.push(a, b, e, a, e, c);
            else faces.push(a, e, b, a, c, e);
          }
      }
    return this.mesh(points, faces, place);
  }

  /** Revolves a profile of [radius, height] points. Sharp corners stay sharp. */
  lathe(profile: P2[], place: Place = {}, segments = 20, squash = 1) {
    segments = this.seg(segments);
    const points: V3[] = [],
      faces: number[] = [],
      rows: number[] = [];
    const ring = ([r, y]: P2) => {
      const at = points.length;
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * TAU;
        points.push([cos(a) * r, y, sin(a) * r * squash]);
      }
      return at;
    };
    const dir = (i: number): P2 => {
      const a = profile[i],
        b = profile[i + 1],
        l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    for (let i = 0; i < profile.length - 1; i++) {
      const crease = i > 0 && dir(i - 1)[0] * dir(i)[0] + dir(i - 1)[1] * dir(i)[1] < 0.72;
      if (i === 0 || crease) rows.push(ring(profile[i]));
      const a = rows[rows.length - 1],
        b = ring(profile[i + 1]);
      rows.push(b);
      for (let q = 0; q < segments; q++) {
        const r = (q + 1) % segments;
        faces.push(a + q, b + q, b + r, a + q, b + r, a + r);
      }
    }
    return this.mesh(points, faces, place);
  }
  ball(r: number, place: Place = {}, n = 10, [sx, sy, sz]: V3 = [1, 1, 1]) {
    const p: P2[] = [];
    n = this.seg(n, 4);
    for (let i = 0; i <= n; i++) {
      const a = -PI / 2 + (i / n) * PI;
      p.push([max(1e-4, cos(a) * r), sin(a) * r]);
    }
    const at = this.data.length;
    this.lathe(p, place, (n * 2) / this.detail);
    if (sx !== 1 || sy !== 1 || sz !== 1) this.stretch(at, place.at ?? [0, 0, 0], [sx, sy, sz]);
    return this;
  }
  private stretch(from: number, at: V3, s: V3) {
    const c = this.frame ? apply(this.frame, at) : at;
    for (let i = from; i < this.data.length; i += 12) {
      const n: V3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        this.data[i + k] = c[k] + (this.data[i + k] - c[k]) * s[k];
        n[k] = this.data[i + 3 + k] / s[k];
      }
      norm(n).forEach((v, k) => (this.data[i + 3 + k] = v));
    }
  }
  /** Straight limb with rounded ends, from the origin down to -length. */
  limb(r0: number, r1: number, length: number, place: Place = {}, n = 4, segments = 16) {
    const p: P2[] = [];
    n = this.seg(n, 2);
    for (let i = 0; i <= n; i++) {
      const a = -PI / 2 + (i / n) * (PI / 2);
      p.push([max(1e-4, cos(a) * r1), -length + sin(a) * r1]);
    }
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * (PI / 2);
      p.push([max(1e-4, cos(a) * r0), sin(a) * r0]);
    }
    return this.lathe(p, place, segments);
  }
  /** Cylinder with chamfered rims, centred on the origin along y. */
  drum(r: number, h: number, bevel: number, place: Place = {}, segments = 24, top = r) {
    return this.lathe(
      [
        [1e-4, -h / 2],
        [r - bevel, -h / 2],
        [r, -h / 2 + bevel],
        [top, h / 2 - bevel],
        [top - bevel, h / 2],
        [1e-4, h / 2],
      ],
      place,
      segments,
    );
  }
  ring(R: number, r: number, place: Place = {}, segments = 28, sides = 10, arc = TAU, squash = 1) {
    segments = this.seg(segments);
    sides = this.seg(sides, 5);
    const points: V3[] = [],
      faces: number[] = [],
      closed = arc >= TAU - 1e-6,
      n = closed ? segments : segments + 1;
    for (let i = 0; i < n; i++) {
      const a = (i / segments) * arc;
      for (let j = 0; j < sides; j++) {
        const b = (j / sides) * TAU,
          q = R + cos(b) * r;
        points.push([cos(a) * q, sin(b) * r * squash, sin(a) * q]);
      }
    }
    for (let i = 0; i < segments; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * sides + j,
          b = i * sides + ((j + 1) % sides),
          c = ((i + 1) % n) * sides + j,
          d = ((i + 1) % n) * sides + ((j + 1) % sides);
        faces.push(a, b, d, a, d, c);
      }
    return this.mesh(points, faces, place);
  }
  /** Tube through points with a radius at each of them: horns, cables, handles. */
  tube(path: V3[], radius: (t: number) => number, sides = 8, place: Place = {}) {
    sides = this.seg(sides, 4);
    const points: V3[] = [],
      faces: number[] = [];
    // Any direction will do to start with, except that of the tube itself.
    let side: V3 = abs(path[1][2] - path[0][2]) > 0.9 * hypot(...sub(path[1], path[0])) ? [1, 0, 0] : [0, 0, 1];
    path.forEach((p, i) => {
      const t = norm(sub(path[min(path.length - 1, i + 1)], path[max(0, i - 1)])),
        d = t[0] * side[0] + t[1] * side[1] + t[2] * side[2];
      side = norm([side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d]);
      const up = cross(t, side),
        r = radius(i / (path.length - 1));
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * TAU,
          c = cos(a) * r,
          s = sin(a) * r;
        points.push([p[0] + side[0] * c + up[0] * s, p[1] + side[1] * c + up[1] * s, p[2] + side[2] * c + up[2] * s]);
      }
    });
    const last = path.length - 1;
    for (let i = 0; i < last; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * sides + j,
          b = i * sides + ((j + 1) % sides);
        faces.push(a, b, b + sides, a, b + sides, a + sides);
      }
    const caps = points.length;
    points.push(path[0], path[last]);
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      faces.push(caps, k, j, caps + 1, last * sides + j, last * sides + k);
    }
    return this.mesh(points, faces, place);
  }
  /** Extrudes a convex outline (counter-clockwise, x right, y up) along z with a chamfer. */
  slab(outline: P2[], depth: number, bevel = 0, place: Place = {}) {
    const n = outline.length,
      z = depth / 2;
    let cx = 0,
      cy = 0;
    for (const [x, y] of outline) {
      cx += x / n;
      cy += y / n;
    }
    const inner = outline.map(([x, y]) => {
      const l = hypot(x - cx, y - cy) || 1,
        k = max(0, 1 - (bevel * 1.3) / l);
      return [cx + (x - cx) * k, cy + (y - cy) * k] as P2;
    });
    const loop = (a: P2[], za: number, b: P2[], zb: number) => {
      const p: V3[] = [],
        f: number[] = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          o = p.length;
        p.push([...a[i], za] as V3, [...a[j], za] as V3, [...b[j], zb] as V3, [...b[i], zb] as V3);
        f.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      this.mesh(p, f, place);
    };
    loop(outline, -z + bevel, outline, z - bevel);
    if (bevel) {
      loop(outline, z - bevel, inner, z);
      loop(inner, -z, outline, -z + bevel);
    }
    const face = (s: number) => {
      const p = inner.map(([x, y]) => [x, y, z * s] as V3),
        f: number[] = [];
      for (let i = 1; i < n - 1; i++) f.push(0, s > 0 ? i : i + 1, s > 0 ? i + 1 : i);
      this.mesh(p, f, place);
    };
    face(1);
    face(-1);
    return this;
  }
  /** Closed skin over cross-sections that may lie anywhere, unlike those of a loft. */
  hull(rings: Ring[], segments = 16, place: Place = {}) {
    segments = this.seg(segments);
    const points: V3[] = [],
      faces: number[] = [],
      [f, l] = [rings[0], rings[rings.length - 1]],
      way = sub(l.at, f.at),
      turn = cross(f.a, f.b),
      out = way[0] * turn[0] + way[1] * turn[1] + way[2] * turn[2] > 0;
    for (const { at, a, b, e = 2 } of rings)
      for (let i = 0; i < segments; i++) {
        const t = (i / segments) * TAU,
          c = cos(t),
          s = sin(t),
          u = Math.sign(c) * Math.abs(c) ** (2 / e),
          v = Math.sign(s) * Math.abs(s) ** (2 / e);
        points.push([at[0] + a[0] * u + b[0] * v, at[1] + a[1] * u + b[1] * v, at[2] + a[2] * u + b[2] * v]);
      }
    const tri = (a: number, b: number, c: number) => faces.push(...(out ? [a, b, c] : [a, c, b]));
    for (let k = 0; k < rings.length - 1; k++)
      for (let i = 0; i < segments; i++) {
        const a = k * segments + i,
          b = k * segments + ((i + 1) % segments);
        tri(a, b, b + segments);
        tri(a, b + segments, a + segments);
      }
    const first = points.push([...f.at]) - 1,
      last = points.push([...l.at]) - 1,
      end = (rings.length - 1) * segments;
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      tri(first, j, i);
      tri(last, end + i, end + j);
    }
    return this.mesh(points, faces, place);
  }
  /** Straight timber along z with its long edges planed off: 28 triangles, or 12 without a chamfer. */
  beam(w: number, h: number, length: number, bevel = 0, place: Place = {}) {
    const x = w / 2,
      y = h / 2,
      b = bevel;
    return this.slab(b ? [[-x + b, -y], [x - b, -y], [x, -y + b], [x, y - b], [x - b, y], [-x + b, y], [-x, y - b], [-x, -y + b]] : [[-x, -y], [x, -y], [x, y], [-x, y]], length, 0, place);
  }
  /** Flat hoop around y with a square section: rims and barrel bands. */
  hoop(R: number, width: number, thick: number, place: Place = {}, segments = 24) {
    const r = R - thick,
      y = width / 2;
    return this.lathe([[r, -y], [R, -y], [R, y], [r, y], [r, -y]], place, segments);
  }
  /** Moves everything built since `from` (in vertices) to other bones, chosen by position. */
  rebone(from: number, bone: (p: V3) => number) {
    for (let i = from * 12; i < this.data.length; i += 12) this.data[i + 11] = bone([this.data[i], this.data[i + 1], this.data[i + 2]]);
    return this;
  }
  /** Vertices so far. */
  get size() {
    return this.data.length / 12;
  }
}
