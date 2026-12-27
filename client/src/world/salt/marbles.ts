import { hypot, max, min, sqrt } from "../math";
import type { Pits } from "./pits";

export const COUNT = 100,
  RADIUS = 1.4,
  /** Length of one step. Balls of this size cross a tenth of their radius in it at most. */
  STEP = 1 / 120;
const GRAVITY = 12,
  SPIN = 2.5 / (RADIUS * RADIUS), // 1 / moment of inertia of a solid ball of unit mass
  MARGIN = 0.12,
  LAZY = 8, // steps between two searches for neighbours
  LIMIT = 700,
  PUSH = 4; // passes over all contacts before the balls move, and half as many after

/**
 * A hundred heavy balls. Contacts are solved with sequential impulses: normal force,
 * Coulomb friction that makes them roll, and a memory of the last step so piles lie still.
 * Nothing is allocated while it runs.
 */
export class Marbles {
  /** x y z of centres, velocities and spins; orientation as quaternions. */
  readonly p = new Float64Array(COUNT * 3);
  readonly v = new Float64Array(COUNT * 3);
  readonly w = new Float64Array(COUNT * 3);
  readonly q = new Float64Array(COUNT * 4);
  /** Horizontal pull on every ball this step, metres per second squared. */
  readonly pull = new Float64Array(COUNT * 2);
  /** How strongly rolling dies down around every ball, per second. */
  readonly drag = new Float64Array(COUNT);
  /** 1 while a ball rests on the ground, 2 while it only leans on others. */
  readonly held = new Uint8Array(COUNT);
  /** Upright things the balls bounce off, and how hard each was hit since it was last read. */
  posts: { x: number; z: number; r: number; hit: number }[] = [];
  /** The hardest knock between two balls since somebody last asked: metres per second, and which ball. */
  loud = 0;
  who = 0;

  private count = 0;
  private a = new Int16Array(LIMIT);
  private b = new Int16Array(LIMIT);
  private n = new Float64Array(LIMIT * 3);
  private gap = new Float64Array(LIMIT);
  private lift = new Float64Array(LIMIT);
  private hit = new Float64Array(LIMIT);
  /** Accumulated impulse per contact: normal, then friction as a vector. */
  private j = new Float64Array(LIMIT * 4);
  private key = new Int32Array(LIMIT);
  private memory = new Float32Array(COUNT * (COUNT + 1) * 4);
  private stamp = new Int32Array(COUNT * (COUNT + 1));
  private tick = LAZY - 1;
  private pairs = new Uint8Array(COUNT * COUNT);
  private near = 0;

  constructor(
    private pits: Pits,
    private level: number,
  ) {
    for (let i = 0; i < COUNT; i++) this.q[i * 4 + 3] = 1;
  }

  private touch(a: number, b: number, key: number, nx: number, ny: number, nz: number, gap: number, lift: number) {
    const c = this.count;
    if (c >= LIMIT) return;
    this.count++;
    this.a[c] = a;
    this.b[c] = b;
    this.key[c] = key;
    this.n[c * 3] = nx;
    this.n[c * 3 + 1] = ny;
    this.n[c * 3 + 2] = nz;
    this.gap[c] = gap;
    this.lift[c] = lift;
    const o = c * 4,
      fresh = b === -2 || this.stamp[key] !== this.tick - 1;
    for (let k = 0; k < 4; k++) this.j[o + k] = fresh ? 0 : this.memory[key * 4 + k];
    if (!fresh) this.push(c, this.j[o], this.j[o + 1], this.j[o + 2], this.j[o + 3]);
  }
  /** Applies a normal impulse and a friction impulse at contact c. */
  private push(c: number, jn: number, tx: number, ty: number, tz: number) {
    const { v, w, n } = this,
      a = this.a[c] * 3,
      b = this.b[c] * 3,
      nx = n[c * 3],
      ny = n[c * 3 + 1],
      nz = n[c * 3 + 2],
      x = nx * jn + tx,
      y = ny * jn + ty,
      z = nz * jn + tz,
      s = -RADIUS * SPIN,
      rx = (ny * tz - nz * ty) * s,
      ry = (nz * tx - nx * tz) * s,
      rz = (nx * ty - ny * tx) * s;
    v[a] += x;
    v[a + 1] += y;
    v[a + 2] += z;
    w[a] += rx;
    w[a + 1] += ry;
    w[a + 2] += rz;
    if (b < 0) return;
    v[b] -= x;
    v[b + 1] -= y;
    v[b + 2] -= z;
    w[b] += rx;
    w[b + 1] += ry;
    w[b + 2] += rz;
  }

  private find() {
    const { p, pits, v } = this;
    this.count = 0;
    this.tick++;
    for (let i = 0, o = 0; i < COUNT; i++, o += 3) {
      const x = p[o],
        y = p[o + 1] - this.level,
        z = p[o + 2];
      this.held[i] = 0;
      pits.sample(x, z);
      if (y - pits.h > RADIUS * 2.2) continue;
      this.ground(i, x, y, z);
      for (const post of this.posts) {
        const dx = x - post.x,
          dz = z - post.z,
          d = hypot(dx, dz);
        if (d > RADIUS + post.r + MARGIN || d < 1e-3) continue;
        this.touch(i, -2, i * (COUNT + 1), dx / d, 0, dz / d, d - RADIUS - post.r, 0);
        post.hit = max(post.hit, -(v[o] * dx + v[o + 2] * dz) / d);
      }
    }
    if (this.tick % LAZY === 0) this.gather();
    const reach = 2 * RADIUS + MARGIN,
      { pairs } = this;
    for (let m = 0; m < this.near; m += 2) {
      const i = pairs[m],
        k = pairs[m + 1],
        a = i * 3,
        b = k * 3,
        dx = p[a] - p[b],
        dy = p[a + 1] - p[b + 1],
        dz = p[a + 2] - p[b + 2],
        s = dx * dx + dy * dy + dz * dz;
      if (s > reach * reach || s < 1e-6) continue;
      const d = sqrt(s);
      this.held[i] ||= 2;
      this.held[k] ||= 2;
      this.touch(i, k, i * (COUNT + 1) + k + 1, dx / d, dy / d, dz / d, d - 2 * RADIUS, 0);
    }
    for (let c = 0; c < this.count; c++) this.hit[c] = this.speed(c, v);
  }
  /** Contact with the ground under a ball that is close to it. The pits were last sampled straight below its centre. */
  private ground(i: number, x: number, y: number, z: number) {
    const { pits } = this;
    let l = 1 / sqrt(pits.gx * pits.gx + pits.gz * pits.gz + 1),
      fx = x,
      fz = z,
      edge = false;
    if (l < 0.995) {
      // On a slope the ball touches uphill of its centre. Beyond the crisp edge of a pit the ground
      // turns level, so there the point is found by halving: a ball hanging over an edge must tip in.
      const s = min(RADIUS, (y - pits.h) * l) * l,
        ux = pits.gx * s,
        uz = pits.gz * s,
        u = hypot(ux, uz);
      for (let k = 0, lo = 0, hi = 1, t = 1; k < 5; k++, t = (lo + hi) / 2) {
        fx = x + ux * t;
        fz = z + uz * t;
        pits.sample(fx, fz);
        const uphill = ((pits.gx * ux + pits.gz * uz) / u) * (y - pits.h);
        if (uphill < t * u * 0.8) {
          hi = t;
          edge = true;
        } else if (edge && uphill > t * u * 1.25) lo = t;
        else break;
      }
      l = 1 / sqrt(pits.gx * pits.gx + pits.gz * pits.gz + 1);
    }
    let nx = -pits.gx * l,
      ny = l,
      nz = -pits.gz * l,
      gap = (x - fx) * nx + (y - pits.h) * ny + (z - fz) * nz - RADIUS;
    if (edge) {
      const d = hypot(x - fx, y - pits.h, z - fz);
      nx = (x - fx) / d;
      ny = (y - pits.h) / d;
      nz = (z - fz) / d;
      gap = d - RADIUS;
    }
    if (gap < MARGIN) this.touch(i, -1, i * (COUNT + 1), nx, ny, nz, gap, pits.vy);
    if (gap < 0.05) this.held[i] = 1;
  }
  /** Lists the pairs that could meet before the next call. Most balls are far from each other. */
  private gather() {
    const { p, v, pairs } = this;
    let fast = 0;
    for (let i = 0; i < COUNT * 3; i++) fast = max(fast, v[i], -v[i]);
    const reach = 2 * RADIUS + MARGIN + 2 * (fast + 3) * STEP * LAZY;
    this.near = 0;
    for (let i = 0, a = 0; i < COUNT; i++, a += 3)
      for (let k = i + 1, b = a + 3; k < COUNT; k++, b += 3) {
        const dx = p[a] - p[b],
          dz = p[a + 2] - p[b + 2];
        if (dx * dx + dz * dz > reach * reach) continue;
        pairs[this.near++] = i;
        pairs[this.near++] = k;
      }
  }
  /** Speed at which the two sides of a contact part; negative while they close in. */
  private speed(c: number, v: Float64Array) {
    const { n } = this,
      a = this.a[c] * 3,
      b = this.b[c] * 3,
      nx = n[c * 3],
      ny = n[c * 3 + 1],
      nz = n[c * 3 + 2],
      s = v[a] * nx + v[a + 1] * ny + v[a + 2] * nz;
    return b < 0 ? s - this.lift[c] * ny : s - v[b] * nx - v[b + 1] * ny - v[b + 2] * nz;
  }

  /** One pass over all contacts. Written out in full: this is where the time goes. */
  private solve(firm: boolean) {
    const { v, w, n, j, a: A, b: B, gap: G, lift: L, count } = this,
      R = RADIUS,
      turn = RADIUS * SPIN;
    for (let c = 0; c < count; c++) {
      const a = A[c] * 3,
        b = B[c] * 3,
        solid = b < 0,
        o = c * 4,
        nx = n[c * 3],
        ny = n[c * 3 + 1],
        nz = n[c * 3 + 2],
        gap = G[c];
      let x = v[a],
        y = v[a + 1] - (b === -3 ? L[c] : 0),
        z = v[a + 2],
        ox = w[a],
        oy = w[a + 1],
        oz = w[a + 2];
      if (!solid) {
        x -= v[b];
        y -= v[b + 1];
        z -= v[b + 2];
        ox += w[b];
        oy += w[b + 1];
        oz += w[b + 2];
      }
      // Not touching yet: may close the gap, no more. Overlapping: ease apart.
      const goal = gap > 0 ? -gap / STEP : firm ? min(3, -min(0, gap + 0.01) * 18) : 0,
        was = j[o],
        along = x * nx + y * ny + z * nz,
        jn = max(0, was + (goal - along) * (solid ? 1 : 0.5)),
        push = jn - was;
      j[o] = jn;
      // Friction acts on the surfaces, so it turns sliding into rolling.
      const k = solid ? -1 / 3.5 : -1 / 7,
        px = j[o + 1],
        py = j[o + 2],
        pz = j[o + 3];
      let tx = px + (x - along * nx - (oy * nz - oz * ny) * R) * k,
        ty = py + (y - along * ny - (oz * nx - ox * nz) * R) * k,
        tz = pz + (z - along * nz - (ox * ny - oy * nx) * R) * k;
      const most = jn * (solid ? 0.7 : 0.12),
        t = tx * tx + ty * ty + tz * tz;
      if (t > most * most) {
        const f = most / sqrt(t);
        tx *= f;
        ty *= f;
        tz *= f;
      }
      j[o + 1] = tx;
      j[o + 2] = ty;
      j[o + 3] = tz;
      tx -= px;
      ty -= py;
      tz -= pz;
      const ix = nx * push + tx,
        iy = ny * push + ty,
        iz = nz * push + tz,
        rx = (nz * ty - ny * tz) * turn,
        ry = (nx * tz - nz * tx) * turn,
        rz = (ny * tx - nx * ty) * turn;
      v[a] += ix;
      v[a + 1] += iy;
      v[a + 2] += iz;
      w[a] += rx;
      w[a + 1] += ry;
      w[a + 2] += rz;
      if (solid) continue;
      v[b] -= ix;
      v[b + 1] -= iy;
      v[b + 2] -= iz;
      w[b] += rx;
      w[b + 1] += ry;
      w[b + 2] += rz;
    }
  }

  step() {
    const { p, v, w, q, pull, drag } = this,
      h = STEP;
    for (let i = 0, o = 0; i < COUNT; i++, o += 3) {
      v[o] += pull[i * 2] * h;
      v[o + 1] -= GRAVITY * h;
      v[o + 2] += pull[i * 2 + 1] * h;
    }
    this.find();
    for (let k = 0; k < PUSH; k++) this.solve(true);
    for (let i = 0, o = 0, r = 0; i < COUNT; i++, o += 3, r += 4) {
      p[o] += v[o] * h;
      p[o + 1] += v[o + 1] * h;
      p[o + 2] += v[o + 2] * h;
      const x = w[o] * h * 0.5,
        y = w[o + 1] * h * 0.5,
        z = w[o + 2] * h * 0.5,
        [a, b, c, d] = [q[r], q[r + 1], q[r + 2], q[r + 3]];
      const e = a + x * d + y * c - z * b,
        f = b + y * d + z * a - x * c,
        g = c + z * d + x * b - y * a,
        s = d - x * a - y * b - z * c,
        l = 1 / sqrt(e * e + f * f + g * g + s * s);
      q[r] = e * l;
      q[r + 1] = f * l;
      q[r + 2] = g * l;
      q[r + 3] = s * l;
    }
    // The push that separated overlaps must not stay behind as speed.
    for (let k = 0; k < PUSH / 2; k++) this.solve(false);
    // Hard knocks bounce a little.
    for (let c = 0; c < this.count; c++) {
      const o = c * 4,
        hit = this.hit[c];
      if (hit > -1.2 || !this.j[o]) continue;
      const add = max(-this.j[o], (-hit * (this.b[c] < 0 ? 0.18 : 0.42) - this.speed(c, v)) * (this.b[c] < 0 ? 1 : 0.5));
      if (add > 0) this.push(c, add, 0, 0, 0);
      if (this.b[c] < 0 || -hit < this.loud) continue;
      this.loud = -hit;
      this.who = this.a[c];
    }
    for (let c = 0; c < this.count; c++) {
      const key = this.key[c];
      if (this.b[c] === -2) continue;
      this.stamp[key] = this.tick;
      for (let k = 0; k < 4; k++) this.memory[key * 4 + k] = this.j[c * 4 + k];
    }
    // Crushed salt eats up rolling: in proportion to speed, and a little more that brings a ball to rest.
    for (let i = 0, o = 0; i < COUNT; i++, o += 3) {
      if (!this.held[i]) continue;
      const s = hypot(w[o], w[o + 1], w[o + 2]) * RADIUS,
        k = s ? max(0, 1 - drag[i] * h - (0.35 * h) / s) : 0;
      v[o] *= k;
      v[o + 2] *= k;
      w[o] *= k;
      w[o + 1] *= k;
      w[o + 2] *= k;
    }
  }

  /** The fastest movement left: it decides whether the field may sleep. */
  get stir() {
    let m = 0;
    for (let i = 0; i < COUNT * 3; i++) m = max(m, this.v[i] ** 2, (this.w[i] * RADIUS) ** 2);
    return sqrt(m);
  }
}
