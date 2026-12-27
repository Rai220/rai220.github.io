import { Beams } from "../beams";
import type { Engine, View } from "../engine";
import { Gusts } from "../gusts";
import { add, clamp, cos, damp, mat4, mix3, norm, PI, pose, sin, smooth, sub, type M4, type V3 } from "../math";
import { Mosaic } from "../mosaic";
import { Pictures } from "../pictures";
import { before, PLAZA } from "../places";
import type { Anchor } from "../rail";
import { footfall, forward, path, right } from "../rig";
import { crossing, host, isTall, lens, look, TO_WALL, type Kit, type Now, type Scene } from "../scene";
import { Shape } from "../shape";
import { drift, floodlight, ironwork, Stele } from "../stele";
import { crown, DEPTH, FLOODS, PANEL, SLAB, within } from "../wall";

/** The screen hides the wall while the tiles take flight. Beyond it the wall comes together again. */
const HERE: Anchor = ["#media", 0],
  LAID = TO_WALL[1],
  READ: Anchor = ["#media .copy", 0.14],
  LEFT: Anchor = ["#media .copy", 1],
  GONE: Anchor = ["#projects > .copy", 0];
/** Seconds the whole assembly takes at least, however fast the reader scrolls. */
const HASTE = 1.5,
  /** Seconds a picture stays when nobody points at the list any more. */
  STAY = 9;

/** World point behind a point of the screen; z runs from -1 at the lens to 1 at the far end. */
function unproject(m: M4, x: number, y: number, z: number): V3 {
  const at = (r: number) => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12];
  return [at(0) / at(3), at(1) / at(3), at(2) / at(3)];
}

/** Dusk. The RoboFuture mosaic stands alone in the desert. */
export function monument({ engine }: Kit): Scene {
  const { gl, cast, land } = engine,
    [X, Y, Z] = PLAZA,
    /** Front of the wall; it faces down the valley, so left and right swap for whoever looks at it. */
    home: V3 = [X, Y, Z - DEPTH / 2],
    mosaic = new Mosaic(gl, home),
    pictures = new Pictures(gl),
    stele = new Stele(gl, mosaic, () => engine.quality),
    beams = new Beams(gl, mosaic),
    gusts = new Gusts(gl, [X - 2, Z - 22, 44, 30]),
    at = (u: number, v: number, w: number): V3 => [home[0] - u, home[1] + v, home[2] - w],
    ground = (x: number, z: number) => land.height(x, z);
  const bone = cast.reserve(1 + FLOODS.length),
    iron = cast.add(ironwork(new Shape()), 1),
    lights = cast.add(floodlight(new Shape()), FLOODS.length);
  iron.actors.set([bone, 0, 1, 0]);
  cast.set(bone, pose(mat4(), ...home, PI));
  FLOODS.forEach(([u, , w], i) => {
    lights.actors.set([bone + 1 + i, 0, 1, 0], i * 4);
    cast.set(bone + 1 + i, pose(mat4(), ...at(u, 0, w), PI + 0.05 * sin(u * 3)));
  });
  iron.live = lights.live = 0;
  land.raise(X - 22, Z - 14, X + 26, Z + 12, (x, z) => drift(home[0] - x, home[2] - z));
  // The afterglow comes from behind: the whole plaza lies in the shadow of the wall.
  land.block(X - 11, Z, X + 12, Z + 14, Y + 15.3);

  // He crosses the terrace and stops where the whole picture fits into his eyes.
  const plan = (u: number, w: number): [number, number] => [home[0] - u, home[2] - w],
    track = path([plan(-13.2, 7.9), plan(-12.1, 10), plan(-10.4, 11.5), plan(-8.7, 11.5), plan(-7.9, 10.2)]),
    STRIDE = 1.32,
    end = Math.floor(track.total / (STRIDE / 2)) * (STRIDE / 2);
  let gone = 0,
    speed = 0,
    /** 0 on his way, 1 when he has drawn up his feet and stands. */
    stands = 0,
    fresh = true;
  /** How far each lamp has warmed up. */
  const on = FLOODS.map(() => 0);
  /** How far along the wall the reader has walked with the list, 0..1. */
  let stroll = 0;
  /** Until when he waves back, or looks at the spot where a stone hit the wall. */
  let greets = -1,
    startled = -1,
    spot: V3 = [0, 0, 0],
    head: V3 = [0, -999, 0],
    clock = 0;
  /** The lamps on the sand, and with them the wanderer, belong to the scene that set them last. */
  let lamps: Engine["lamps"] | null = null;
  const ours = () => engine.lamps === lamps || (!engine.lamps[0] && !engine.lamps[1]),
    release = () => {
      if (engine.lamps === lamps) engine.lamps = [null, null];
      lamps = null;
    };
  /** Picture the reader has asked for, and seconds until the wall forgets it. */
  let wanted = -1,
    patience = 0,
    said = "",
    calm = false;
  function walk({ through, time, dt, robot, still }: Now, gaze: V3) {
    // Nobody walks backwards: if the reader turns round, he stays and watches the wall come down.
    const goal = still ? end : Math.max(fresh ? 0 : gone, Math.round((through(HERE, LAID) * end) / (STRIDE / 2)) * (STRIDE / 2)),
      gap = goal - gone;
    if (fresh || still) gone = goal;
    // In a hurry he steps out, but he never slides.
    const most = 1.35 + 0.12 * Math.abs(gap);
    speed = damp(speed, clamp(gap * 1.4, -most, most), 5, dt);
    gone += speed * dt;
    const rests = gone > end - 0.06 && Math.abs(speed) < 0.12 ? 1 : 0;
    stands = fresh || still ? rests : clamp(stands + clamp(rests - stands, -dt * 3, dt * 1.6));
    const p = track(gone),
      f = forward(p.yaw),
      r = right(p.yaw),
      beat = (gone / STRIDE) * PI * 2,
      go = clamp(Math.abs(speed)),
      // The foot behind comes up beside the other one.
      step = (k: 0 | 1) => {
        const s = footfall(gone, track, ground, { stride: STRIDE, offset: k * 0.5, side: k ? 0.1 : -0.1, lift: 0.1, ankle: 0.085 }),
          q = smooth(0, 1, stands),
          side = k ? 0.13 : -0.12,
          x = p.x + r[0] * side + f[0] * (k ? 0.07 : -0.03),
          z = p.z + r[2] * side + f[2] * (k ? 0.07 : -0.03),
          far = Math.hypot(x - s.at[0], z - s.at[2]);
        s.at = mix3(s.at, [x, ground(x, z) + 0.085, z], q);
        s.at[1] += Math.sin(PI * q) * Math.min(0.09, far * 0.3);
        return { ...s, yaw: s.yaw - q * (k ? 0.24 : -0.2), pitch: s.pitch * (1 - q) };
      },
      staff = footfall(gone, track, ground, { stride: STRIDE, offset: 0, side: 0.44, ahead: 0.28, lift: 0.14, duty: 0.6, ankle: 0, roll: 0 }).at,
      grip: V3 = [p.x + r[0] * 0.36 + f[0] * 0.2, ground(p.x, p.z) + 1.12, p.z + r[2] * 0.36 + f[2] * 0.2];
    robot.solve(
      {
        root: [p.x, 0, p.z], yaw: p.yaw, feet: [step(0), step(1)],
        hips: 0.95 + 0.016 * cos(2 * beat - 0.8) * go + 0.032 * stands, lean: 0.03 * go - 0.03 * (1 - go), sway: 0.02 * sin(beat + 0.6) * go + 0.018 * (1 - go), swing: cos(beat - 0.4) * go,
        look: gaze, wave: smooth(0, 0.35, Math.min(greets - time, time - greets + 2.8)), hands: [null, add(staff, norm(sub(grip, staff)), 1.13)], staff,
      },
      [-2.7 + 0.8 * sin(time * 0.6), 0.45 + 0.3 * sin(time * 0.9 + 1), -0.8], time, dt,
    );
  }

  let heard = 0,
    rattles = -1,
    visible = false;
  const solids = () => {
    if (!visible) return;
    mosaic.draw();
    stele.draw();
  };
  const blends = () => {
    if (!visible) return;
    gusts.draw();
    beams.draw();
    mosaic.glint();
  };
  return {
    from: TO_WALL[0],
    to: GONE,
    knots(ratio) {
      const tall = isTall(ratio),
        shift: [number, number] = tall ? [0, 0.5] : [0.5, -0.1],
        fov = (f: number) => (tall ? 61 : lens(f, ratio)),
        see = (u: number, v: number, w: number, tu: number, tv: number) => look(at(u, v, w), at(tu, tv, 0), 180),
        climb = crossing([LEFT, GONE]);
      return [
        ...[LAID, READ, LEFT].map((at) => ({ at, ...(tall ? see(-11, 4, 48, 0, 6.6) : see(-20, 2.2, 34, -0.9, 6.9)), fov: fov(41.5), shift, mood: 4, veil: -0.86, rest: true })),
        // Rise past the right edge of the wall, then turn towards the flags on the dune.
        { at: climb(0.28), ...(tall ? see(-14, 4.6, 44, 0, 6.6) : see(-22.5, 3, 30, -1, 6.6)), fov: fov(43), shift: tall ? shift : [0.46, -0.1], mood: 4, veil: -0.5 },
        { at: climb(0.48), ...(tall ? see(-19, 6, 34, -2, 6) : see(-24, 5.2, 22, -1, 6)), fov: fov(48), shift: tall ? [0, 0.3] : [0.28, -0.05], mood: 3.95, veil: -0.25 },
        { at: climb(0.68), eye: at(-25, 15, -6), yaw: 200, pitch: -3, fov: fov(48), mood: 3.7 },
        { at: climb(0.84), eye: at(-21, 28, -55), yaw: 190, pitch: -7, fov: fov(47), mood: 3.5 },
        { at: GONE, eye: [24, 68, -1292], yaw: 186, pitch: -12, fov: fov(46), mood: 3.25 },
      ];
    },
    layout(ratio) {
      mosaic.stars = isTall(ratio) ? 0.62 : 1;
    },
    enter() {
      engine.solids.push(solids);
      engine.blends.push(blends);
      fresh = true;
      pictures.load();
    },
    leave() {
      engine.solids = engine.solids.filter((d) => d !== solids);
      engine.blends = engine.blends.filter((d) => d !== blends);
      release();
      iron.live = lights.live = 0;
    },
    ready: () => [mosaic, stele, beams, gusts].every((part) => part.ready()),
    camera({ view, time, dt, pointer, through, still }): View {
      // While he reads, the reader strolls along the wall and sways a little: that makes the gold
      // flicker. The stroll has inertia, so a jump of the page does not jerk the wall.
      const { eye, at: ahead } = view,
        d = norm(sub(ahead, eye)),
        /** Metres to the plane of the wall. In low windows the lens is still behind it when this part of the page begins. */
        away = (home[2] - eye[2]) / d[2],
        near = through(HERE, READ) * (1 - through(LEFT, GONE)) * smooth(4, 16, away),
        goal = through(READ, LEFT);
      stroll = fresh || still ? goal : damp(stroll, goal, 2.6, dt);
      if (!near) return view;
      const middle = add(eye, d, away),
        moved = add(eye, [
          (-5.2 * stroll - 1.3 * sin(time * 0.17) - pointer[0] * 1.2) * near,
          (0.2 * stroll + 0.25 * sin(time * 0.23 + 1) + pointer[1] * 0.45) * near,
          -2.2 * stroll * near,
        ]);
      return { ...view, eye: moved, at: add(moved, norm(sub(middle, moved)), 50) };
    },
    update(now) {
      const { dt, time, through, robot, still, view, sound } = now,
        far = Math.hypot(view.eye[0] - home[0], view.eye[2] - home[2]);
      clock = time;
      calm = still;
      // The wall is hidden beyond the ridge from the far shore. Reveal it behind
      // the cinema screen so that the first sight of it is the flight of tiles.
      visible = through(...TO_WALL) > 0.2;
      if (!visible) {
        release();
        iron.live = lights.live = 0;
        fresh = true;
        return;
      }
      engine.veil[1] = isTall(now.ratio) ? 0.69 : 0.83;
      mosaic.far = far > 95;
      // Until the cinema the edge of the plateau hides the foot of the monument.
      iron.live = far > 125 || view.eye[2] < -1480 ? 0 : 1;
      lights.live = iron.live * FLOODS.length;
      mosaic.thick = engine.quality > 0.4;
      gusts.force = 1.25 * clamp((engine.quality - 0.4) * 5) * smooth(110, 70, far);
      // The lamps strike one after another and take a second to reach full power. Only the lamps
      // stutter, not the wall: a flashing wall would be unkind to sensitive eyes.
      const dusk = 1 - smooth(0.46, 0.7, through(LEFT, GONE)),
        full = 130 * (0.4 + 0.6 * through(...TO_WALL));
      let glow = 0;
      FLOODS.forEach((_, i) => {
        const o = i * 4 + 3,
          goal = dusk > 0.12 + i * 0.17 ? 1 : 0,
          p = fresh || still ? goal : damp(on[i], goal, goal ? 2.6 : 5, dt),
          strike = p > 0.03 && p < 0.75 ? 0.55 + 0.45 * sin(time * 71 + i * 9) * sin(time * 43 + i * 5) : 1;
        on[i] = p;
        mosaic.floods[o] = full * p;
        beams.flicker[i] = strike;
        glow += (p * strike) / FLOODS.length;
      });
      // The wall follows the reader, but never faster than tiles can fly.
      const laid = still ? 1 : through(HERE, LAID);
      if (fresh || still) mosaic.settle(laid);
      else mosaic.level += clamp(laid - mosaic.level, -dt / HASTE, dt / HASTE);
      if ((patience -= dt) < 0) wanted = -1;
      if (still) mosaic.replace(wanted);
      else mosaic.show(mosaic.level > 0.99 ? wanted : -1);
      mosaic.update(dt, time);
      // Smalt clicks where it meets the mortar, and again when a wave of turning tiles runs over the wall.
      if (sound && before(view.eye) < 8 && (Math.abs(mosaic.level - heard) > 0.002 || time < rattles)) {
        heard = mosaic.level;
        sound.tile(0.25 + 0.4 * Math.random(), engine.project(at(18 * Math.random() - 9, clamp(mosaic.edge, 1, 11), 0))[0]);
      }
      // Once over the screen the foreground light comes from the wall.
      const dim = smooth(-4, -11, before(view.eye));
      if (host(now) === "wall") {
        robot.shown = true;
        // He watches the wall grow, then the robot on it, and turns to whatever stirs.
        const gaze: V3 =
          time < greets ? view.eye
          : time < startled ? spot
          : wanted >= 0 ? at(-2 + 5 * sin(time * 0.5), 8.6, 0.5)
          : at(0.6 + sin(time * 0.2), clamp(mosaic.edge, 4, 10.6), 0.5);
        walk(now, gaze);
        // What the floodlights spill on the sand fades while the wall sinks behind the dunes, so nobody sees the lamp change hands.
        const spill = glow * dim;
        if (dim > 0 && ours())
          engine.lamps = lamps = [
            { at: at(-1, 2.6, 5), radius: 8, color: [1.5 * spill, 1.05 * spill, 0.62 * spill] },
            { at: robot.lamp, radius: 1.8, color: [2.4 * dim, 1.35 * dim, 0.6 * dim] },
          ];
        else release();
        head = robot.head;
        const { x, z } = track(gone);
        beams.feet.set([x, ground(x, z), z, glow]);
      } else {
        release();
        beams.feet[3] = 0;
      }
      fresh = false;
    },
    api: {
      screen(title, sign) {
        const next = pictures.find(sign);
        // Another row by the same publisher has the same picture: the wall gives a nod.
        if (next >= 0 && next === wanted && title !== said && !calm) mosaic.hit(PANEL.u0, 8.5, 0.6);
        if (next !== wanted) rattles = clock + 1.3;
        said = title;
        wanted = next;
        patience = STAY;
      },
      poke(x, y) {
        if (!lamps || calm) return;
        const [hx, hy, depth] = engine.project(head);
        if (depth > 0 && Math.abs(x - hx) < 0.05 && Math.abs(y - hy + 0.03) < 0.08) {
          greets = clock + 2.8;
          return;
        }
        // Where the ray through this point of the picture meets the wall.
        const near = unproject(engine.inverse, x, y, -1),
          far = unproject(engine.inverse, x, y, 0.9),
          t = (home[2] - near[2]) / (far[2] - near[2]),
          u = home[0] - near[0] - (far[0] - near[0]) * t,
          v = near[1] + (far[1] - near[1]) * t - home[1];
        if (t < 0 || !(within(SLAB, u, v) || crown(u, v))) return;
        mosaic.hit(u, v);
        spot = at(u, v, 0.5);
        startled = clock + 2.6;
      },
    },
  };
}
