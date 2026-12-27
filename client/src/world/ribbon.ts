import type { Cast } from "./cast";
import { abs, clamp, cos, cross, dot, exp, hypot, mat4, max, min, norm, sin, smooth, TAU, type V3 } from "./math";
import type { Shape } from "./shape";

/** Marks a vertex as cloth for the shader in cast.ts. */
export const CLOTH = -9;
/** Seconds per step of the simulation. */
const STEP = 1 / 120;
type Drape = (point: V3, length: number) => void;

/**
 * A strip of cloth. Points along its middle are pulled by wind and gravity and held at equal distances
 * (Verlet integration). Each point drives one bone, so a strip needs no buffers of its own; the shader in
 * cast.ts draws a smooth curve through them and lays folds over it.
 */
export class Ribbon {
  p: V3[] = [];
  private q: V3[] = [];
  /** Direction across the strip at every point. It turns slowly, so the strip never flips over. */
  private side: V3[] = [];
  private m = mat4();
  private flow = 0;
  private spare = 0;
  private live = 0;
  private span = 0;
  /** Share of the full length that is let out; the rest stays wound up. */
  length = 1;
  /** How heavily it hangs in the wind, and how far it rolls about its middle. */
  weight = 2.6;
  roll = 0.9;
  /** In still air: the way it falls when it is laid out, and the direction across it when it hangs. */
  fall: V3 = [0, -1, 0];
  level: V3 = [1, 0, 0];
  /** Direction the fastened edge is held in, like a flag on its pole; null when it is gathered in a knot. */
  edge: V3 | null = [0, 1, 0];
  constructor(
    private cast: Cast,
    private bone: number,
    readonly count: number,
    private gap: number,
    private seed = 0,
    /** Widens the strip that `build` made, so one mesh serves cloth of different size. */
    private scale = 1,
  ) {}

  /** `woven` adds gold bands and a fringe of that many tassels to the free end. */
  static build(shape: Shape, first: number, count: number, width: (t: number) => number, { woven = 0, along = 3, across = 6 } = {}) {
    shape.on(first);
    const put = (u: number, v: number, w: number, sag = 0) => {
      shape.vertex([u, (v * w) / 2, sag], [v, w / 2, 0]);
      const n = shape.data.length;
      // The shader needs to know how many points there are and whether the strip is woven.
      shape.data[n - 2] = count / 255;
      shape.fine[shape.fine.length - 2] = CLOTH;
      shape.fine[shape.fine.length - 1] = woven ? 1 : 0;
      return n / 12 - 1;
    };
    // Both faces share their corners; the shader turns the normal of the one that looks away.
    const quad = (a: number, b: number, c: number, d: number) => shape.index.push(a, b, c, b, d, c, a, c, b, b, c, d);
    const rows = (count - 1) * along;
    let last: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const w = width(j / rows),
        row = Array.from({ length: across + 1 }, (_, i) => put(j / along, (i / across) * 2 - 1, w));
      for (let i = 0; j && i < across; i++) quad(last[i], last[i + 1], row[i], row[i + 1]);
      last = row;
    }
    const w = width(1);
    for (let i = 0; i < woven; i++) {
      const v = ((i + 0.5) / woven) * 2 - 1,
        thin = 0.64 / woven,
        long = 0.34 + 0.1 * sin(i * 2.4),
        bend = 0.012 * sin(i * 1.7);
      let a = put(count - 1, v - thin, w),
        b = put(count - 1, v + thin, w);
      for (let k = 1; k <= 2; k++) {
        const u = count - 1 + (long * k) / 2,
          c = put(u, v - thin * (1 - k * 0.3) + 0.02 * k * sin(i * 3.1), w, bend * k * k),
          d = put(u, v + thin * (1 - k * 0.3) + 0.02 * k * sin(i * 3.1), w, bend * k * k);
        quad(a, b, c, d);
        a = c;
        b = d;
      }
    }
  }

  /** The distance from the knot lets the support change as the cloth unfolds. */
  step(anchor: V3, wind: V3, time: number, dt: number, drape?: Drape) {
    const n = this.count,
      speed = hypot(wind[0], wind[1], wind[2]),
      // Still air lets cloth hang; the flutter comes with the wind.
      live = smooth(0.15, 2.4, speed),
      gap = this.gap * this.length;
    // A rotation of the screen takes in part of the scarf. Keep the wave and
    // its velocity instead of crumpling the loose end against the collar.
    if (this.span && this.span !== gap) {
      const ratio = gap / this.span;
      for (const row of [this.p, this.q]) for (let i = 1; i < n; i++)
        for (let j = 0; j < 3; j++) row[i][j] = this.p[0][j] + (row[i][j] - this.p[0][j]) * ratio;
    }
    this.span = gap;
    if (!this.p.length || hypot(this.p[0][0] - anchor[0], this.p[0][1] - anchor[1], this.p[0][2] - anchor[2]) > 1.5) {
      const d = live > 0.3 ? norm(wind) : this.fall,
        settle = live > 0.3 ? 90 : 260;
      this.p = Array.from({ length: n }, (_, i) => [anchor[0] + d[0] * i * gap, anchor[1] + d[1] * i * gap, anchor[2] + d[2] * i * gap]);
      if (!dt && drape) for (let i = 1; i < n; i++) drape(this.p[i], i * gap);
      this.q = this.p.map((v) => [...v]);
      this.side = this.p.map(() => (live > 0.3 ? [0, 1, 0] : [...this.level]));
      this.live = live;
      this.spare = 0;
      // Let it find its shape before anybody sees it.
      if (dt > 0) for (let i = 0; i < settle; i++) this.move(anchor, wind, speed, live, gap, time - (settle - i) * STEP, drape);
    }
    this.live += (live - this.live) * (1 - exp(-3 * dt));
    this.flow += dt * (1.1 + 2.3 * this.live);
    this.spare = min(this.spare + dt, 0.06);
    // The fixed anchor glides between frames, so quick turns do not tug.
    const from: V3 = [...this.p[0]],
      steps = Math.floor(this.spare / STEP);
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      this.move([from[0] + (anchor[0] - from[0]) * k, from[1] + (anchor[1] - from[1]) * k, from[2] + (anchor[2] - from[2]) * k], wind, speed, live, gap, time - (steps - i) * STEP, drape);
    }
    this.spare -= steps * STEP;
    // Fast screens show pictures between two steps of the cloth: the knot still belongs to the neck.
    if (!steps) this.p[0] = [...anchor];
    this.shape(wind, time, dt);
  }

  private move(anchor: V3, wind: V3, speed: number, live: number, gap: number, t: number, drape?: Drape) {
    const { p, q, seed } = this,
      n = this.count,
      h = STEP,
      gust = 1 + (0.26 * sin(t * 1.7 + seed) + 0.18 * sin(t * 3.9 + 1.3 * seed)) * live,
      // Two directions across the wind for the flutter.
      d = speed > 1e-3 ? 1 / speed : 0,
      side = norm([-wind[2] * d + 1e-6, 0, wind[0] * d]),
      weight = this.weight + (9.8 - this.weight) * (1 - live);
    for (let i = 1; i < n; i++) {
      const a = p[i],
        b = q[i],
        x = i * gap,
        k = (0.22 + (0.78 * i) / n) * speed * live,
        // Waves run down the strip a little slower than the air, that is what makes it snap.
        up = k * (0.52 * sin(x * 5.2 - t * 5.0 + seed) + 0.20 * sin(x * 9.4 - t * 8.3 + 1.3 + seed * 2) + 0.36 * sin(x * 2.3 - t * 2.3 + 0.6 + seed)),
        out = k * (0.48 * sin(x * 4.1 - t * 4.1 + 2.2 + seed) + 0.22 * sin(x * 7.7 - t * 6.5 + seed)),
        c = p[min(n - 1, i + 1)],
        e = p[i - 1],
        l = 1 / (hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) || 1),
        tx = (c[0] - e[0]) * l,
        ty = (c[1] - e[1]) * l,
        tz = (c[2] - e[2]) * l,
        vx = (a[0] - b[0]) / h,
        vy = (a[1] - b[1]) / h,
        vz = (a[2] - b[2]) / h,
        rx = wind[0] * gust + side[0] * out - vx,
        ry = wind[1] * gust + up - vy,
        rz = wind[2] * gust + side[2] * out - vz,
        // Air catches the strip broadside and slips along it.
        s = rx * tx + ry * ty + rz * tz,
        broad = 6.5,
        slip = 1.6 - broad;
      b[0] = a[0];
      b[1] = a[1];
      b[2] = a[2];
      const fast = min(1, 9 / (hypot(vx, vy, vz) + 1e-6));
      a[0] += (vx * fast + (rx * broad + tx * s * slip) * h) * h;
      a[1] += (vy * fast + (ry * broad + ty * s * slip - weight) * h) * h;
      a[2] += (vz * fast + (rz * broad + tz * s * slip) * h) * h;
    }
    for (let r = 0; r < 6; r++) {
      p[0][0] = anchor[0];
      p[0][1] = anchor[1];
      p[0][2] = anchor[2];
      for (let i = 1; i < n; i++) this.hold(p[i - 1], p[i], gap, i === 1 ? 0 : 0.5, 1);
      // Cloth of this width will not fold back on itself.
      for (let i = 2; i < n; i++) {
        const a = p[i - 2],
          b = p[i];
        if (hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < gap * 1.62) this.hold(a, b, gap * 1.62, i === 2 ? 0 : 0.5, 0.35);
      }
      // Finish with contact so the final length correction cannot pull a point back inside.
      if (!drape || !(r % 2)) continue;
      for (let i = 1; i < n; i++) {
        const a = p[i],
          b = q[i],
          x = a[0],
          y = a[1],
          z = a[2];
        drape(a, i * gap);
        // Whatever it rests on takes its speed away instead of throwing it back.
        if (a[0] !== x || a[1] !== y || a[2] !== z) for (let c = 0; c < 3; c++) b[c] += (a[c] - b[c]) * 0.55;
      }
    }
  }
  /** Moves two points towards a distance; `share` is how much of it the first one takes. */
  private hold(a: V3, b: V3, length: number, share: number, stiff: number) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      l = hypot(x, y, z) || 1e-6,
      e = ((l - length) / l) * stiff,
      f = e * share,
      g = e * (1 - share);
    a[0] += x * f;
    a[1] += y * f;
    a[2] += z * f;
    b[0] -= x * g;
    b[1] -= y * g;
    b[2] -= z * g;
  }

  /** Works out which way the strip faces and hands everything to the bones. */
  private shape(wind: V3, time: number, dt: number) {
    const { p, side, seed, scale } = this,
      n = this.count,
      gap = this.gap * this.length,
      ease = dt ? 1 - exp(-7 * dt) : 1;
    let before: V3 | null = null;
    for (let i = 0; i < n; i++) {
      const a = p[max(0, i - 1)],
        b = p[min(n - 1, i + 1)],
        t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
        x = i * gap,
        steep = smooth(0.72, 0.96, abs(t[1])),
        // Streaming, it stands on edge like a flag; hanging, it lies flat against whatever is behind it.
        l = this.live,
        flat = norm([wind[2] * l + this.level[0] * (1 - l) + 1e-3, 0, -wind[0] * l + this.level[2] * (1 - l)]),
        // When a free end curls vertically, carry its face around the bend.
        // Projecting world up there would pinch the width to zero.
        goal: V3 = !this.edge && l > 0.98 && abs(dot(t, flat)) < 0.99 ? cross(t, flat) : [flat[0] * steep, 1 - steep, flat[2] * steep];
      let s = goal,
        k = dot(s, t);
      s = norm([s[0] - t[0] * k, s[1] - t[1] * k, s[2] - t[2] * k]);
      const roll = this.live * this.roll * smooth(0, 0.3, i / n) * (0.98 * sin(x * 3.5 - time * 3.1 + 0.7 + seed) + 0.46 * sin(x * 6.9 - time * 5.2 + seed)) + 0.25 * this.live,
        f = cross(t, s),
        c = cos(roll),
        q = sin(roll);
      s = [s[0] * c + f[0] * q, s[1] * c + f[1] * q, s[2] * c + f[2] * q];
      // Both edges look alike, so take the turn that needs the least movement.
      if (dot(s, before ?? side[i]) < 0) s = [-s[0], -s[1], -s[2]];
      if (before && !this.edge && l > 0.98) {
        const bend = min(0.78, 0.046 / gap);
        for (let j = 0; j < 3; j++) s[j] += (before[j] - s[j]) * bend;
      }
      const o = side[i];
      if (dot(o, s) < -0.2) for (let q = 0; q < 3; q++) o[q] = s[q];
      let w: V3 = [o[0] + (s[0] - o[0]) * ease, o[1] + (s[1] - o[1]) * ease, o[2] + (s[2] - o[2]) * ease];
      k = dot(w, t);
      w = norm([w[0] - t[0] * k, w[1] - t[1] * k, w[2] - t[2] * k]);
      side[i] = before = w;
      const e = this.edge;
      if (e && i < n / 2) {
        const h = smooth(0.5, 0, i / n),
          way = dot(w, e) < 0 ? -h : h;
        w = norm([w[0] * (1 - h) + e[0] * way, w[1] * (1 - h) + e[1] * way, w[2] * (1 - h) + e[2] * way]);
      }
      // A gathered knot opens over a physical distance, even when most of the scarf is wound up.
      const width = e ? scale : scale * (0.48 + 0.52 * smooth(0.08, 0.32, x)),
        face = cross(w, t),
        at = p[i];
      this.m.set([
        face[0], face[1], face[2], 0,
        w[0] * width, w[1] * width, w[2] * width, 0,
        this.flow % (TAU * 200), clamp(this.live, 0, 1), seed, 0,
        at[0], at[1], at[2], 1,
      ]);
      this.cast.set(this.bone + i, this.m);
    }
  }
}
