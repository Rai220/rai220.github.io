import { AERIAL, B, body, BONES, BUILD, FINGER, FORE, HOLD, KNUCKLE, MUG, TAIL, UPPER } from "./body";
import type { Cast, Model } from "./cast";
import { abs, add, apply, atan2, clamp, cos, cross, damp, dot, hypot, mat4, max, min, mix, mix3, mul, norm, PI, pose, sin, smooth, sub, type M4, type V3 } from "./math";
import { Ribbon } from "./ribbon";
import { forward, joint, limbMatrix, reach, right, type Step } from "./rig";
import type { Shape } from "./shape";

export { BUILD, INK } from "./body";
const { thigh: THIGH, shin: SHIN, ankle: ANKLE } = BUILD;

export interface Stance {
  /** Point on the ground between the feet and direction of view. */
  root: V3;
  yaw: number;
  feet: [Step, Step];
  /** Hip height above the lower foot; less than full length bends the knees. */
  hips: number;
  lean?: number;
  sway?: number;
  /** Full control of the trunk instead of `hips`, `lean` and `sway`: the pelvis, then the chest against it. */
  body?: { at: V3; yaw: number; pitch: number; roll: number; twist: number; bend: number; tilt: number };
  /** Turns the chest further than `body` does, to look at somebody. */
  twist?: number;
  /** World point the face turns to. The chest follows when it is too far round for the neck. */
  look: V3;
  /** Hands in world space; null lets the arm hang and swing. */
  hands: [V3 | null, V3 | null];
  swing?: number;
  /** Angle of the hanging left arm, forwards above 0. */
  arm?: number;
  /** Direction of a handle at the target of the right hand, towards the thumb: the hand closes round it. */
  grip?: V3;
  /** Foot of the staff; null hides it. A right hand with a target closes round it. */
  staff: V3 | null;
  /** What the staff leans on when he has let go of it. */
  prop?: V3;
  /** Where the backpack stands when he has taken it off. */
  pack?: M4;
  /** Left and right hand: 1 opens the palm upwards, as one does who explains something. */
  tell?: [number, number];
  /** Left hand: 1 waves, or shades the eyes. */
  wave?: number;
  shade?: number;
  /** 1 closes the eyes, 0.5 is a smile. */
  blink?: number;
  /** Share of the scarf that is let out: 1 streams two metres down the wind. */
  scarf?: number;
  /** Pushes a point of the scarf out of whatever it would sink into. */
  drape?: (p: V3) => void;
}

/** A light part on a springy mount: shakes when its mount is jerked about. */
class Wobble {
  private x: V3 = [0, 0, 0];
  private v: V3 = [0, 0, 0];
  private at: V3 | null = null;
  private go: V3 = [0, 0, 0];
  constructor(
    private rate: number,
    private loss: number,
    private most: number,
  ) {}
  /** `push` is a steady force, such as wind. */
  step(at: V3, dt: number, push: V3 = [0, 0, 0]): V3 {
    if (!this.at || dt <= 0 || hypot(at[0] - this.at[0], at[1] - this.at[1], at[2] - this.at[2]) > 0.6) {
      this.at = at;
      this.go = [0, 0, 0];
      return this.x;
    }
    const n = Math.ceil(dt / 0.008),
      h = dt / n;
    for (let c = 0; c < 3; c++) {
      const go = (at[c] - this.at[c]) / dt,
        jerk = clamp((go - this.go[c]) / dt, -30, 30);
      this.go[c] = go;
      for (let i = 0; i < n; i++) {
        this.v[c] += (-this.x[c] * this.rate * this.rate - 2 * this.loss * this.rate * this.v[c] - jerk + push[c]) * h;
        this.x[c] = clamp(this.x[c] + this.v[c] * h, -this.most, this.most);
      }
    }
    this.at = at;
    return this.x;
  }
}

/** Pushes a point out of a rounded box that stands at `c` in the frame of `m`. */
function outside(p: V3, m: M4, c: V3, half: V3, round: number) {
  const x = p[0] - m[12], y = p[1] - m[13], z = p[2] - m[14],
    q = [m[0] * x + m[1] * y + m[2] * z - c[0], m[4] * x + m[5] * y + m[6] * z - c[1], m[8] * x + m[9] * y + m[10] * z - c[2]],
    d = [abs(q[0]) - half[0], abs(q[1]) - half[1], abs(q[2]) - half[2]],
    far = hypot(max(d[0], 0), max(d[1], 0), max(d[2], 0));
  if (far >= round) return;
  const n = [0, 0, 0];
  let push: number;
  if (far > 1e-5) {
    for (let i = 0; i < 3; i++) n[i] = (max(d[i], 0) / far) * Math.sign(q[i]);
    push = round - far;
  } else {
    const k = d[0] > d[1] ? (d[0] > d[2] ? 0 : 2) : d[1] > d[2] ? 1 : 2;
    n[k] = Math.sign(q[k]) || 1;
    push = round - d[k];
  }
  for (let i = 0; i < 3; i++) p[i] += (m[i] * n[0] + m[4 + i] * n[1] + m[8 + i] * n[2]) * push;
}
/** Pushes a point out of a straight limb that hangs from the origin of `m`. */
function beside(p: V3, m: M4, length: number, r: number) {
  const x = p[0] - m[12], y = p[1] - m[13], z = p[2] - m[14],
    t = clamp(-(m[4] * x + m[5] * y + m[6] * z), 0, length),
    dx = x + m[4] * t, dy = y + m[5] * t, dz = z + m[6] * t,
    d = hypot(dx, dy, dz);
  if (d >= r || d < 1e-5) return;
  p[0] += dx * (r / d - 1);
  p[1] += dy * (r / d - 1);
  p[2] += dz * (r / d - 1);
}

export class Robot {
  readonly base: number;
  readonly model: Model;
  private tails: Ribbon[];
  private m: M4[] = Array.from({ length: BONES }, mat4);
  private gaze = [0, 0, 0];
  private glance = [0, 0];
  private grip = 0;
  private glad = 0;
  private lampSwing = [0, 0, 0, 0];
  private lastHook: V3 | null = null;
  private ride = new Wobble(17, 0.32, 0.03);
  private whip = new Wobble(21, 0.09, 0.09);
  private mug = new Wobble(10.5, 0.10, 0.045);
  private last = 0;
  private at: V3 = [0, 1e6, 0];
  /** Position of the lantern flame, for the light it throws. */
  lamp: V3 = [0, -999, 0];
  head: V3 = [0, 0, 0];
  /** Direction he stands in. */
  yaw = 0;
  /** Called when a boot comes down and takes weight. */
  onstep?: (foot: Step) => void;
  private down = [1, 1];
  shown = true;
  /** Set when he is only a few pixels tall. */
  distant = false;

  /** Models can be passed in when there was time to build them earlier: for close views, and for shadows (null: the same). Not everybody has a scarf. */
  constructor(
    private cast: Cast,
    close = body(true),
    far: Shape | null = body(false),
    scarf = true,
  ) {
    this.base = cast.reserve(scarf ? BONES : B.Scarf);
    this.model = cast.add(close, 1, far ?? undefined);
    this.model.actors.set([this.base, 0, 1, 0]);
    this.tails = [];
    if (!scarf) return;
    this.tails = [new Ribbon(cast, this.base + B.Scarf, TAIL, 2.15 / (TAIL - 1), 0), new Ribbon(cast, this.base + B.Scarf + TAIL, TAIL, 1.42 / (TAIL - 1), 2.1)];
    this.tails[0].weight = 1.6;
    this.tails[1].weight = 9.4;
    this.tails[1].roll = 0.72;
    this.tails.forEach((t) => (t.edge = null));
  }

  solve(p: Stance, wind: V3, time: number, dt: number) {
    // After a long gap or in another place nothing is left of the last movement: he looks where he should, the lantern hangs.
    const anew = time - this.last > 0.5 || time < this.last || hypot(...sub(p.root, this.at)) > 2;
    if (anew) {
      this.lastHook = null;
      this.lampSwing.fill(0);
    }
    this.last = time;
    this.at = p.root;
    this.yaw = p.yaw;
    const { m } = this,
      local = mat4(),
      fwd = forward(p.yaw),
      rgt = right(p.yaw),
      sway = p.sway ?? 0,
      lean = p.lean ?? 0,
      twist = (p.swing ?? 0) * 0.13,
      low = min(p.feet[0].at[1], p.feet[1].at[1]),
      breath = sin(time * 1.55) * 0.004,
      ease = (a: number, b: number, rate: number) => (dt && !anew ? damp(a, b, rate, dt) : b);

    // Where he looks: eyes first, then the head, and the chest helps when the neck runs out.
    const from: V3 = [p.root[0], low - ANKLE + p.hips + 0.72, p.root[2]],
      base = p.body?.at ?? from,
      d = sub(p.look, [base[0], p.body ? base[1] + 0.72 : from[1], base[2]]),
      f = dot(d, fwd),
      r = dot(d, rgt),
      wanted = clamp(atan2(-r, f), -2.6, 2.6),
      round = Math.sign(wanted) * clamp((abs(wanted) - 0.75) * 0.5, 0, 0.72);
    this.gaze[2] = ease(this.gaze[2], round, 4);
    const turn = this.gaze[2],
      b = p.body;
    if (b) pose(m[B.Hip], ...b.at, b.yaw + turn * 0.2, b.pitch, b.roll);
    else pose(m[B.Hip], p.root[0] + rgt[0] * sway, low - ANKLE + p.hips, p.root[2] + rgt[2] * sway, p.yaw + twist * 0.7 + turn * 0.25, -lean * 0.4, -sway * 1.6);
    if (b) mul(m[B.Chest], m[B.Hip], pose(local, 0, 0.125 + breath, 0, b.twist + (p.twist ?? 0) + turn * 0.8, -b.bend, b.tilt));
    else mul(m[B.Chest], m[B.Hip], pose(local, 0, 0.125 + breath, 0, -twist * 2 + turn * 0.75, -lean, sway * 1.4));
    this.between(m[B.WaistA], m[B.Hip], m[B.Chest], [0, 0.090, 0], [0, -0.038, 0], 0.36);
    this.between(m[B.WaistB], m[B.Hip], m[B.Chest], [0, 0.112, 0], [0, -0.016, 0], 0.70);
    const neck = apply(m[B.Chest], [0, 0.42, 0]),
      held = atan2(m[B.Chest][8], m[B.Chest][10]), // which way the chest faces now
      eye = sub(p.look, add(neck, [0, 0.17, 0])),
      wrap = (a: number) => atan2(sin(a), cos(a)),
      yaw = clamp(wrap(atan2(-eye[0], -eye[2]) - held), -1.35, 1.35),
      pitch = clamp(atan2(eye[1], hypot(eye[0], eye[2])), -0.6, 0.5);
    this.glance[0] = ease(this.glance[0], clamp((yaw - this.gaze[0]) * 0.05, -0.016, 0.016), 14);
    this.glance[1] = ease(this.glance[1], clamp((pitch - this.gaze[1]) * 0.05, -0.014, 0.014), 14);
    this.gaze[0] = ease(this.gaze[0], yaw, 5);
    this.gaze[1] = ease(this.gaze[1], pitch, 5);
    pose(m[B.Head], neck[0], neck[1], neck[2], held + this.gaze[0], this.gaze[1], -this.gaze[0] * 0.08);
    this.between(m[B.Neck], m[B.Chest], m[B.Head], [0, 0.42, 0], [0, 0, 0], 0.5);
    // Leave room for both turns of the scarf under the casing, including when he nods.
    m[B.Head][13] += 0.046;
    this.head = apply(m[B.Head], [0, 0.17, 0]);
    this.face(p, time, ease);
    this.luggage(p, wind, dt);

    for (const [k, side] of [[0, -1], [1, 1]] as const) {
      const foot = p.feet[k];
      if (foot.down > this.down[k]) this.onstep?.(foot);
      this.down[k] = foot.down;
      const T = k ? B.ThighR : B.ThighL,
        a = apply(m[B.Hip], [side * BUILD.hip, -0.03, 0]),
        c = reach(a, foot.at, THIGH + SHIN - 0.002),
        ahead = forward(foot.yaw),
        knee = joint(a, c, THIGH, SHIN, norm(add(ahead, rgt, side * 0.12))),
        steep = clamp((a[1] - knee[1]) / THIGH);
      // The front of the thigh turns from forwards to upwards as he sits down.
      limbMatrix(m[T], a, knee, norm(mix3(mix3(fwd, ahead, 0.5), [0, 1, 0], smooth(0.55, 0.1, steep))));
      limbMatrix(m[T + 1], knee, c, ahead);
      pose(m[T + 2], c[0], c[1], c[2], foot.yaw - side * 0.1, foot.pitch, foot.roll ?? 0);
      // Toes stay flat while the heel comes up.
      mul(m[T + 3], m[T + 2], pose(local, side * 0.004, -0.0735, -0.080, 0, clamp(-foot.pitch, 0, 0.62), 0));
    }
    const stick = p.grip ?? (p.staff && !p.prop && p.hands[1] ? norm(sub(p.hands[1], p.staff)) : null);
    for (const k of [0, 1] as const) this.arm(p, k, stick, time, ease);
    this.staff(p, fwd, wind, time, dt);
    for (let i = 0; i < B.Scarf; i++) this.cast.set(this.base + i, m[i]);
    this.model.live = this.shown ? 1 : 0;
    this.model.tiny = this.distant;
    if (!this.tails.length) return;

    // In the crosswind at the lake and on the summit the loose ends slide round the
    // collar to leeward. Turning his head must never pull the knot across his face.
    const chest = m[B.Chest],
      speed = hypot(wind[0], wind[2]) + 0.01,
      behind = smooth(0.35, -0.1, -(wind[0] * chest[8] + wind[2] * chest[10]) / speed),
      lead = p.scarf && speed > 2.4 ? norm([wind[0] - 0.32 * wind[2], 0, wind[2] + 0.32 * wind[0]]) : null,
      knot = lead ? add(add(neck, lead, 0.087), [0, 0.012, 0]) : apply(m[B.Neck], [-0.092, 0.022, 0.070]),
      second = lead ? add(knot, [0, -0.028, 0]) : apply(m[B.Neck], [-0.078, 0.002, 0.086]),
      own = p.pack ? null : m[B.Pack],
      clear = (q: V3) => {
        // The ends often fly metres away. Only the arm can reach beyond the pack.
        if (lead) {
          if (abs(q[0] - neck[0]) < 0.86) {
            beside(q, m[B.ArmL], UPPER, 0.1);
            beside(q, m[B.ForeL], FORE, 0.105);
            beside(q, m[B.ArmR], UPPER, 0.1);
          }
          p.drape?.(q);
          return;
        }
        outside(q, m[B.Neck], [0, 0.045, 0], [0.02, 0.02, 0.02], 0.082);
        outside(q, m[B.Head], [0, 0.174, 0.02], [0.115, 0.086, 0.110], 0.075);
        outside(q, m[B.Chest], [0, 0.2, 0], [0.090, 0.130, 0.045], 0.085);
        outside(q, m[B.Hip], [0, 0, 0.03], [0.07, 0.03, 0.05], 0.085);
        if (own) {
          outside(q, own, [0, 0.17, 0.176], [0.085, 0.085, 0.040], 0.070);
          outside(q, own, [0, 0.352, 0.184], [0.160, 0.002, 0.002], 0.076);
        }
        beside(q, m[B.ArmL], UPPER, 0.075);
        beside(q, m[B.ForeL], FORE, 0.066);
        beside(q, m[B.ArmR], UPPER, 0.075);
        const x = q[0] - chest[12], y = q[1] - chest[13], z = q[2] - chest[14],
          side = chest[0] * x + chest[1] * y + chest[2] * z,
          front = 0.085 - (chest[8] * x + chest[9] * y + chest[10] * z);
        // A steady push, never a jerk: the wind may turn while an end is still in front.
        if (behind > 0 && front > 0 && front < 0.6 && side > -0.42 && side < 0.3) for (let i = 0; i < 3; i++) q[i] += chest[8 + i] * min(front * 0.5, 0.005) * behind;
        p.drape?.(q);
      };
    // The short end lies on the long one instead of running through it.
    const [long] = this.tails,
      // In a crosswind the heavy end trails a little lower and farther back.
      away: V3 = lead ? [-lead[2] * 0.8, -0.6, lead[0] * 0.8] : [chest[8], -0.43, chest[10]],
      apart = (q: V3, length: number) => {
        clear(q);
        const width = lead ? 0.222 * smooth(0, 0.44, length) : 0.13;
        for (let i = lead ? 1 : 3; i < long.p.length; i++) {
          const o = long.p[i],
            x = q[0] - o[0], y = q[1] - o[1], z = q[2] - o[2],
            r2 = x * x + y * y + z * z;
          if (r2 >= width * width) continue;
          const d = Math.sqrt(r2),
            push = (width - d) * 0.5, n = 0.3 / (d || 1);
          q[0] += (away[0] * 0.7 + x * n) * push;
          q[1] += (away[1] * 0.7 + y * n) * push;
          q[2] += (away[2] * 0.7 + z * n) * push;
        }
      };
    this.tails.forEach((t, k) => {
      t.length = p.scarf ?? 0.62;
      t.level = [chest[0], chest[1], chest[2]];
      t.fall = norm([chest[8] * 0.9 - chest[0] * (0.5 - k * 0.3), -0.8, chest[10] * 0.9 - chest[2] * (0.5 - k * 0.3)]);
      const anchor = k ? second : knot,
        contact = k ? apart : clear;
      t.step(anchor, wind, time, dt, lead ? (q, length) => {
        // Guide the gathered fabric below the chin and past the shoulder. Allow
        // enough room for the full width and the creases the shader adds later.
        if (length < 0.32) {
          const hold = smooth(0.32, 0.14, length);
          for (let i = 0; i < 3; i++) q[i] = mix(q[i], anchor[i] + length * (i === 1 ? (k ? -0.32 : -0.15) : lead[i]), hold);
        }
        if (length > 0.26) contact(q, length);
        const along = (q[0] - neck[0]) * lead[0] + (q[2] - neck[2]) * lead[2],
          push = min(0.375, 0.087 + length * 0.96) - along;
        if (push > 0) {
          q[0] += lead[0] * push;
          q[2] += lead[2] * push;
        }
      } : contact);
    });
  }

  /** A joint part of the way between two others, each with its own idea of where the point is. */
  private between(o: M4, a: M4, b: M4, pa: V3, pb: V3, t: number) {
    const y = norm(mix3([a[4], a[5], a[6]], [b[4], b[5], b[6]], t)),
      z = norm(mix3([a[8], a[9], a[10]], [b[8], b[9], b[10]], t)),
      x = norm(cross(y, z)),
      w = cross(x, y),
      c = mix3(apply(a, pa), apply(b, pb), t);
    o.set([...x, 0, ...y, 0, ...w, 0, ...c, 1]);
  }

  private face(p: Stance, time: number, ease: (a: number, b: number, rate: number) => number) {
    const { m } = this;
    // A blink every few seconds, now and then two in a row.
    const beat = time * 0.31 + 0.4,
      n = Math.floor(beat),
      when = ((n * 0.618) % 1) * 0.7,
      since = (beat - n - when) / 0.31,
      lid = (t: number) => (t > 0 && t < 0.15 ? sin((t / 0.15) * PI) : 0),
      shut = max(lid(since), n % 3 ? 0 : lid(since - 0.26)),
      asked = p.blink ?? 0;
    this.glad = ease(this.glad, max(p.wave ?? 0, asked > 0.3 && asked < 0.7 ? 1 : 0) > 0.5 ? 1 : 0, 14);
    const open = max(0.06, 1 - max(shut, asked >= 0.7 ? asked : 0)) * (1 - this.glad);
    for (const [bone, tall, wide] of [[B.Eyes, open, this.glad > 0.98 ? 0 : 1], [B.Smile, this.glad, this.glad > 0.02 ? 1 : 0]] as const) {
      const o = m[bone];
      o.set(m[B.Head]);
      // The eyes slide over the glass a moment before the head follows.
      o.set(apply(m[B.Head], [-this.glance[0], 0.178 + this.glance[1], -0.1212 + 6 * this.glance[0] ** 2]), 12);
      for (let i = 0; i < 3; i++) {
        o[i] *= wide;
        o[4 + i] *= tall;
      }
    }
  }

  /** Pack, mug and aerial hang on springs and lag behind every step. */
  private luggage(p: Stance, wind: V3, dt: number) {
    const { m } = this,
      local = mat4(),
      chest = m[B.Chest],
      sag = this.ride.step(apply(chest, [0, 0.2, 0.17]), dt),
      back = sag[0] * chest[8] + sag[1] * chest[9] + sag[2] * chest[10];
    if (p.pack) m[B.Pack].set(p.pack);
    else mul(m[B.Pack], chest, pose(local, 0, clamp(sag[1], -0.018, 0.012), clamp(back, 0, 0.016), 0, clamp(sag[1] * 1.4 + back * 1.2, -0.05, 0.05), 0));
    const hook = apply(m[B.Pack], MUG),
      q = this.mug.step(hook, dt, [wind[0] * 0.35, 0, wind[2] * 0.35]),
      away: V3 = [m[B.Pack][0], m[B.Pack][1], m[B.Pack][2]],
      // It rests against the canvas and only ever swings outwards.
      out = max(0.006, dot(q, away)),
      hang = norm(add(add([0, -0.075, 0], q, 1), away, out - dot(q, away)));
    limbMatrix(m[B.Mug], hook, add(hook, hang), [-m[B.Pack][8], -m[B.Pack][9], -m[B.Pack][10]]);
    const foot = apply(m[B.Head], AERIAL),
      h = m[B.Head],
      shake = this.whip.step(foot, dt, [wind[0] * 1.6, 0, wind[2] * 1.6]),
      up = norm([h[4] + h[0] * 0.20 + h[8] * 0.10 + shake[0] * 4, h[5] + h[1] * 0.20 + h[9] * 0.10, h[6] + h[2] * 0.20 + h[10] * 0.10 + shake[2] * 4]);
    limbMatrix(m[B.Aerial], foot, sub(foot, up), [-h[8], -h[9], -h[10]]);
  }

  private arm(p: Stance, k: 0 | 1, stick: V3 | null, time: number, ease: (a: number, b: number, rate: number) => number) {
    const { m } = this,
      side = k ? 1 : -1,
      A = k ? B.ArmR : B.ArmL,
      H = A + 2,
      chest = m[B.Chest],
      out: V3 = [chest[0] * side, chest[1] * side, chest[2] * side],
      ahead: V3 = [-chest[8], -chest[9], -chest[10]],
      a = apply(chest, [side * 0.202, 0.325, 0]),
      s = (p.swing ?? 0) * -side;
    let hand = p.hands[k] ?? apply(chest, [side * (0.262 + 0.008 * sin(time * 0.9 + k)), 0.325 - 0.508, -0.030 - s * 0.2]),
      // Elbows bend backwards and a little outwards, palms face the thigh.
      pole = norm(add(add([0, -0.25, 0], ahead, -0.9), out, 0.42)),
      palm = norm(add(add([0, 0, 0], out, -1), ahead, -0.35)),
      along: V3 | null = null,
      flat = 0,
      curl = 0.42 + 0.03 * sin(time * 0.7 + k);
    if (!k && p.arm !== undefined && !p.hands[0]) {
      // Hanging free: a pendulum with an elbow that folds a little on the way forward.
      const q = p.arm,
        l = 0.518 - 0.075 * clamp(q * 1.6 + 0.35);
      hand = apply(chest, [-0.250 - 0.02 * abs(q) + 0.006 * sin(time * 0.9), 0.325 - cos(q) * l, -0.035 - sin(q) * l]);
    }
    const told = p.tell?.[k] ?? 0;
    if (told) {
      palm = norm(mix3(palm, [ahead[0] * 0.3, 1, ahead[2] * 0.3], told));
      curl = mix(curl, 0.2, told);
      // The elbow stays down beside the ribs.
      pole = norm(add(pole, add([0, -1, 0], out, 0.3), told * 2));
    }
    // The hand takes a curve out to the side on its way up, never through the shoulder.
    const lift = (w: number, way: V3, to: V3) => {
      const u = 1 - w;
      hand = [0, 1, 2].map((i) => hand[i] * u * u + way[i] * 2 * u * w + to[i] * w * w) as V3;
    };
    if (!k && p.shade) {
      const w = smooth(0, 1, p.shade),
        h = m[B.Head];
      lift(w, apply(chest, [-0.40, 0.2, -0.3]), apply(h, [-0.215, 0.292, -0.150]));
      pole = norm(add(pole, add([out[0], -0.5, out[2]], ahead, 0.5), w * 2));
      along = norm([h[0] - h[8] * 0.25, h[1] - h[9] * 0.25 + 0.06, h[2] - h[10] * 0.25]);
      flat = smooth(0.45, 1, w);
      palm = norm(add(palm, [0, -1, 0], flat * 4));
      curl = mix(curl, 0.12, w);
    }
    if (!k && p.wave) {
      // The upper arm stays out to the side, the forearm swings, the open palm faces whoever he looks at.
      const w = smooth(0, 1, p.wave),
        q = 0.40 * sin(time * 8.2) * smooth(0.6, 1, p.wave),
        to = norm(sub(p.look, a)),
        // Up beside the head on the side he turns to.
        elbow = add(add(a, out, 0.225), [0, -0.075, 0]),
        up = add(add(elbow, [0, 1, 0], 0.262 * cos(q - 0.14)), out, -0.262 * sin(q - 0.14));
      lift(w, add(add(a, out, 0.36), ahead, 0.06), up);
      pole = norm(add(pole, add([0, -0.9, 0], out, 1), w * 2.4));
      palm = norm(mix3(palm, to, w));
      curl = mix(curl, 0.07 + 0.05 * sin(time * 8.2 + 1), w);
    }
    let bone: M4 | null = null;
    if (k && stick) {
      // The fingers close round the staff: the hand stands across it with the wrist behind.
      const grip = p.hands[1]!,
        from = add(add(a, [0, -0.30, 0]), ahead, -0.10),
        t = sub(grip, from),
        y = norm(add(t, stick, -dot(t, stick))),
        Y: V3 = [-y[0], -y[1], -y[2]],
        Z = cross(stick, Y);
      bone = m[H];
      bone.set([...stick, 0, ...Y, 0, ...Z, 0, 0, 0, 0, 1]);
      hand = sub(grip, apply(bone, HOLD));
      bone.set(hand, 12);
      pole = norm(add(add([0, -0.8, 0], ahead, -0.75), out, 0.5));
    }
    this.grip = k ? ease(this.grip, stick ? 1 : 0, 9) : this.grip;
    hand = reach(a, hand, UPPER + FORE - 0.004);
    const elbow = joint(a, hand, UPPER, FORE, pole),
      arm = norm(sub(hand, elbow));
    limbMatrix(m[A], a, elbow, ahead);
    limbMatrix(m[A + 1], elbow, hand, norm(add(ahead, palm, 0.5)));
    if (bone) bone.set(hand, 12);
    else {
      const dir = along ? norm(mix3(arm, along, flat)) : arm;
      limbMatrix(m[H], hand, add(hand, dir), palm);
    }
    // Fingers: open 0, relaxed about 0.4, closed round a stick 1.
    const c = k ? mix(curl, 1, this.grip) : curl,
      local = mat4(),
      x = side; // the thumb sits on this side of the palm
    mul(m[H + 1], m[H], pose(local, 0, KNUCKLE, 0, 0, 1.18 * c, 0));
    mul(m[H + 2], m[H + 1], pose(local, 0, -FINGER[0], 0, 0, 1.42 * c, 0));
    mul(m[H + 3], m[H + 2], pose(local, 0, -FINGER[1], 0, 0, 1.18 * c, 0));
    mul(m[H + 4], m[H], pose(local, x * 0.028, -0.026, -0.006, x * mix(0.2, 1.15, c), mix(0.35, 0.95, c), x * mix(0.72, 0.28, c)));
    mul(m[H + 5], m[H + 4], pose(local, 0, -0.034, 0, 0, mix(0.1, 0.85, c), 0));
  }

  private staff(p: Stance, fwd: V3, wind: V3, time: number, dt: number) {
    const { m } = this;
    if (!p.staff) {
      m[B.Staff].fill(0);
      m[B.Lamp].fill(0);
      this.lamp = [0, -999, 0];
      this.lastHook = null;
      return;
    }
    const top = p.prop ?? p.hands[1] ?? apply(m[B.HandR], HOLD),
      up = norm(sub(top, p.staff));
    limbMatrix(m[B.Staff], p.staff, sub(p.staff, up), fwd);
    const hook = apply(m[B.Staff], [0, 1.737, -0.128]),
      // The lantern is a damped pendulum driven by the hook it hangs from.
      L = this.lampSwing;
    if (this.lastHook && dt > 0) {
      const n = Math.ceil(dt / 0.012),
        h = dt / n;
      for (const [i, c] of [[0, 0], [1, 2]] as const) {
        const push = clamp((hook[c] - this.lastHook[c]) / dt, -4, 4);
        for (let k = 0; k < n; k++) {
          L[i + 2] += (-L[i] * 46 - L[i + 2] * 1.6 - push * 1.4 + wind[c] * 0.55 * (1 + 0.5 * sin(time * 2.7 + i))) * h;
          L[i] = clamp(L[i] + L[i + 2] * h, -0.7, 0.7);
        }
      }
    }
    this.lastHook = hook;
    const hang = norm([L[0], -1, L[1]]);
    limbMatrix(m[B.Lamp], hook, add(hook, hang), fwd);
    this.lamp = add(hook, hang, 0.11);
  }
}
