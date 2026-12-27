import { beside, softness } from "../alpine";
import { Birds } from "../birds";
import { Cubic } from "../cubic";
import { belly, heaps } from "../cumulus";
import { Walker } from "../gait";
import { F } from "../glsl";
import { spare, type Job } from "../idle";
import { abs, add, clamp, damp, hypot, max, min, mix, mix3, PI, polar, sign, sin, smooth, type V3 } from "../math";
import { Meadow, type Pile } from "../meadow";
import { DECK, WALK } from "../places";
import { mixView, type Anchor, type Knot } from "../rail";
import { forward, heading, path, right, turnTo } from "../rig";
import { isTall, LEAVES, lens, look, type Kit, type Now, type Scene } from "../scene";
import { Waters } from "../waters";

/** Metres from the pass. On the climb, every step brings him closer to zero. */
const START = 74,
  SPEAKER = 63,
  SDK = 52,
  COACH = (SPEAKER + SDK) / 2,
  SCORES = 41,
  PASS = 25,
  /** Metres along the trail as the reader passes each landmark. The level stretches are rests. */
  WAY: [at: Anchor, s: number][] = [
    [LEAVES[1], START],
    [["#career .copy", 0.5], 69],
    [["#cubic", 0.28], SPEAKER],
    [["#cubic", 0.77], SPEAKER],
    [["#coach", 0.28], COACH],
    [["#coach", 0.74], COACH],
    [["#sdk", 0.3], SDK],
    [["#sdk", 0.72], SDK],
    [["#gigachat4", 0.26], SCORES],
    [["#gigachat4", 0.78], SCORES],
    [["#contact", 0.18], PASS],
  ],
  /** Nothing grows beside the path further down than this. */
  END = -430;

/** The scores of the new model as stacks of stones, each next to the one of the old model. His height is a hundred per cent. */
const FULL = 1.76,
  PILES: Pile[] = Array.from(document.querySelectorAll<HTMLElement>("#gigachat4 [data-after]")).flatMap(({ dataset }, i) =>
    [dataset.before, dataset.after].map((score, k) => ({ s: SCORES + 0.5 - i * 0.16, q: -3.95 + i * 0.84 + k * 0.35, tall: (+score! / 100) * FULL, flag: !!k })),
  ),
  /** What the speaker stands on. */
  TABLE: Pile = { s: SPEAKER + 0.16, q: -0.6, tall: 1.12, wide: 0.24 };
/** Views that do not move with him: metres along the path and to its right, height over it, then turn and pitch in degrees. */
type Post = { s: number; q: number; up: number; turn: number; pitch: number; fov: number; shift: [number, number] };
type Stop = "scores" | "sdk" | "speaker";
const LOOKS: Record<Stop, Record<"wide" | "tall", Post>> = {
  scores: {
    wide: { s: SCORES - 10.8, q: -1.9, up: 1.45, turn: -1, pitch: -4, fov: 36, shift: [0.37, -0.02] },
    tall: { s: SCORES - 12.4, q: -1.9, up: 1.7, turn: 0, pitch: -5, fov: 44, shift: [-0.03, 0.4] },
  },
  // Between the speaker and the stacks we meet him coming up out of the valley.
  sdk: {
    wide: { s: SDK - 5, q: -1, up: 1.48, turn: 6, pitch: -12, fov: 38, shift: [0.32, 0] },
    tall: { s: SDK - 4.6, q: -0.7, up: 1.5, turn: 4, pitch: -7, fov: 50, shift: [0, 0.42] },
  },
  speaker: {
    wide: { s: SPEAKER - 2.92, q: -0.8, up: 1.42, turn: 1, pitch: -7, fov: 34, shift: [0.1, 0] },
    tall: { s: SPEAKER - 3.4, q: -0.8, up: 1.42, turn: 8.5, pitch: -5, fov: 42, shift: [0, 0.5] },
  },
};

/** Under the clouds, in the morning. He walks on by himself towards the place the reader has reached. */
export function valley({ engine }: Kit): Scene {
  const { land } = engine,
    track = path(WALK),
    ground = (x: number, z: number) => land.height(x, z),
    walker = new Walker(track, ground, softness),
    meadow = new Meadow(engine.gl, land, [...PILES, TABLE]),
    cubic = new Cubic(engine.cast),
    birds = new Birds(engine.gl, [-116, 149, -300]),
    waters = new Waters(engine.gl, land),
    // A second bank, beyond the high pass, is seen over his shoulder on the climb.
    cumulus = engine.clouds.bank(heaps().flatMap((p) => [p, { ...p, at: [p.at[0], p.at[1], -375 - p.at[2]] as V3, flip: !p.flip }])),
    curtain = engine.clouds.bank(belly()),
    wind: V3 = [2.2, 0.3, 2.4];
  walker.onStep = (x, _, z, yaw) => meadow.print(x, z, yaw);
  // The meadow grows in the time it takes the visitor to reach the slope.
  spare(
    (function* (): Job {
      while (!meadow.tend(5)) yield;
    })(),
  );
  let here = false,
    /** The visitor asked for less motion: he does not answer to clicks. */
    calm = false,
    /** Seconds the reader has been here. */
    stay = 0,
    /** Where the camera takes him to be: it follows without copying every step. */
    seen = START,
    /** The lens has gone on without him. How firmly it holds on to him, and how firmly it is about to. */
    loose = false,
    grip = 1,
    pull = 1,
    /** Seconds since he was greeted, or -1. */
    hail = -1,
    wave = 0,
    shade = 0,
    twist = 0,
    gaze: V3 = [0, 0, 0],
    /** Seconds the speaker still has to say something. */
    asked = 0,
    /** Share of the width the words of the milestones take. */
    room = 0.4,
    target = START,
    /** On phones the pictures rise and give way to the words when the latter reach mid-screen. */
    captions: { in: Anchor; top: Anchor; end: Anchor; out: Anchor; lift: number }[] = [],
    reading = 0;

  const goal = ({ through, still }: Now) => {
    let s = WAY[0][1];
    // In a world at rest he is always at one of his places, never on the way to it.
    for (let i = 1; i < WAY.length; i++) s += (WAY[i][1] - WAY[i - 1][1]) * (still ? +(through(WAY[i - 1][0], WAY[i][0]) > 0.5) : through(WAY[i - 1][0], WAY[i][0]));
    return s;
  };
  /** A place beside the path. */
  const off = (s: number, q: number): [number, number] => {
    const p = track(s),
      r = right(p.yaw);
    return [p.x + r[0] * q, p.z + r[2] * q];
  };
  const post = (at: Stop, ratio: number) => {
    const { s, q, up, turn, pitch, fov, shift } = LOOKS[at][isTall(ratio) ? "tall" : "wide"],
      // Where the words take more of the width, the picture moves over. The row of stacks is too wide for that: there the lens steps back.
      words = isTall(ratio) ? 0 : clamp(1.2 * (room - 0.42), 0, 0.13),
      [aside, back] = at === "scores" ? [0.3, 28] : [1, 0],
      [x, z] = off(s - back * words, q),
      eye: V3 = [x, ground(x, z) + up, z];
    return { eye, at: add(eye, polar((-track(s).yaw * 180) / PI + turn, pitch), 50), fov: lens(fov, ratio), shift: [shift[0] + aside * words, shift[1]] as [number, number] };
  };
  /** A moving boom, starting behind his shoulder and swinging round the mountainside to face him. */
  function shoulder(s: number, sweep: number, tall: boolean) {
    const { x, z, yaw } = track(s),
      d = tall ? 5.4 : 4.9,
      azimuth = -yaw * 180 / PI + mix(188, 12, sweep),
      away = polar(azimuth, 0),
      X = x - d * away[0], Z = z - d * away[2],
      height = max(ground(X, Z) + 0.95, ground(x, z) + 1.38 + 2.35 * sin(PI * sweep)),
      eye: V3 = [X, height, Z];
    return look(eye, [x, ground(x, z) + 0.93, z], 110);
  }

  /** What he looks at and does with his free hand. Returns the direction he should stand in, if any. */
  function live({ dt, time, still, view: { eye } }: Now): number | null {
    const at = walker.at,
      ahead = (d: number, side: number, up: number) => add(add(add(at, forward(walker.heading), d), right(walker.heading), side), [0, up, 0]),
      caller = heading(eye[0] - at[0], eye[2] - at[2]);
    let look = ahead(9, 0.6 + 1.6 * sin(time * 0.43), 0.1),
      visor = 0,
      greets = 0,
      turn: number | null = null;
    if (hail >= 0) {
      // Somebody called: he stops, turns half round, looks into the lens and waves.
      hail += dt;
      turn = caller - (sign(turnTo(track(walker.s).yaw, caller)) || 1);
      look = eye;
      if (!walker.standing || abs(turnTo(walker.heading, turn)) > 0.45) hail = min(hail, 0.9);
      greets = hail > 0.55 && hail < 3.3 ? 1 : 0;
      if (hail > 4) hail = -1;
    } else if (abs(target - SCORES) < 0.5 && abs(walker.s - SCORES) < 0.45) {
      // He goes over the stacks from left to right, tall as he is himself, and glances at the reader in between.
      const t = still ? 5 : (walker.rest * 0.28) % 5,
        { s, q, tall } = PILES[min(3, Math.floor(t)) * 2 + 1] ?? TABLE,
        [x, z] = off(s, q);
      look = t < 4 ? [x, ground(x, z) + tall * 0.8, z] : eye;
      turn = track(walker.s).yaw + PI - 0.87;
    } else if (abs(target - SPEAKER) < 0.5 && abs(walker.s - SPEAKER) < 0.45) {
      // He listens to it, and nods.
      look = add(cubic.at, [0, still ? 0 : 0.12 * smooth(0.6, 1, sin(time * 1.3)) * sin(time * 5), 0]);
      turn = heading(cubic.at[0] - at[0], cubic.at[2] - at[2]);
    } else if (!still && walker.standing && walker.rest > 1.4) {
      // At rest he takes in the valley with a hand over his eyes, follows the birds, looks for the next step.
      const t = (walker.rest - 1.4) % 15;
      look = t < 9 ? ahead(18, mix(-8, 8, smooth(3, 8.4, t)), 5.5) : t < 12.5 ? birds.at : ahead(4, 1.6, 0.25);
      visor = t > 2.2 && t < 8.6 ? 1 : 0;
    }
    // In a world at rest he has always looked there.
    gaze = still ? look : mix3(gaze, look, 1 - Math.exp(-dt * 6));
    wave = damp(wave, greets, 6.5, dt);
    shade = damp(shade, greets ? 0 : visor, 4.5, dt);
    twist = damp(twist, hail >= 0 ? clamp(turnTo(walker.heading, caller), -0.4, 0.4) : 0, 4, dt);
    return turn;
  }

  /** Whether anything of him, or of the shadow he throws, would be in the picture if he stood at this point. */
  function shows([x, y, z]: V3) {
    if (engine.whiteout > 0.96) return false;
    const [a, b, c] = engine.frame.subarray(F.sun);
    for (let up = 0; up < 2.3; up += 0.37)
      for (const side of [-0.45, 0.45])
        for (const t of [0, up / b]) {
          const [u, v, far] = engine.project([x + side - a * t, y + up - b * t, z - c * t]);
          if (far > 0 && abs(u) < 1.04 && abs(v) < 1.04) return true;
        }
    return false;
  }
  /** Brings him closer to his place while nobody is looking: to the nearest point where he cannot be seen either. */
  function hurry(goal: number) {
    if (shows(walker.at)) return;
    const side = sign(walker.s - goal);
    for (let d = 2.4; d < abs(walker.s - goal) - 1; d += 0.5) {
      const s = goal + d * side, { x, z } = track(s);
      if (!shows([x, ground(x, z), z])) return walker.place(s, -1);
    }
  }

  return {
    from: [".play", 0.6],
    to: ["#contact", 0.28],
    knots(ratio) {
      room = document.querySelector(".mark")!.getBoundingClientRect().right / innerWidth;
      // Measure real lines, since a heading can be anywhere from one to four lines on a small screen.
      if (isTall(ratio)) {
        const height = engine.canvas.clientHeight || innerHeight;
        captions = ["#career .copy", "#cubic", "#coach", "#sdk", "#gigachat4"].map((id, i) => {
          const el = document.querySelector(id)!,
            box = el.getBoundingClientRect(),
            top = el.firstElementChild!.getBoundingClientRect().top,
            bottom = el.lastElementChild!.getBoundingClientRect().bottom,
            at = (point: number, down: number): Anchor => [id, (point - box.top + (0.5 - down) * height) / box.height];
          return { in: at(top, 0.57), top: at(top, 0.06), end: at(bottom, 0.16), out: at(bottom, -0.09), lift: [0.11, 0.36, 0.28, 0.28, 0.4][i] };
        });
      }
      const tall = isTall(ratio),
        fov = lens(tall ? 50 : 38, ratio),
        shift: [number, number] = tall ? [0, 0.42] : [0.4 + clamp(room - 0.4, 0, 0.14), 0],
        far: V3 = tall ? [-128, 121, -262] : [-120, 118, -280],
        close = (at: Anchor, s: number, mood: number, veil: number): Knot => ({
          at, ...shoulder(s, 1, tall), fov, shift, mood, veil, rest: true,
        });
      return [
        // Leave the salt below, bank over the foothills and pick up the trail from behind.
        { at: ["#edge", 0], eye: [-108, 129, -322], yaw: 12, pitch: -12, fov: lens(44, ratio), mood: 1.6, veil: 0.06 },
        { at: ["#edge", 0.29], ...look([-150, 137, -285], [-102, 110, -317]), fov: lens(51, ratio), roll: 5, mood: 1.35 },
        { at: ["#edge", 0.59], ...look([-158, 135, -269], [-140, 124, -242]), fov: lens(48, ratio), mood: 1.2, veil: 0.13 },
        { at: ["#edge", 0.84], ...shoulder(72, 0, tall), fov, shift, mood: 1.15, veil: 0.3 },
        { at: ["#career .copy", 0.4], ...shoulder(69, 0, tall), fov, shift, mood: 1.12, veil: 0.34, rest: true },
        close(["#cubic", 0.5], SPEAKER, 1.1, 0.06),
        close(["#coach", 0.5], COACH, 1.08, 0.1),
        close(["#sdk", 0.5], SDK, 1.05, 0.14),
        close(["#gigachat4", 0.5], SCORES, 1.02, 0.12),
        // The last pull back lifts us above the snow line and into the belly of the cloud.
        { at: ["#contact", 0.01], ...look([-158, 134, -203], [-152, 130, -224]), fov, shift, mood: 1, veil: 0.18 },
        { at: ["#contact", 0.12], ...look([-161, 139, -195], far), fov: lens(46, ratio), mood: 1 },
        { at: ["#contact", 0.18], ...look([-169, DECK - 5.2, -180], far), fov: lens(46, ratio), mood: 1, white: 0.32 },
        { at: ["#contact", 0.21], ...look([-168, DECK - 4.4, -178], far), fov: lens(46, ratio), mood: 1, white: 1 },
        { at: ["#contact", 0.255], ...look([-161, DECK + 2.4, -171], far), fov: lens(46, ratio), mood: 0.95, white: 1 },
      ];
    },
    enter() {
      meadow.tend(Infinity);
      // The speaker stands on its table and turns its face to where the lens will be.
      const [x, z] = off(TABLE.s, TABLE.q),
        [a, b] = off(LOOKS.speaker.wide.s, LOOKS.speaker.wide.q);
      cubic.place([x, ground(x, z) + TABLE.tall - 0.012, z], Math.atan2(a - x, b - z) + 0.3);
      cubic.show(true);
      engine.solids.push(meadow.draw, birds.draw);
      engine.blends.push(waters.draw, meadow.drawMarks);
      stay = 0;
    },
    leave() {
      here = false;
      cubic.show(false);
      engine.solids = engine.solids.filter((d) => d !== meadow.draw && d !== birds.draw);
      engine.blends = engine.blends.filter((d) => d !== waters.draw && d !== meadow.drawMarks);
      engine.banks = engine.banks.filter((b) => b.bank !== cumulus && b.bank !== curtain);
      engine.overcast = 0;
      land.detail = 1;
      hail = -1;
    },
    camera(now) {
      if (!now.through(...LEAVES)) return now.view;
      const { view, through, time, dt, ratio, pointer, still } = now,
        tall = isTall(ratio),
        s = target = goal(now);
      if (!here || (still && abs(walker.s - s) > 0.5)) {
        // Arriving from another part of the page we catch the last steps of the climb.
        walker.place(still ? s : s + 1.35, -1);
        for (let i = 0; still && i < 60; i++) walker.stance(1 / 30, time);
        meadow.forget();
        gaze = [-160, 138, -180];
        seen = walker.along;
        loose = false;
        grip = pull = 1;
        here = true;
      }
      // A visitor can overtake him. Let go gently and pick up his pace when he catches up.
      const late = abs(s - walker.along);
      if (late > 6) loose = true;
      else if (late < 2.5) loose = false;
      pull = damp(pull, loose ? 0 : 1, 4, dt);
      grip = damp(grip, pull, 4, dt);
      seen = damp(seen, walker.along, 3, dt);
      const near = smooth(0, 1, through(["#edge", 0.58], ["#edge", 0.84])),
        sweep = smooth(0, 1, through(["#career .copy", 0.6], ["#cubic", 0.21])),
        k = shoulder(mix(s, seen, grip), sweep, tall),
        eye = add(add(k.eye, right((-k.yaw * PI) / 180), pointer[0] * 0.22), [0, pointer[1] * 0.1, 0]),
        follow = mixView(view, { ...view, eye, at: add(eye, polar(k.yaw, k.pitch), 50) }, near),
        // At each landmark the camera settles independently so we can inspect it while he approaches.
        first = smooth(0, 1, through(["#cubic", 0.05], ["#cubic", 0.29])),
        // The Coach is halfway to the SDK. Pause the lens there for as long as he rests.
        approach = smooth(0, 1, through(["#cubic", 0.8], ["#coach", 0.27])),
        depart = smooth(0, 1, through(["#coach", 0.78], ["#sdk", 0.27])),
        second = (approach + depart) / 2,
        third = smooth(0, 1, through(["#sdk", 0.78], ["#gigachat4", 0.24])),
        free = smooth(0, 1, through(["#gigachat4", 0.8], ["#contact", 0.06])),
        held = (at: Stop) => ({ ...view, ...post(at, ratio) }),
        shot = mixView(mixView(mixView(mixView(follow, held("speaker"), first), held("sdk"), second), held("scores"), third), view, free);
      const rise = 0.375 * (sin(PI * approach) + sin(PI * depart)) + 0.75 * sin(PI * third);
      shot.eye = add(shot.eye, [0, rise, 0]);
      shot.at = add(shot.at, [0, rise, 0]);
      // The path dips below the line between these two viewpoints.
      // Leave room below his boots for the caption on a phone.
      const atCoach = approach - depart;
      if (shot.shift) shot.shift[1] += (tall ? 0.29 : 0.24) * atCoach;
      if (tall) shot.fov += 11 * atCoach;
      // On a phone each object climbs with its caption, keeping the face and the flags in clear sky.
      if (tall && shot.shift) {
        reading = 0;
        for (const caption of captions) {
          const rise = through(caption.in, caption.top),
            hold = 1 - smooth(0, 1, through(caption.end, caption.out));
          reading = max(reading, smooth(0, 0.86, rise) * hold);
          shot.shift[1] += caption.lift * smooth(0, 0.64, rise) * hold;
        }
      }
      if (!still && late > 3.5 && (near * grip < 0.1 || first > 0.95)) {
        engine.aim(shot);
        hurry(s);
      }
      return shot;
    },
    update(now) {
      const { dt, time, ratio, robot, view, through, still, sound } = now;
      engine.banks = engine.banks.filter((b) => b.bank !== cumulus && b.bank !== curtain);
      engine.banks.push({ bank: cumulus, opacity: 1, offset: [240 * sin(time * 0.004), 0, 0] });
      // The path stays until the lens has passed its end, long after he is out of the picture.
      meadow.shown = birds.shown = view.eye[2] > END;
      // Much is going on up close, so the ground may be a little coarser.
      land.detail = meadow.shown ? 0.86 : 1;
      birds.fly(time);
      cubic.update(time, dt, still);
      // On a phone the words run over the picture: the lower part of it steps back while one reads.
      if (isTall(ratio) && through(...LEAVES)) {
        engine.veil[0] = mix(engine.veil[0], 0.58, reading);
        engine.veil[1] = mix(0.62, 1.57, reading * reading);
      }
      // It answers with a phrase of glass bells.
      if (asked > 0 && (asked -= dt) % 0.32 < dt) sound?.chime(3 + Math.floor(Math.random() * 14), engine.project(cubic.at)[0]);
      // Everything beside the path from a little behind the lens to well ahead of it.
      const lens = beside(view.eye[0], view.eye[2])[1],
        from = lens - mix(50, 6, smooth(-0.9, 0.2, (view.eye[2] - view.at[2]) / 50));
      meadow.view = [from, from + 60];
      meadow.thick = engine.quality;

      // Clouds take minutes to cross the sky, their shadows slide over the slopes. He is met in full sun.
      calm = still;
      stay = still ? 0 : stay + dt;
      const far = 1 - through([".play", 0.82], ["#edge", 0.1]);
      engine.overcast = 0.56 * smooth(3, 16, stay) * (1 - far);
      waters.fade = 1 - far;
      // Billows hide how flat the underside of the fog is, and thin out above him when the lens has left it.
      const over = smooth(0, 1, through(["#contact", 0.03], ["#contact", 0.19]));
      if (over > 0) engine.banks.push({ bank: curtain, opacity: over });

      if (!through(...LEAVES)) return void meadow.walker.fill(0);
      // Skimming a chapter speeds up the climb too. Advance the gait in small steps so each boot
      // still plants on the slope, even in the film where this stretch takes only a few seconds.
      const turn = live(now),
        destination = hail < 0 ? target : walker.s,
        distance = abs(target - walker.along),
        travel = dt * (still || hail >= 0 ? 1 : 1 + min(now.flight === undefined ? 3.5 : 7, max(0, distance - 0.7) * 1.15)),
        steps = max(1, Math.ceil(travel * 24)),
        h = travel / steps;
      for (let i = 1; i < steps; i++) {
        walker.step(h, destination, turn);
        walker.stance(h, time);
      }
      walker.step(h, destination, turn);
      const pose = walker.stance(h, time);
      pose.look = gaze;
      pose.wave = wave;
      pose.shade = shade;
      pose.twist = twist;
      if (wave > 0.4) pose.blink = 0.45;
      robot.solve(pose, wind, time, dt);
      // Without time every joint goes straight to where it is wanted.
      if (still) robot.solve(pose, wind, time, 0);
      meadow.walker.set([...walker.at, 1]);
    },
    api: {
      poke(x, y) {
        if (!here || calm) return;
        const k = engine.width / engine.height,
          [cx, cy, cw] = engine.project(cubic.at);
        if (cw > 0 && cw < 12 && hypot((cx - x) * k, cy - y) < max(0.1, 0.5 / cw)) {
          cubic.talk();
          asked = 2.6;
          return;
        }
        if (hail >= 0) return;
        const
          [ax, ay, w] = engine.project(add(walker.at, [0, 0.1, 0])),
          [bx, by] = engine.project(add(walker.at, [0, 1.75, 0])),
          [dx, dy] = [(bx - ax) * k, by - ay],
          t = clamp(((x - ax) * k * dx + (y - ay) * dy) / max(1e-6, dx * dx + dy * dy));
        // A click near the line from his boots to his head.
        if (w > 0 && hypot((x - ax) * k - dx * t, y - ay - dy * t) < max(0.09, dy * 0.22)) hail = 0;
      },
    },
  };
}
