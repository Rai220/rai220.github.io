import { clamp, cos, damp, floor, hypot, max, mix, PI, sin, TAU, type V3 } from "./math";
import { forward, heading, right, turnTo, type Step } from "./rig";

interface Foot {
  /** Where it stands or was lifted, and where it is going to land. */
  x: number;
  z: number;
  yaw: number;
  toX: number;
  toZ: number;
  toYaw: number;
  up: boolean;
}
/** The two feet and the staff: distance from the middle line, lead, share of a stride and offset in it. */
const LIMBS = [
  { side: -0.1, ahead: 0, duty: 0.63, offset: 0, lift: 0.1 },
  { side: 0.1, ahead: 0, duty: 0.63, offset: 0.5, lift: 0.1 },
  { side: 0.36, ahead: 0.24, duty: 0.6, offset: 0.06, lift: 0.13 },
];
const ANKLE = 0.085;
const near = (a: number, b: number) => b + turnTo(b, a);

/**
 * Somebody on two feet, with a staff, who goes where he is told. Feet are put down one at a time
 * where the next step will need them, and stay there. Everything else follows from where they stand.
 */
export class Walker {
  x = 0;
  z = 0;
  yaw = 0;
  speed = 0;
  /** Called when a limb comes down: 0 left foot, 1 right foot, 2 staff. */
  onland?: (limb: number, x: number, z: number, yaw: number) => void;
  private vx = 0;
  private vz = 0;
  private phase = 0;
  private limbs: Foot[] = LIMBS.map(() => ({ x: 0, z: 0, yaw: 0, toX: 0, toZ: 0, toYaw: 0, up: false }));

  /** Puts him down somewhere, already walking at the given velocity. */
  place(x: number, z: number, yaw: number, vx = 0, vz = 0) {
    Object.assign(this, { x, z, yaw, vx, vz });
    this.limbs.forEach((f, i) => {
      const [a, b] = this.rest(i);
      Object.assign(f, { x: a, z: b, yaw, up: false });
    });
  }
  /** Where a limb would stand if he stopped now. */
  private rest(i: number): [number, number] {
    const f = forward(this.yaw),
      r = right(this.yaw),
      { side, ahead } = LIMBS[i];
    return [this.x + r[0] * side + f[0] * ahead, this.z + r[2] * side + f[2] * ahead];
  }

  /** Walks towards (x, z), a point that itself moves with velocity (vx, vz), and faces `face` when there is nowhere to go. */
  go(x: number, z: number, vx: number, vz: number, face: number, dt: number, top = 1.2) {
    const dx = x - this.x,
      dz = z - this.z,
      far = hypot(dx, dz),
      k = Math.min(far * 1.3, 2) / (far || 1);
    let wx = vx + dx * k,
      wz = vz + dz * k;
    const fast = hypot(wx, wz);
    if (fast > top) {
      wx *= top / fast;
      wz *= top / fast;
    }
    if (fast < 0.12) wx = wz = 0;
    this.vx = damp(this.vx, wx, 3.6, dt);
    this.vz = damp(this.vz, wz, 3.6, dt);
    this.speed = hypot(this.vx, this.vz);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const want = this.speed > 0.32 ? heading(this.vx, this.vz) : face;
    this.yaw += clamp(near(want, this.yaw) - this.yaw, -2.7 * dt, 2.7 * dt);

    // The clock of the legs runs with the distance covered, and stops once both feet are where they belong.
    const stride = 0.56 + 0.62 * this.speed,
      uneasy = this.limbs.some((f, i) => {
        const [a, b] = this.rest(i);
        return f.up || hypot(f.x - a, f.z - b) > 0.11 || Math.abs(near(f.yaw, this.yaw) - this.yaw) > 0.4;
      }),
      rate = max(this.speed / stride, uneasy ? 0.8 : 0);
    if (this.speed < 0.05 && !uneasy) return;
    this.phase += rate * dt;
    this.limbs.forEach((f, i) => {
      const { duty } = LIMBS[i],
        p = this.share(i);
      if (p < duty) {
        if (!f.up) return;
        Object.assign(f, { x: f.toX, z: f.toZ, yaw: f.toYaw, up: false });
        this.onland?.(i, f.x, f.z, f.yaw);
        return;
      }
      f.up = true;
      const [a, b] = this.rest(i),
        ahead = (1 - p + duty / 2) / max(rate, 0.3);
      f.toX = a + this.vx * ahead;
      f.toZ = b + this.vz * ahead;
      f.toYaw = near(this.yaw, f.yaw);
    });
  }
  private share(i: number) {
    const u = this.phase + LIMBS[i].offset;
    return u - floor(u);
  }

  /** The limb as it is now: 0 left foot, 1 right foot, 2 staff. */
  step(i: number, ground: (x: number, z: number) => number): Step {
    const f = this.limbs[i],
      { duty, lift } = LIMBS[i],
      p = this.share(i),
      y0 = ground(f.x, f.z),
      base = i < 2 ? ANKLE : 0,
      roll = i < 2 ? clamp(this.speed / 0.5) : 0;
    if (!f.up) {
      // Heel first, then the whole sole, then the toe.
      const heel = 1 - clamp(p / 0.1),
        toe = p < duty ? clamp((p - duty + 0.17) / 0.17) : 0;
      return { at: [f.x, y0 + base + toe * toe * 0.055 * roll, f.z], yaw: f.yaw, pitch: (heel * 0.3 - toe * toe * 0.62) * roll, down: 1 };
    }
    const q = clamp((p - duty) / (1 - duty)),
      e = q * q * (3 - 2 * q);
    return {
      at: [mix(f.x, f.toX, e), mix(y0, ground(f.toX, f.toZ), e) + base + sin(PI * q) * lift * (0.5 + 0.5 * clamp(this.speed)) + (1 - q) ** 2 * 0.055 * roll, mix(f.z, f.toZ, e)],
      yaw: mix(f.yaw, f.toYaw, e),
      pitch: (-0.62 * (1 - q) ** 2 + 0.3 * q * q) * roll,
      down: 0,
    };
  }
  /** Rise, sideways sway and twist of the body for the current step. */
  get beat(): V3 {
    const a = this.phase * TAU,
      go = clamp(this.speed / 0.6);
    return [0.016 * cos(2 * a - 0.8) * go, 0.022 * sin(a + 0.6) * go, cos(a - 0.4) * go];
  }
}
