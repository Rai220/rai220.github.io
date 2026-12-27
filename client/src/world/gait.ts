import { abs, clamp, cos, damp, hypot, max, min, mix, PI, sin, smooth, sqrt, TAU, type V3 } from "./math";
import { forward, right, turnTo, type Track } from "./rig";
import { BUILD, type Stance } from "./robot";

type P2 = [number, number];
/** Where a boot rests: the point under the ankle, direction, and how the ground leans along and across it. */
interface Plant {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Metres along the track. */
  s: number;
  pitch: number;
  roll: number;
}
/** One step: boot `k` travels from one resting place to the next while the body follows. */
interface Move {
  k: 0 | 1;
  from: Plant;
  to: Plant;
  time: number;
  /** Share of the step during which both boots still carry weight. */
  both: number;
  lift: number;
  /** Rolls off the toes, lands on the heel. A closing step does neither. */
  push: number;
  heel: number;
  /** The next step follows at once, so the heel of the standing boot already rises. */
  flows: boolean;
  c0: P2;
  c1: P2;
  v0: P2;
  v1: P2;
  h0: number;
  h1: number;
}
/** A number on a damped spring. */
class Spring {
  v = 0;
  constructor(
    public x: number,
    private rate: number,
    private loss: number,
  ) {}
  to(target: number, dt: number, push = 0) {
    const n = Math.ceil(dt / 0.012),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * this.rate * this.rate - 2 * this.loss * this.rate * this.v + push) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
}

const LEG = BUILD.thigh + BUILD.shin,
  /** Half the distance between the tracks of the two boots, and how far their toes point outwards. */
  SIDE = 0.092,
  TOES = 0.09,
  GRIP = 1.13,
  /** Height of the pelvis standing, and in the middle of a stride. */
  TALL = 0.99,
  WALKING = 0.962,
  /** The smaller of two heights, without a kink where they cross. */
  under = (a: number, b: number, k = 0.02) => {
    const h = clamp(0.5 + (0.5 * (b - a)) / k);
    return mix(b, a, h) - k * h * (1 - h);
  },
  ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10),
  mix2 = (a: P2, b: P2, t: number): P2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/** Ankle of a boot that has tipped over its toes (angle below 0) or over its heel (above 0). The edge it tips over stays put. */
export function ankle(p: Plant, tip: number): V3 {
  const f = forward(p.yaw),
    edge = tip < 0 ? BUILD.toe : -BUILD.heel,
    a = -edge,
    c = cos(tip),
    s = sin(tip),
    // In the plane of the boot: along the sole and away from it, turned about the edge.
    along = edge + a * c - BUILD.ankle * s,
    up = a * s + BUILD.ankle * c,
    cp = cos(p.pitch),
    sp = sin(p.pitch),
    flat = along * cp - up * sp;
  return [p.x + f[0] * flat, p.y + along * sp + up * cp, p.z + f[2] * flat];
}

/**
 * A walker who plans every step. A boot that is down does not move, whatever the body does; the
 * body is carried from one support to the next, dips when a boot lands and rises over the straight
 * leg. He speeds up when the place he is heading for is far, closes his boots when he gets there,
 * and turns round when it is behind him. A staff in the right hand works as a third leg.
 */
export class Walker {
  /** Metres along the track: where his boots are, and where his body is between two steps. */
  s = 0;
  along = 0;
  heading = 0;
  /** Seconds since he came to rest. */
  rest = 0;
  /** Called where a boot has just been put down. */
  onStep: (x: number, y: number, z: number, yaw: number) => void = () => {};
  private boots: [Plant, Plant];
  /** How far each boot has tipped over its toes, and over its heel when it landed. */
  private tips: [number, number] = [0, 0];
  private heels: [number, number] = [0, 0];
  private move: Move | null = null;
  private t = 0;
  private body: P2 = [0, 0];
  private speed: P2 = [0, 0];
  private last: P2 = [0, 0];
  private pull: P2 = [0, 0];
  /** 1 down the track, -1 back up: how he stands, and how he would like to. */
  private facing: 1 | -1 = 1;
  private want: 1 | -1 = 1;
  private onward: 1 | -1 = 1;
  private staff: { at: V3; from: V3; to: V3; t: number; time: number } = { at: [0, 0, 0], from: [0, 0, 0], to: [0, 0, 0], t: 1, time: 1 };
  private hip = new Spring(0, 20, 0.9);
  private sway = new Spring(0, 13, 0.85);
  private trunk = new Spring(0, 7.5, 0.42);
  private lean = new Spring(0, 6, 0.8);
  private arm = new Spring(0, 9, 0.5);
  private reach = new Spring(0.2, 9, 0.8);
  private base = 0;
  private pace = 0;
  /** 1 in full stride, 0 for single steps and at rest. */
  private vigour = 0;

  constructor(
    private track: Track,
    private ground: (x: number, z: number) => number,
    /** 0 where the ground bears him, 1 where boots and staff press into it. */
    private soft: (x: number, z: number) => number = () => 0,
  ) {
    this.boots = [this.plant(0, 0, 0), this.plant(1, 0, 0)];
  }

  /** Resting place of boot `k` for a body at `s`. `ahead` puts one boot in front of the other. */
  private plant(k: 0 | 1, s: number, ahead: number, yaw?: number, centre?: P2): Plant {
    const side = k ? 1 : -1,
      place = centre ? s : s + ahead * this.facing,
      p = this.track(place),
      h = yaw ?? this.course(place),
      r = right(h),
      f = forward(h),
      at: P2 = centre ? [centre[0] + f[0] * ahead, centre[1] + f[2] * ahead] : [p.x, p.z],
      x = at[0] + r[0] * side * SIDE,
      z = at[1] + r[2] * side * SIDE,
      out = h - side * TOES,
      g = forward(out),
      e = right(out),
      G = this.ground,
      along = G(x + g[0] * BUILD.toe, z + g[2] * BUILD.toe) - G(x - g[0] * BUILD.heel, z - g[2] * BUILD.heel),
      across = G(x + e[0] * 0.05, z + e[2] * 0.05) - G(x - e[0] * 0.05, z - e[2] * 0.05);
    return { x, z, y: G(x, z) - 0.013 * this.soft(x, z), yaw: out, s: place, pitch: Math.atan(along / (BUILD.toe + BUILD.heel)), roll: Math.atan(across / 0.1) };
  }

  /** Puts him down at once, standing. */
  place(s: number, facing: 1 | -1 = 1) {
    this.facing = this.want = this.onward = facing;
    this.move = null;
    this.s = this.along = s;
    this.boots = [this.plant(0, s, 0.05), this.plant(1, s, -0.03)];
    this.tips = [0, 0];
    this.heels = [0, 0];
    this.heading = this.course(s);
    this.body = this.last = this.middle();
    this.speed = [0, 0];
    this.pull = [0, 0];
    this.base = (this.boots[0].y + this.boots[1].y) / 2;
    for (const k of [this.sway, this.trunk, this.lean, this.arm]) k.set(0);
    this.hip.set(TALL);
    this.staff.at = this.staff.to = this.staffGoal(0.24);
    this.staff.t = 1;
    this.rest = 1;
  }
  private middle(): P2 {
    const [a, b] = this.boots;
    return [(a.x + b.x) / 2, (a.z + b.z) / 2];
  }
  /** Where the staff goes down: right of him and `ahead` of where he will be. */
  private staffGoal(ahead: number, at: P2 = this.body, yaw = this.heading): V3 {
    const f = forward(yaw),
      r = right(yaw),
      x = at[0] + f[0] * ahead + r[0] * 0.36,
      z = at[1] + f[2] * ahead + r[2] * 0.36;
    return [x, this.ground(x, z) - 0.03 * this.soft(x, z), z];
  }

  /** True while he is on his feet and still. */
  get standing() {
    return !this.move;
  }

  /** Direction of the track where he is, for whichever way he walks. */
  private course(s: number, facing = this.facing) {
    return this.track(s).yaw + (facing > 0 ? 0 : PI);
  }

  /** Chooses the next step. `turn` asks him to stand facing that way instead of along the track. */
  private plan(goal: number, turn: number | null) {
    const [a, b] = this.boots,
      here = (a.s + b.s) / 2,
      gap = goal - here,
      moving = hypot(...this.speed) > 0.12,
      split = abs(a.s - b.s);
    // A short way back is not worth turning round for. At rest he faces the trail ahead again.
    if (turn === null && gap * this.want < -1.1) this.want = this.want > 0 ? -1 : 1;
    else if (turn === null && gap * this.onward > -0.42 && this.rest > 1.1) this.want = this.onward;
    const want = this.want,
      yaw = turn ?? this.course(here, want),
      off = turnTo(this.heading, yaw),
      far = turn === null && want === this.facing ? gap * want : 0;
    if (moving || split > 0.16 || (far > 0.42 && abs(off) < 0.5)) return this.stride(goal, far, moving, split);
    if (abs(off) > 0.3) {
      const h1 = this.pivot(here, off);
      if (turn === null && abs(turnTo(h1, yaw)) < 0.3) this.facing = want;
    }
  }

  /** A step along the track, or the closing one that brings the boots together. */
  private stride(goal: number, far: number, moving: boolean, split: number) {
    // The boot behind goes next; from a stand the left one leads.
    const k: 0 | 1 = (this.boots[0].s - this.boots[1].s) * this.facing > 0.02 && split > 0.1 ? 1 : 0,
      still = this.boots[k ? 0 : 1],
      left = (goal - still.s) * this.facing;
    this.pace = damp(this.pace, clamp((far - 1.2) / 6), 1.6, 0.6);
    const goes = far > 0.3 && left > 0.3,
      long = mix(0.52, 0.65, this.pace),
      time = mix(0.64, 0.52, this.pace),
      // The last steps shorten, so that the closing one ends exactly at the goal.
      n = max(1, Math.ceil(left / long - 0.05)),
      l = min(long, left / n),
      to = goes ? this.plant(k, still.s, l) : this.plant(k, still.s, k ? -0.07 : 0.06),
      h1 = this.heading + turnTo(this.heading, this.course((still.s + (goes ? to.s : still.s)) / 2)),
      v = goes ? (l * (n > 1 ? 1 : 0.62)) / time : 0,
      f = forward(h1);
    this.begin(k, to, h1, [f[0] * v, f[2] * v], goes
      ? { time: time * (moving ? 1 : 1.2), both: moving ? 0.21 : 0.34, lift: mix(0.075, 0.095, this.pace), push: moving ? 0.66 : 0.42, heel: 0.24, flows: true }
      : { time: moving ? 0.62 : 0.56, both: 0.2, lift: 0.055, push: moving ? 0.5 : 0.2, heel: 0.03, flows: false });
  }

  /** A step on the spot: the boot on the inside opens the turn, the other one follows it. */
  private pivot(s: number, off: number) {
    const [a, b] = this.boots,
      inner: 0 | 1 = off > 0 ? 0 : 1,
      opened = abs(turnTo(b.yaw + TOES, a.yaw - TOES)) > 0.3,
      k: 0 | 1 = opened ? (inner ? 0 : 1) : inner,
      yaw = opened ? this.boots[inner].yaw + (inner ? TOES : -TOES) : this.heading + clamp(off, -1.15, 1.15),
      to = this.plant(k, s, k ? -0.02 : 0.03, yaw, this.middle()),
      h1 = opened ? yaw : this.heading + turnTo(this.heading, yaw) * 0.5;
    this.begin(k, to, h1, [0, 0], { time: 0.46, both: 0.2, lift: 0.06, push: 0.28, heel: 0.04, flows: false });
    return h1;
  }

  private begin(k: 0 | 1, to: Plant, h1: number, v1: P2, manner: Pick<Move, "time" | "both" | "lift" | "push" | "heel" | "flows">) {
    const other = this.boots[k ? 0 : 1],
      c1: P2 = [(other.x + to.x) / 2, (other.z + to.z) / 2],
      staff = this.staff;
    this.move = { k, from: this.boots[k], to, c0: this.body, c1, v0: this.speed, v1, h0: this.heading, h1, ...manner };
    this.t = 0;
    this.rest = 0;
    // The staff travels with the left boot and lands with it; it never lags further than an arm reaches.
    if (!k || hypot(staff.to[0] - c1[0], staff.to[2] - c1[1]) > 0.62) {
      staff.from = staff.at;
      staff.to = this.staffGoal(manner.flows ? 0.36 + hypot(...v1) * 0.1 : 0.24, c1, h1);
      staff.t = 0;
      staff.time = manner.time * 0.94;
    }
  }

  /** Moves on by `dt` towards the goal. */
  step(dt: number, goal: number, turn: number | null = null) {
    if (dt <= 0) return;
    // A step that ends is followed by the next one within the same frame.
    for (let left = dt; ; ) {
      if (!this.move) this.plan(goal, turn);
      const m = this.move as Move | null;
      if (!m || left < 1e-5) break;
      const h = min(left, m.time - this.t);
      this.t += h;
      left -= h;
      if (this.t >= m.time - 1e-5) {
        this.boots[m.k] = m.to;
        this.tips[m.k] = 0;
        this.heels[m.k] = m.heel;
        this.heels[m.k ? 0 : 1] = 0;
        this.onStep(m.to.x, m.to.y, m.to.z, m.to.yaw);
        this.body = m.c1;
        this.speed = m.v1;
        this.heading = m.h1;
        this.s = (this.boots[0].s + this.boots[1].s) / 2;
        this.move = null;
      }
    }
    if (!this.move) {
      this.rest += dt;
      this.t = 0;
    }
    if (this.staff.t < 1) this.staff.t = min(1, this.staff.t + dt / this.staff.time);
    const m = this.move as Move | null;
    this.along = m ? mix(this.s, (this.boots[m.k ? 0 : 1].s + m.to.s) / 2, this.t / m.time) : this.s;
  }
  /** Pose for this moment. Call once per frame after `step`. */
  stance(dt: number, time: number): Stance {
    const m = this.move,
      u = m ? this.t / m.time : 0,
      stand = m ? (m.k ? 0 : 1) : 0,
      side = m ? (stand ? 1 : -1) : 0, // of the leg that carries the body
      air = m && u >= m.both ? (u - m.both) / (1 - m.both) : -1; // progress of the boot in the air
    // The body glides from support to support, quickest while both boots push.
    let c: P2 = this.body,
      heading = this.heading,
      base = (this.boots[0].y + this.boots[1].y) / 2;
    if (m) {
      const u2 = u * u,
        u3 = u2 * u,
        h = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * m.time, 3 * u2 - 2 * u3, (u3 - u2) * m.time],
        on = this.boots[stand].y;
      c = [0, 1].map((i) => h[0] * m.c0[i] + h[1] * m.v0[i] + h[2] * m.c1[i] + h[3] * m.v1[i]) as P2;
      heading = m.h0 + turnTo(m.h0, m.h1) * ease(clamp(u * 1.05));
      base = mix((m.from.y + on) / 2, (m.to.y + on) / 2, smooth(0.15, 1, u));
    }
    const f = forward(heading),
      r = right(heading),
      v: P2 = dt > 0 ? [(c[0] - this.last[0]) / dt, (c[1] - this.last[1]) / dt] : [0, 0],
      // Smoothed acceleration tips the trunk and swings whatever hangs from it.
      surge = clamp(((v[0] - this.pull[0]) * f[0] + (v[1] - this.pull[1]) * f[2]) * 14, -5, 5),
      go = clamp(abs(v[0] * f[0] + v[1] * f[2]) / 1.1);
    this.pull = mix2(this.pull, v, 1 - Math.exp(-dt * 14));
    this.last = c;
    this.base = base;

    // Up and down: lowest just after a boot has landed, highest over the straight leg.
    const flows = (this.vigour = damp(this.vigour, m?.flows ? 1 : 0, 9, dt)),
      idle = 0.5 * sin(time * 0.83) + 0.5 * sin(time * 0.37 + 1),
      bob = m ? -cos(TAU * (u - 0.07)) * mix(0.008, 0.019, flows) : 0,
      hip = this.hip.to(mix(TALL - 0.008 * abs(idle), WALKING, go) + bob, dt),
      sway = this.sway.to(m ? side * 0.036 * sin(PI * u) : 0.022 * idle, dt),
      swing = side * cos(PI * u) * mix(0.4, 1, flows),
      roll = sway * 1.2,
      yaw = heading + swing * 0.085 * go;
    let y = base + hip;
    /** Joint of the leg under a pelvis at height 0. */
    const socket = [-1, 1].map((e): V3 => {
      const x = e * BUILD.hip + sway;
      return [c[0] + cos(yaw) * x, sin(roll) * e * BUILD.hip - 0.03, c[1] - sin(yaw) * x];
    });
    /** Highest pelvis that still lets leg `k` reach the point. */
    const limit = (k: number, to: V3, long: number) =>
      to[1] - socket[k][1] + sqrt(max(0.05, (LEG * long) ** 2 - (to[0] - socket[k][0]) ** 2 - (to[2] - socket[k][2]) ** 2));

    const feet: V3[] = [],
      tip = [0, 0];
    if (m && air >= 0) {
      // Off the toes, past the other boot, down on the heel. The body gives way for the boot about to land.
      const e = mix(air, ease(air), 0.62),
        from = ankle(m.from, -m.push),
        to = ankle(m.to, m.heel),
        arc = sin(PI * air) ** 1.1;
      feet[m.k] = [mix(from[0], to[0], e), mix(from[1], to[1], smooth(0, 1, air)) + arc * m.lift, mix(from[2], to[2], e)];
      tip[m.k] = air < 0.62 ? mix(-m.push, 0.02, smooth(0, 0.62, air)) : mix(0.02, m.heel, smooth(0.62, 1, air));
      y = under(y, limit(m.k, feet[m.k], 0.99));
    }
    for (const k of [0, 1] as const) {
      if (feet[k]) continue;
      const p = this.boots[k],
        behind = m?.k === k,
        landing = this.heels[k] * (1 - smooth(0, 0.16, m && !behind ? u : m ? 1 : this.rest * 8)),
        passed = (socket[k][0] - p.x) * f[0] + (socket[k][2] - p.z) * f[2];
      // A boot stays where it is and tips over an edge: over the heel when it lands, over the toes when the body has passed.
      if (landing > 0.002 || (passed < 0 && !behind)) tip[k] = landing;
      else {
        let low = behind ? mix(this.tips[k], m!.push, smooth(0, m!.both, u)) : m?.flows ? 0.17 * smooth(0.66, 1, u) : 0,
          high = behind ? 1 : m?.flows ? max(low, min(0.5, passed * 2.5)) : low;
        if (limit(k, ankle(p, -low), 0.985) < y)
          for (let i = 0; i < 9 && high - low > 1e-3; i++) {
            const mid = (low + high) / 2;
            if (limit(k, ankle(p, -mid), 0.985) < y) low = mid;
            else high = mid;
          }
        tip[k] = -low;
        if (!behind) this.tips[k] = low;
      }
      feet[k] = ankle(p, tip[k]);
      y = under(y, limit(k, feet[k], 0.992), 0.008);
    }

    // Trunk: leans into the walk and into every push, twists against the hips.
    const incline = clamp(this.boots[stand].pitch, -0.2, 0.25),
      bend = this.lean.to(0.035 + (0.055 + incline * 0.38) * go, dt) + this.trunk.to(0, dt, surge * 0.9) + 0.012 * cos(TAU * (u - 0.12)) * go,
      at: V3 = [c[0] + r[0] * sway, y, c[1] + r[2] * sway],
      staff = this.staff,
      w = staff.t;
    if (w < 1) {
      const q = smooth(0.1, 1, w),
        up = sin(PI * clamp((w - 0.06) / 0.94)) ** 1.3;
      staff.at = [mix(staff.from[0], staff.to[0], q), mix(staff.from[1], staff.to[1], q) + 0.13 * up, mix(staff.from[2], staff.to[2], q)];
    } else staff.at = staff.to;
    // The hand keeps its grip: it reaches ahead while the staff comes down and trails as he passes it.
    const ahead = (staff.at[0] - at[0]) * f[0] + (staff.at[2] - at[2]) * f[2],
      push = this.reach.to(clamp(0.17 + ahead * 0.36, 0.02, 0.36), dt),
      hx = at[0] + r[0] * 0.315 + f[0] * push,
      hz = at[2] + r[2] * 0.315 + f[2] * push,
      far = hypot(hx - staff.at[0], hz - staff.at[2]);
    return {
      root: [c[0], 0, c[1]],
      yaw: heading,
      hips: 0,
      body: { at, yaw, pitch: -bend * 0.35, roll, twist: -swing * 0.2 * go, bend: bend * 0.8, tilt: -roll * 0.9 },
      feet: [0, 1].map((k) => {
        const p = this.boots[k],
          fly = m?.k === k && air >= 0,
          to = fly ? m!.to : p;
        return {
          at: feet[k],
          // The model turns its boots out by itself; here every boot has its own direction.
          yaw: p.yaw + turnTo(p.yaw, to.yaw) * ease(max(0, air)) + (k ? 0.1 : -0.1),
          pitch: tip[k] + mix(p.pitch, to.pitch, max(0, air)),
          roll: mix(p.roll, to.roll, max(0, air)),
          down: fly ? 0 : 1,
        };
      }) as Stance["feet"],
      look: [0, 0, 0],
      hands: [null, [hx, staff.at[1] + sqrt(max(0.3, GRIP * GRIP - far * far)), hz]],
      arm: this.arm.to(swing * 0.4 * go, dt, -surge * 1.2),
      staff: staff.at,
    };
  }
  /** Point on the ground under him. */
  get at(): V3 {
    return [this.last[0], this.base, this.last[1]];
  }
}
