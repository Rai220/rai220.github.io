import { beside, softness } from "../alpine";
import { Birds } from "../birds";
import { Cubic } from "../cubic";
import { belly, heaps } from "../cumulus";
import { Walker } from "../gait";
import { F } from "../glsl";
import { spare, type Job } from "../idle";
import { abs, add, clamp, damp, hypot, max, min, mix, mix3, PI, polar, sign, sin, smooth, type V3 } from "../math";
import { Meadow, type Pile } from "../meadow";
import { DECK, FLAT, WALK } from "../places";
import { mixView, type Anchor, type Knot } from "../rail";
import { forward, heading, path, right, turnTo } from "../rig";
import { isTall, LEAVES, lens, look, type Kit, type Now, type Scene } from "../scene";
import { Waters } from "../waters";

/** Metres along the footpath: where he is met, where he stops at the stacks of stones, and where he listens to the speaker. */
const START = 15,
  SCORES = 41,
  SPEAKER = 63,
  /** Seconds he stays with a milestone. Then he goes ahead to the next, so that he is there before the reader. */
  PATIENCE = 11,
  /** His way through the page. Between two places he walks as fast as the reader scrolls, or as fast as he can. */
  WAY: [at: Anchor, s: number][] = [
    [[".hero", 1.25], START],
    [["#about .copy", 0.5], 27],
    [["#gigachat4", 0.3], SCORES],
    [["#gigachat4", 0.8], SCORES],
    [["#sdk", 0.5], 52],
    [["#cubic", 0.3], SPEAKER],
    [["#edge", 0.6], SPEAKER],
    [["#edge", 0.9], SPEAKER + 3],
  ],
  /** So many metres he may fall behind the reader before the lens goes on without him. */
  LEASH = 20,
  /** Nothing grows beside the path further down than this. */
  END = -430;
/** The lens behind his shoulder: metres back, to the left and up, then its direction against the path in degrees. */
type Place = [back: number, left: number, up: number, turn: number, pitch: number];
const WIDE: Place = [4.9, 1, 1.35, 5.5, -7],
  TALL: Place = [5.4, 0.6, 1.5, 4, -7];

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
  // The stacks are behind the lens by now, he comes past it.
  sdk: {
    wide: { s: 48, q: -1, up: 1.4, turn: 5.5, pitch: -7, fov: 38, shift: [0.32, 0] },
    tall: { s: 47.4, q: -0.7, up: 1.5, turn: 4, pitch: -7, fov: 50, shift: [0, 0.42] },
  },
  speaker: {
    wide: { s: SPEAKER - 2.75, q: -0.8, up: 1.42, turn: 1, pitch: -3, fov: 34, shift: [0.1, 0] },
    tall: { s: SPEAKER - 3.1, q: -0.8, up: 1.42, turn: 8, pitch: -3, fov: 42, shift: [0, 0.5] },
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
    cumulus = engine.clouds.bank(heaps()),
    curtain = engine.clouds.bank(belly()),
    wind: V3 = [2.2, 0.3, 2.4];
  walker.onStep = (x, _, z, yaw) => meadow.print(x, z, yaw);
  // The meadow is planted bit by bit while the visitor still looks at the summit.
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
    /** The next milestone, when he has set out for it before the reader. */
    ahead = 0,
    stays = 0;

  const goal = ({ through, still }: Now) => {
    let s = WAY[0][1];
    if (ahead) return ahead;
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
  const behind = (s: number, [back, left, up, turn, pitch]: Place) => {
    const p = track(s),
      f = forward(p.yaw),
      r = right(p.yaw),
      x = p.x - f[0] * back - r[0] * left,
      z = p.z - f[2] * back - r[2] * left;
    return { eye: [x, ground(x, z) + up, z] as V3, yaw: (-p.yaw * 180) / PI + turn, pitch };
  };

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
    } else if (walker.standing && abs(walker.s - SCORES) < 1) {
      // He goes over the stacks from left to right, tall as he is himself, and glances at the reader in between.
      const t = still ? 5 : (walker.rest * 0.28) % 5,
        { s, q, tall } = PILES[min(3, Math.floor(t)) * 2 + 1] ?? TABLE,
        [x, z] = off(s, q);
      look = t < 4 ? [x, ground(x, z) + tall * 0.8, z] : eye;
      turn = track(walker.s).yaw + 0.75;
    } else if (walker.standing && abs(walker.s - SPEAKER) < 1) {
      // He listens to it, and nods.
      look = add(cubic.at, [0, still ? 0 : 0.12 * smooth(0.6, 1, sin(time * 1.3)) * sin(time * 5), 0]);
      turn = heading(cubic.at[0] - at[0], cubic.at[2] - at[2]);
    } else if (!still && walker.standing && walker.rest > 1.4) {
      // At rest he takes in the valley with a hand over his eyes, follows the birds, looks for the next step.
      const t = (walker.rest - 1.4) % 15;
      look = t < 9 ? [mix(-190, 210, smooth(3, 8.4, t)), 60, -720] : t < 12.5 ? birds.at : ahead(4, 1.6, -0.4);
      visor = t > 2.2 && t < 8.6 ? 1 : 0;
    }
    // In a world at rest he has always looked there.
    gaze = still ? look : mix3(gaze, look, 1 - Math.exp(-dt * 6));
    wave = damp(wave, greets, 6.5, dt);
    shade = damp(shade, greets ? 0 : visor, 4.5, dt);
    twist = damp(twist, hail >= 0 ? clamp(turnTo(walker.heading, caller), -0.4, 0.4) : 0, 4, dt);
    return turn;
  }

  /** From here on he stands on the salt. */
  const gone = ({ through }: Now) => through(...LEAVES) > 0;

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
    for (let s = goal - 3; s > 0 && abs(goal - walker.s) > goal - s + 1; s -= 0.5) {
      const { x, z } = track(s);
      if (!shows([x, ground(x, z), z])) return walker.place(s);
    }
  }

  return {
    from: [".hero", 1.2],
    // He leaves earlier, but the clouds he walked under stay until the lens looks down on the salt.
    to: [".play", 0.2],
    knots(ratio) {
      room = document.querySelector(".mark")!.getBoundingClientRect().right / innerWidth;
      const tall = isTall(ratio),
        at = (t: number, place: Place) => behind(mix(START, SPEAKER + 3, t), place),
        far: V3 = tall ? [-128, 121, -262] : [-120, 118, -280],
        fov = lens(tall ? 50 : 38, ratio),
        // Sinking out of the cloud: the ground clears first, the sky last.
        reveal: Knot[] = [
          { at: [".hero", 1.31], ...look([-161, DECK + 2.4, -171], far), fov: lens(46, ratio), mood: 0.95, white: 1 },
          { at: [".hero", 1.43], ...look([-168, DECK - 4.4, -178], far), fov: lens(46, ratio), mood: 1, white: 1 },
          { at: [".hero", 1.6], ...look([-169, DECK - 5.2, -180], tall ? [-123, 121, -262] : [-119, 118, -280]), fov: lens(46, ratio), mood: 1 },
        ],
        // Up over his head, then out over the edge towards the salt.
        leave: Knot[] = [
          { at: ["#edge", 0.87], ...at(1, [3.4, 0.8, 4.8, 3, -13]), fov: lens(42, ratio), shift: tall ? [0, -0.1] : [0.12, 0], mood: 1.3 },
          { at: ["#edge", 1], eye: [-108, 129, -322], yaw: 12, pitch: -12, fov: lens(44, ratio), mood: 1.6, veil: 0.06 },
        ];
      if (tall)
        // Words start below him and pass him on their way up, so he sinks in the frame meanwhile.
        return [
          ...reveal,
          { at: ["#about .copy", -0.2], ...behind(22, [5.8, 0.7, 1.8, 4, -8]), fov, shift: [0, 0.36], mood: 1, veil: 0.05 },
          { at: ["#about .copy", 0.4], ...behind(27, TALL), fov, shift: [0, 0.42], mood: 1, veil: 0.26, rest: true },
          { at: ["#gigachat4", 0.5], ...behind(SCORES, TALL), fov, shift: [0, 0.3], mood: 1.02, veil: 0.32 },
          { at: ["#sdk", 0.5], ...behind(52, TALL), fov, shift: [0, 0.4], mood: 1.05, veil: 0.36, rest: true },
          { at: ["#cubic", 0.6], ...behind(SPEAKER, TALL), fov, shift: [0, 0.3], mood: 1.1, veil: 0.24 },
          ...leave,
        ];
      // The words end about here; in small windows they need more of the width, so he moves over.
      const words = document.querySelector("#about .copy")!.getBoundingClientRect().right / innerWidth,
        shift: [number, number] = [0.3 + clamp(2 * words - 1.3, 0, 0.32), 0];
      return [
        ...reveal,
        { at: ["#about .copy", 0.5], ...behind(27, WIDE), fov, shift, mood: 1, rest: true },
        { at: ["#gigachat4", 0.5], ...behind(SCORES, WIDE), fov, shift, mood: 1.02, veil: 0.12 },
        { at: ["#sdk", 0.5], ...behind(52, WIDE), fov, shift, mood: 1.05, rest: true },
        { at: ["#cubic", 0.6], ...behind(SPEAKER, WIDE), fov, shift, mood: 1.1, veil: 0.06 },
        ...leave,
      ];
    },
    enter() {
      meadow.tend(Infinity);
      // The speaker stands on its table and turns its face to where the lens will be.
      const [x, z] = off(TABLE.s, TABLE.q),
        [a, b] = off(SPEAKER - 2.75, -0.8);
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
      if (gone(now)) return now.view;
      const { view, through, time, dt, ratio, pointer, still } = now,
        at = (a: Anchor, b: Anchor) => through(a, b) > 0 && through(a, b) < 1,
        next = still ? 0 : at(["#gigachat4", 0.32], ["#gigachat4", 0.8]) ? 52 : at(["#sdk", 0.35], ["#sdk", 0.8]) ? SPEAKER : 0;
      // The clock starts when he has got here, not when the reader has.
      stays = !next ? 0 : stays > PATIENCE || (walker.standing && next - walker.s > 8) ? stays + dt : stays;
      ahead = stays > PATIENCE ? next : 0;
      const s = goal(now);
      // Without motion he does not walk from one place to the next either: he is there.
      if (!here || (still && abs(walker.s - s) > 0.5)) {
        // The reader comes from elsewhere in the page: he has only a few steps left to go.
        walker.place(still ? s : max(2, s - 3));
        // One picture may be all there is, so he has to have settled on his feet before it.
        for (let i = 0; still && i < 60; i++) walker.stance(1 / 30, time);
        meadow.forget();
        gaze = [FLAT[0], 60, FLAT[2]];
        seen = walker.along;
        loose = false;
        grip = pull = 1;
        here = true;
      }
      // Whoever reads faster than he walks leaves him behind. The lens passes him, and once the reader
      // stops he comes along from behind it, walks into the picture and is taken hold of again.
      const late = s - walker.along;
      if (late > (through(["#edge", 0.8], ["#edge", 0.81]) ? 3 : LEASH) || late < -5) loose = true;
      else if (abs(late) < 2.5) loose = false;
      pull = damp(pull, loose ? 0 : 1, 4, dt);
      grip = damp(grip, pull, 4, dt);
      seen = damp(seen, walker.along, 3, dt);
      // The rail only knows the page; near him the lens goes by where he really is.
      const near = smooth(0, 1, through([".hero", 1.6], ["#about .copy", -0.2])) * (1 - smooth(0, 1, through(["#edge", 0.76], ["#edge", 0.88]))),
        k = behind(mix(s, seen, grip), isTall(ratio) ? TALL : WIDE),
        // A small step aside with the pointer shows how far away the valley is.
        eye = add(add(k.eye, right((-k.yaw * PI) / 180), pointer[0] * 0.22), [0, pointer[1] * 0.1, 0]),
        follow = mixView(view, { ...view, eye, at: add(eye, polar(k.yaw, k.pitch), 50) }, near),
        // At every milestone the lens stops by the wayside, and he walks into the picture.
        first = smooth(0, 1, through(["#about .copy", 0.9], ["#gigachat4", 0.26])),
        second = smooth(0, 1, through(["#gigachat4", 0.84], ["#sdk", 0.26])),
        third = smooth(0, 1, through(["#sdk", 0.8], ["#cubic", 0.26])),
        free = smooth(0, 1, through(["#edge", 0.62], ["#edge", 0.82])),
        held = (at: Stop) => ({ ...view, ...post(at, ratio) }),
        shot = mixView(mixView(mixView(mixView(follow, held("scores"), first), held("sdk"), second), held("speaker"), third), follow, free);
      // Between two milestones it rises over the stacks instead of flying through them.
      const rise = 1.2 * (sin(PI * first) + sin(PI * second)) * (1 - free);
      shot.eye = add(shot.eye, [0, rise, 0]);
      shot.at = add(shot.at, [0, rise, 0]);
      if (near * grip < 0.1 || (first > 0.95 && free < 0.05)) {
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
      if (isTall(ratio)) {
        const stops: [string, number, number, number, number][] = [
          ["#about .copy", -0.1, 0.3, 1, 1.5],
          ["#gigachat4", 0.28, 0.46, 0.94, 1.04],
          ["#sdk", 0.42, 0.6, 0.94, 1.04],
          ["#cubic", 0.42, 0.6, 0.94, 1.04],
        ];
        const reading = max(...stops.map(([id, a, b, c, d]) => smooth(0, 1, through([id, a], [id, b])) * (1 - smooth(0, 1, through([id, c], [id, d])))));
        engine.veil[0] = mix(engine.veil[0], 0.35, reading);
        engine.veil[1] = mix(0.62, 0.92, reading);
      }
      // It answers with a phrase of glass bells.
      if (asked > 0 && (asked -= dt) % 0.32 < dt) sound?.chime(3 + Math.floor(Math.random() * 14), engine.project(cubic.at)[0]);
      // Everything beside the path from a little behind the lens to well ahead of it.
      const lens = beside(view.eye[0], view.eye[2])[1],
        from = max(min(seen - 9, walker.along - 9, lens - 4), lens - 10);
      meadow.view = [from, from + 60];
      meadow.thick = engine.quality;

      // Clouds take minutes to cross the sky, their shadows slide over the slopes. He is met in full sun.
      calm = still;
      stay = still ? 0 : stay + dt;
      const far = through(["#edge", 0.98], ["#edge", 1.16]);
      engine.overcast = 0.56 * smooth(3, 16, stay) * (1 - far);
      waters.fade = 1 - far;
      // Billows hide how flat the underside of the fog is, and thin out above him when the lens has left it.
      const over = 1 - smooth(0, 1, through([".hero", 1.5], [".hero", 1.85]));
      if (over > 0) engine.banks.push({ bank: curtain, opacity: over });

      if (gone(now)) return void meadow.walker.fill(0);
      const turn = live(now);
      walker.step(dt, hail < 0 ? goal(now) : walker.s, turn);
      const pose = walker.stance(dt, time);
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
