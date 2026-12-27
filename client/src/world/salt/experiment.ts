import { clamp, cos, hypot, max, min, PI, random, sin, sqrt, type V3 } from "../math";
import { COUNT, Marbles, RADIUS, STEP } from "./marbles";
import { PITS, type Pits } from "./pits";

export const TRUTH = 0,
  LIE = 13;
/** Offsets from the middle of the field in metres, x to the right, z towards the reader. */
export const PLACES: [number, number][] = [
  [-16.5, 0],
  [3.5, 34], [20, 35.5], [13.5, 19], [30, 20.5], [7.5, 3], [24, 4.5], [15.5, -12.5], [31.5, -12], [0.5, -19.5], [-24, -29.5], [5.5, -36], [22, -29.5],
  [16.5, 0],
];

const CALM = 1.1;
/** A pit holds its balls to the same fraction whatever their number, so both sizes follow the cube root. */
const root = (balls: number) => Math.cbrt(balls),
  radius = (balls: number) => 3.95 * root(balls),
  depth = (balls: number) => 2.5 * root(balls),
  collar = (balls: number) => 0.1 + 0.07 * root(balls);

/** Whole balls for a share in per cent: the truth gets its rounded share, errors divide the rest as evenly as integers allow. */
export function counts(kind: "random" | "coherent", share: number) {
  const c = new Array<number>(PITS).fill(0),
    right = Math.round(share),
    wrong = COUNT - right;
  c[TRUTH] = right;
  if (kind === "coherent") c[LIE] = wrong;
  else for (let i = 0; i < 12; i++) c[1 + i] = Math.floor((wrong + i) / 12);
  return c;
}

/**
 * The paper as a machine of salt and weight. When the numbers change, a pit that holds too
 * many balls heaves until the surplus spills over its edge; it rolls downhill to the pits
 * that need it, and they sink under the load. Every ball has an address, so counts are exact.
 */
export class Experiment {
  readonly balls: Marbles;
  /** The pit every ball belongs to. */
  readonly home = new Uint8Array(COUNT);
  /** 0 black, 1 orange; the coat a ball wears and the one that is spreading over it. */
  readonly coat = new Uint8Array(COUNT);
  readonly next = new Uint8Array(COUNT);
  /** How far the new coat has spread, 0 to 1. It starts from one spot of the ball and follows its rolling axis. */
  readonly wet = new Float32Array(COUNT).fill(1);
  readonly from = new Float32Array(COUNT * 3);
  readonly axis = new Float32Array(COUNT * 3);
  goal = counts("random", 59);
  asleep = false;
  /** Radius, depth and collar of every pit, and how fast they change. */
  private size = new Float64Array(PITS * 3);
  private speed = new Float64Array(PITS * 3);
  /** Balls in each pit that belong there, and those that do not. */
  private inside = new Int16Array(PITS);
  private guests = new Int16Array(PITS);
  /** Its own pit once a ball is in it, -1 on the way. */
  private at = new Int8Array(COUNT);
  /** Seconds a ball has been pushing against something without getting anywhere. */
  private stuck = new Float32Array(COUNT);
  /** Seconds since the last change, and of peace. */
  private late = 0;
  private quiet = 0;
  /** How fast rolling dies down at the bottom of a pit; faster once everybody has arrived. */
  private calm = CALM;

  constructor(
    x: number,
    level: number,
    z: number,
    readonly pits: Pits,
  ) {
    this.balls = new Marbles(pits, level);
    PLACES.forEach(([u, w], k) => this.pits.shape.set([x + u, z + w, 1 / 5, 0], k * 4));
    this.rest(level);
  }

  /** Puts everything where it ends up, without a journey. */
  rest(level: number) {
    const { p, v, w } = this.balls,
      rnd = random(9);
    let i = 0;
    for (let k = 0; k < PITS; k++) {
      const n = this.goal[k],
        r = radius(max(1, n));
      this.size.set([r, n ? depth(n) : 0, n ? collar(n) : 0], k * 3);
      for (let m = 0; m < n; m++, i++) {
        const a = m * 2.399963 + k,
          s = sqrt(m + 0.35) * RADIUS * (n > 12 ? 0.86 : 1.02);
        this.home[i] = k;
        this.coat[i] = this.next[i] = k === TRUTH ? 1 : 0;
        this.wet[i] = 1;
        const X = this.pits.shape[k * 4] + cos(a) * s,
          Z = this.pits.shape[k * 4 + 1] + sin(a) * s,
          q = min(0.98, (s / r) ** 2);
        p.set([X, level - depth(n) * (1 - q) ** 1.5 + RADIUS * (1.15 + (n > 12 ? 2.2 * rnd() : 0)), Z], i * 3);
        const o = i * 4;
        let l = 0;
        for (let c = 0; c < 4; c++) l += (this.balls.q[o + c] = rnd() * 2 - 1) ** 2;
        for (let c = 0; c < 4; c++) this.balls.q[o + c] /= sqrt(l);
      }
    }
    v.fill(0);
    w.fill(0);
    this.speed.fill(0);
    this.publish();
    this.wake();
  }
  private wake() {
    this.asleep = false;
    this.quiet = this.late = 0;
    this.calm = CALM;
  }

  private publish() {
    for (let k = 0; k < PITS; k++) {
      this.pits.shape[k * 4 + 2] = 1 / this.size[k * 3];
      this.pits.shape[k * 4 + 3] = this.size[k * 3 + 1];
      this.pits.rim[k * 4] = this.size[k * 3 + 2];
      this.pits.rim[k * 4 + (k === TRUTH ? 1 : 2)] = clamp(this.size[k * 3 + 1] / 1.5);
    }
  }

  /** New numbers: decide which balls have to move, and where. */
  set(goal: number[]) {
    this.goal = goal;
    const { p } = this.balls,
      { shape } = this.pits,
      have = new Array<number>(PITS).fill(0),
      far = (i: number, k: number) => hypot(p[i * 3] - shape[k * 4], p[i * 3 + 2] - shape[k * 4 + 1]);
    for (let i = 0; i < COUNT; i++) have[this.home[i]]++;
    const moves: [number, number, number][] = [];
    for (let i = 0; i < COUNT; i++) {
      const from = this.home[i];
      if (have[from] <= goal[from]) continue;
      for (let k = 0; k < PITS; k++) if (have[k] < goal[k]) moves.push([far(i, k) - 1.5 * p[i * 3 + 1], i, k]);
    }
    moves.sort((a, b) => a[0] - b[0]);
    const gone = new Set<number>();
    for (const [, i, k] of moves) {
      const from = this.home[i];
      if (gone.has(i) || have[from] <= goal[from] || have[k] >= goal[k]) continue;
      gone.add(i);
      have[from]--;
      have[k]++;
      this.home[i] = k;
    }
    this.wake();
  }

  /** Who lies where. A ball that drops into a pit with room to spare stays there and trades its address. */
  private count() {
    const { pits, balls, inside, guests, size, goal, home, at } = this,
      { p } = balls,
      within = (i: number, k: number, r: number) =>
        (p[i * 3] - pits.shape[k * 4]) ** 2 + (p[i * 3 + 2] - pits.shape[k * 4 + 1]) ** 2 < (size[k * 3] * r) ** 2;
    inside.fill(0);
    guests.fill(0);
    for (let i = 0; i < COUNT; i++) {
      at[i] = within(i, home[i], 1) ? home[i] : -1;
      if (at[i] >= 0) inside[home[i]]++;
    }
    for (let i = 0; i < COUNT; i++) {
      if (at[i] >= 0) continue;
      // Pits overlap while one closes and the other opens: the open one has the say.
      let k = -1;
      for (let m = 0; m < PITS; m++) if (size[m * 3 + 1] !== 0 && (k < 0 || goal[m]) && within(i, m, goal[m] ? 0.92 : 1.02)) k = m;
      if (k < 0) continue;
      let j = -1;
      if (inside[k] < goal[k]) for (let m = 0; m < COUNT; m++) if (home[m] === k && at[m] < 0) j = m;
      if (j < 0) {
        if (goal[k]) this.spill(i, k);
        guests[k]++;
      } else {
        home[j] = home[i];
        home[i] = at[i] = k;
        inside[k]++;
      }
    }
  }
  /**
   * The surplus of a pit is whatever lies nearest to the way out, not the ball chosen first:
   * nobody has to dig himself out from under the others.
   */
  private spill(i: number, k: number) {
    const { home, at, balls, pits } = this,
      { p } = balls,
      S = pits.shape,
      X = S[home[i] * 4] - S[k * 4],
      Z = S[home[i] * 4 + 1] - S[k * 4 + 1],
      s = hypot(X, Z) || 1,
      out = (m: number) => ((p[m * 3] - S[k * 4]) * X + (p[m * 3 + 2] - S[k * 4 + 1]) * Z) / s + 0.7 * p[m * 3 + 1];
    let best = out(i) + 1.6,
      j = -1;
    for (let m = 0; m < COUNT; m++)
      if (at[m] === k && out(m) > best) {
        best = out(m);
        j = m;
      }
    if (j >= 0) {
      home[j] = home[i];
      at[j] = -1;
      home[i] = at[i] = k;
    }
  }

  /**
   * A push from the reader: the ball nearest to a ray from the lens is thrown out of its pit,
   * its neighbours scatter. They all find their way home.
   */
  push(from: V3, dir: V3) {
    const { p, v } = this.balls,
      { shape } = this.pits;
    let best = 1e9,
      ball = -1;
    for (let i = 0; i < COUNT * 3; i += 3) {
      const x = p[i] - from[0],
        y = p[i + 1] - from[1],
        z = p[i + 2] - from[2],
        t = x * dir[0] + y * dir[1] + z * dir[2],
        off = hypot(x - dir[0] * t, y - dir[1] * t, z - dir[2] * t);
      // Within reach of a fingertip, the front one counts.
      if (off > 2.6 || off * 3 + t > best) continue;
      best = off * 3 + t;
      ball = i;
    }
    if (ball < 0) return;
    const k = this.home[ball / 3] * 4,
      X = p[ball] - shape[k] + dir[0] * 4,
      Z = p[ball + 2] - shape[k + 1] + dir[2] * 4,
      l = hypot(X, Z) || 1;
    for (let i = 0; i < COUNT * 3; i += 3) {
      const x = p[i] - p[ball],
        z = p[i + 2] - p[ball + 2],
        d = hypot(x, z),
        near = max(0, 1 - d / 7);
      if (i === ball || !near) continue;
      v[i] += (x / d) * 6 * near;
      v[i + 1] += 7 * near;
      v[i + 2] += (z / d) * 6 * near;
    }
    v[ball] += (X / l) * 10;
    v[ball + 1] += 13;
    v[ball + 2] += (Z / l) * 10;
    this.wake();
  }

  /** The ground follows the plan and the weight on it. */
  private shape(h: number) {
    const { pits, inside, guests, size, speed, goal } = this;
    pits.remember();
    for (let k = 0; k < PITS; k++) {
      const o = k * 3,
        n = goal[k],
        all = inside[k] + guests[k];
      let r = size[o],
        d = 0,
        c = 0;
      if (guests[k]) {
        // Too many here: lift the floor until the pile is level with the plain.
        d = n ? depth(all) * (all > 9 ? 0.3 : 0.16) : -0.13 * r - 0.5;
        c = 0.3 + 0.08 * r;
      } else if (n) {
        const m = inside[k] + 0.45 * (n - inside[k]);
        r = radius(m);
        d = depth(m);
        c = collar(n);
      }
      const ease = (q: number, to: number, w: number, up: number, down: number) => {
        const a = clamp(w * w * (to - size[o + q]) - 2 * w * speed[o + q], -up, down);
        speed[o + q] += a * h;
        size[o + q] += speed[o + q] * h;
      };
      ease(0, r, 4, 20, 20);
      ease(1, d, 6, 19, 11.5);
      ease(2, c, 5, 9, 9);
      if (!n && !all && Math.abs(size[o + 1]) + Math.abs(size[o + 2]) + Math.abs(speed[o + 1]) < 0.01) size[o + 1] = size[o + 2] = speed[o + 1] = speed[o + 2] = 0;
    }
    this.publish();
    pits.moved(h);
  }

  /** Steers whoever is on the way: round other pits, slower towards the edge of the own one. */
  private guide() {
    const { balls, home, size, pits, at, goal, late } = this,
      { p, v, pull, drag } = balls;
    let away = 0;
    for (let i = 0; i < COUNT; i++) {
      const o = i * 3,
        k = home[i],
        X = pits.shape[k * 4] - p[o],
        Z = pits.shape[k * 4 + 1] - p[o + 2],
        s = hypot(X, Z),
        r = size[k * 3];
      pull[i * 2] = pull[i * 2 + 1] = 0;
      // Whoever is still on the wall rolls freely; it is the crowd at the bottom that calms down.
      drag[i] = at[i] < 0 ? 0.05 : s > 0.72 * r ? 0.9 : this.calm;
      if (at[i] >= 0) continue;
      away++;
      if (!balls.held[i]) continue;
      let ux = X / s,
        uz = Z / s,
        near = s;
      // The first pit in the way is passed along its tangent.
      for (let m = 0; m < PITS; m++) {
        if (m === k || !goal[m] || size[m * 3 + 1] < 0.8) continue;
        const dx = pits.shape[m * 4] - p[o],
          dz = pits.shape[m * 4 + 1] - p[o + 2],
          along = (dx * X + dz * Z) / s,
          side = (dx * Z - dz * X) / s,
          clear = size[m * 3] + 1.2,
          d = hypot(dx, dz);
        if (along < 0 || along > near || Math.abs(side) > clear || d < size[m * 3]) continue;
        near = along;
        const a = Math.atan2(dz, dx) + (side > 0 ? 1 : -1) * Math.asin(min(1, clear / d));
        ux = cos(a);
        uz = sin(a);
      }
      // A pole or the wanderer straight ahead: step aside.
      for (const post of balls.posts) {
        const dx = post.x - p[o],
          dz = post.z - p[o + 2],
          along = dx * ux + dz * uz,
          side = dx * uz - dz * ux,
          clear = RADIUS + post.r + 0.5;
        if (along < 0 || along > 7 || Math.abs(side) > clear) continue;
        const t = ((side > 0 ? -1 : 1) * (clear - Math.abs(side))) / max(1.5, along),
          l = hypot(1, t),
          x = (ux + uz * t) / l;
        uz = (uz - ux * t) / l;
        ux = x;
      }
      // Wedged in somewhere: try another way for a moment.
      this.stuck[i] = hypot(v[o], v[o + 2]) < 0.4 ? this.stuck[i] + STEP : max(0, this.stuck[i] - 4 * STEP);
      if (this.stuck[i] > 1) {
        [ux, uz] = i & 1 ? [uz, -ux] : [-uz, ux];
        if (this.stuck[i] > 1.6) this.stuck[i] = 0;
      }
      const top = min(19, sqrt(20 + 13 * max(0, s - r))),
        ax = (ux * top - v[o]) * 2,
        az = (uz * top - v[o + 2]) * 2,
        // Nobody may keep the others waiting for long.
        most = 10 + 2 * max(0, late - 4),
        part = min(1, most / (hypot(ax, az) || 1));
      pull[i * 2] = ax * part;
      pull[i * 2 + 1] = az * part;
    }
    return away;
  }

  /** A ball that rolls over the coloured edge of its new home is dyed; if it jumped, its neighbours do it. Returns who is not dry yet. */
  private paint(h: number) {
    const { balls, home, pits, size, coat, next, wet } = this;
    let busy = 0;
    for (let i = 0; i < COUNT; i++) {
      const o = i * 3,
        k = home[i],
        want = k === TRUTH ? 1 : 0;
      if (wet[i] < 1 || coat[i] !== want) busy++;
      if (wet[i] < 1) {
        const s = hypot(balls.v[o], balls.v[o + 1], balls.v[o + 2]);
        wet[i] = min(1, wet[i] + (max(s, 3) * h) / (2 * PI * RADIUS));
        if (wet[i] >= 1) coat[i] = next[i];
      } else if (coat[i] !== want) {
        const s = hypot(balls.p[o] - pits.shape[k * 4], balls.p[o + 2] - pits.shape[k * 4 + 1]);
        if (s < size[k * 3] + 0.9 && balls.held[i]) {
          next[i] = want;
          wet[i] = 0;
          const { w } = balls,
            l = hypot(w[o], w[o + 2]);
          this.local(i, [0, -1, 0], this.from);
          this.local(i, l > 0.05 ? [w[o] / l, 0, w[o + 2] / l] : [1, 0, 0], this.axis);
        }
      }
    }
    return busy;
  }

  /** A direction in the world as the ball itself sees it. */
  private local(i: number, [x, y, z]: number[], out: Float32Array) {
    const { q } = this.balls,
      a = -q[i * 4],
      b = -q[i * 4 + 1],
      c = -q[i * 4 + 2],
      d = q[i * 4 + 3],
      e = b * z - c * y + d * x,
      f = c * x - a * z + d * y,
      g = a * y - b * x + d * z;
    out[i * 3] = x + 2 * (b * g - c * f);
    out[i * 3 + 1] = y + 2 * (c * e - a * g);
    out[i * 3 + 2] = z + 2 * (a * f - b * e);
  }

  step() {
    if (this.asleep) return;
    this.count();
    this.shape(STEP);
    const away = this.guide();
    this.calm = away ? CALM : min(6, this.calm + STEP * 1.4);
    this.balls.step();
    const wet = this.paint(STEP);
    this.late += STEP;
    let still = !away && !wet && this.balls.stir < (this.calm > 5 ? 0.3 : 0.12);
    for (let k = 0; k < PITS * 3 && still; k++) still = Math.abs(this.speed[k]) < 0.02;
    this.quiet = still ? this.quiet + STEP : 0;
    if (this.quiet > 0.4) {
      this.asleep = true;
      this.balls.v.fill(0);
      this.balls.w.fill(0);
    }
  }
}
