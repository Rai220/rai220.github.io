import { brinks, Dust } from "../dust";
import type { View } from "../engine";
import { FACE, Gallery, place } from "../gallery";
import { Guide } from "../guide";
import { run, spare, type Job } from "../idle";
import { ceil, clamp, cos, damp, exp, floor, hypot, max, mix, PI, polar, random, sin, smooth, type V3 } from "../math";
import { picture } from "../picture";
import { LINE } from "../places";
import { Prints } from "../prints";
import { mixView, type Anchor, type Knot } from "../rail";
import type { Spread } from "../rags";
import { Sails } from "../sails";
import { fold, isTall, lens, look, type Kit, type Scene } from "../scene";
import { signs } from "../signs";
import { Tufts } from "../tufts";

/** The projects in the order of the page. Each of them has a work of its own in the gallery. */
const NAMES = Array.from(document.querySelectorAll("[data-work] h3"), (title) => title.textContent!),
  COUNT = NAMES.length,
  work = (i: number, f = 0.5): Anchor => [`[data-work="${i}"]`, f],
  opening = (f: number): Anchor => ["#projects > .copy", f];

/** Even speed with soft ends, so a long turn never whips round. */
function glide(t: number) {
  const a = 0.25, // share of the way spent on speeding up, and on slowing down
    b = 0.45,
    v = 1 / (1 - (a + b) / 2);
  return t < a ? (v * t * t) / (2 * a) : t < 1 - b ? v * (t - a / 2) : 1 - (v * (1 - t) ** 2) / (2 * b);
}
/** The flight from the salt flat begins and ends at these moments of the page. */
const TAKEOFF = opening(-0.96),
  LANDING = opening(0.46),
  LEAVING: [Anchor, Anchor] = [work(COUNT - 1, 0.75), ["#projects", 0.99]];

/** Small differences between the views of the works: metres to the right of the work, height of the eye. */
const ANGLES = [[-0.5, 1.3], [0.3, 1.45], [-0.7, 1.15], [0.5, 1.4], [-0.3, 1.3], [0.6, 1.2], [-0.6, 1.05]];

/** Where he stands beside a work: metres to the right of its middle. */
const STAND = 1.84;
/** Light for which the flags were cut: the sun of the golden hour. */
const EVENING = polar(176, 13);
/** Room for the whole word, in metres. */
const WIDE = { span: 81.6, cut: "wide", foot: 2.5, head: 5.7, lean: 0.35, toe: 0.1, fill: 0.78 },
  TALL = { span: 56, cut: "tall", foot: 2.45, head: 5.7, lean: 0.35, toe: 0.05, fill: 1.13 };

/** An open-air gallery at golden hour. Every project stands there as a thing, and the sun writes the title on the sand. */
export function dunes({ engine, english }: Kit): Scene {
  const { land, cast, gl } = engine,
    ground = (x: number, z: number) => land.height(x, z),
    word = english ? "PROJECTS" : "ПРОЕКТЫ",
    gallery = new Gallery(cast, NAMES, word.length),
    prints = new Prints(gl),
    guide = new Guide(prints),
    sails = new Sails(gl, word, gallery.masts, EVENING),
    dust = new Dust(gl, 90),
    tufts = new Tufts(cast, LINE[1]),
    level = new Int8Array(COUNT),
    glow = new Float32Array(COUNT);

  let shape = WIDE;
  const gap = () => shape.span / word.length,
    /** Letters stand in the middle of their share of the line, works on the borders between them: nothing hides anything. */
    letter = (n: number) => (n + 0.5) * gap() - shape.span / 2,
    /** The border of the first work. A short row of works stands in the middle of a long word. */
    first = max(0, floor((word.length + 1 - COUNT) / 2)),
    station = (i: number) => (first + i) * gap() - shape.span / 2,
    spread = (): Spread => ({ ...shape, cut: shape.cut as Spread["cut"], gap: gap(), width: gap() * shape.fill }),
    arrange = () => gallery.arrange(NAMES.map((_, i) => station(i)), Array.from(word, (_, n) => letter(n)), ground);

  /** The gallery is a long way down the page: it is put together in small bites while the reader looks around above. */
  function* assemble(): Job {
    signs(gl, NAMES);
    yield;
    arrange();
    yield;
    yield* gallery.build();
    yield;
    yield* sails.build(spread());
    yield;

    // Sand smokes off the crests behind the line and trickles over the brink in front of it.
    const every = (step: number) => Array.from({ length: floor(360 / step) }, (_, i) => LINE[0] - 180 + i * step),
      line = () => LINE[2];
    brinks(ground, line, 14, 140, every(8.5)).sort((a, b) => b.fall - a.fall).slice(0, 34)
      .forEach(({ at, way }, i) => dust.plume([at[0], at[1] - 0.5, at[2]], way, 8 + (i % 4) * 2, 2.6 + (i % 3) * 0.8, 0.5, (i * 0.377) % 1));
    yield;
    brinks(ground, line, -44, -20, every(4.6)).forEach(({ at, way }, i) => dust.run(at, way, 2.6, 4 + (i % 3) * 1.5, 0.34, (i * 0.613) % 1));
    yield;

    // Dry grass behind the stones. In front of them lies the sand the word is written on.
    const rnd = random(515),
      spots = Array.from({ length: 64 }, (): V3 => {
        const [x, z] = place((rnd() - 0.5) * 104, -1.7 - rnd() ** 2 * 13);
        return [x, ground(x, z), z];
      });
    yield* tufts.build(spots);
    // The window may have been turned in the meantime.
    yield* sails.build(spread());
  }
  const finish = spare(assemble());

  let last: View | null = null,
    here = false,
    held = 0, // pointer in the last frame
    swing = 0, // degrees the reader has pushed the sun aside
    aspect = 1.6,
    quiet = false; // the reader prefers no motion

  /** In front of a work, low and on its shaded side, so the sun draws its outline. Fractions lie between works. */
  const beside = (i: number, ratio: number): View => {
    const tall = isTall(ratio),
      [a, b] = [floor(i), ceil(i)].map((n) => ANGLES[n % ANGLES.length]),
      t = i - floor(i),
      [x, z] = place(station(i) + mix(a[0], b[0], t) * (tall ? 0.5 : 1), FACE + (tall ? 9.8 : ratio < 1.5 ? 7 : 6.2)),
      [ax, az] = place(station(i), FACE),
      y = ground(ax, az);
    return {
      eye: [x, max(ground(x, z) + 1, y + mix(a[1], b[1], t)), z],
      at: [ax, y + 1.25, az],
      fov: lens(tall ? 42 : 38, ratio),
      // Words on the left or below, he on the right.
      shift: tall ? [-0.17, 0.34] : [0.27, -0.14],
    };
  };
  /** High above the shaded brink. `turn` swings the camera around the gallery and away, up to half a circle. */
  const above = (ratio: number, turn = 0): View => {
    const tall = isTall(ratio),
      near = 1 - turn / 0.92,
      angle = -turn * PI,
      side = [-sin(angle), -cos(angle)],
      // Centred on the word, not on what throws it.
      x = LINE[0] - 2.1 * near,
      z = LINE[2] - 17 * near,
      y = ground(LINE[0], LINE[2]),
      far = (tall ? 122 : 76) - 17 * near + turn * (tall ? 150 : 120),
      aim = ((tall ? 24 : 4) - 17) * near;
    return {
      eye: [x + side[0] * far, y + (tall ? 90 : 30) + turn * (tall ? -20 : 12), z + side[1] * far],
      at: [x + side[0] * aim, y, z + side[1] * aim],
      // The word needs its width; low windows get a higher picture, to leave the words their shade.
      fov: (2 * Math.atan(tall ? 0.228 / clamp(ratio, 0.4, 0.49) : 0.746 / clamp(ratio, 1, 1.6)) * 180) / PI,
      shift: [0, near * (tall ? 1.8 - 2 * fold() : 0.05 + 0.15 * smooth(1.85, 2.15, ratio))],
    };
  };
  const turn = (flight: number) => 0.92 * (1 - glide(flight)),
    knot = (at: Anchor, v: View, more: Partial<Knot>): Knot => ({ at, ...look(v.eye, v.at, 180), fov: v.fov, shift: v.shift, mood: 3, ...more });

  /**
   * In the opening the reader holds the sun. A move of the pointer drags the light along, the word
   * falls apart into the rags it is made of, and closes again as soon as the hand is still.
   */
  const drag = (pointer: number, free: boolean, dt: number) => {
    swing = clamp((swing + (free ? (pointer - held) * 18 : 0)) * exp(-dt * 1.3), -20, 20);
    held = pointer;
    if (Math.abs(swing) < 0.02) swing = 0;
    engine.swing = swing;
  };

  return {
    from: ["#research", 0.8],
    to: ["#media", 0],
    layout(ratio) {
      shape = isTall(ratio) ? TALL : WIDE;
      if (!sails.made) return;
      arrange();
      run(sails.build(spread()));
    },
    knots(ratio) {
      const veil = isTall(ratio) ? -0.65 : -0.78;
      return [
        // Straight on after the salt flat. From there camera() leads the turn.
        ...[[0.25, 2.6], [0.5, 2.72], [0.75, 2.86]].map(([q, mood]) => knot(opening(TAKEOFF[1] + (LANDING[1] - TAKEOFF[1]) * q), { eye: [22, 95, -856], at: [22, 83, -906], fov: lens(50, ratio) }, { mood, yaw: 0 })),
        knot(LANDING, above(ratio), { rest: true }),
        knot(opening(0.64), above(ratio), { rest: true }),
        knot(work(0), beside(0, ratio), { veil }),
        knot(work(COUNT - 1), beside(COUNT - 1, ratio), { mood: 3.12, veil }),
      ];
    },
    enter() {
      // Whoever jumps here ahead of the idle moments gets the rest at once.
      finish();
      here = sails.live = dust.live = true;
      last = null;
      engine.solids.push(sails.draw);
      engine.blends.push(prints.draw, sails.drawShadow, dust.draw);
    },
    leave() {
      here = false;
      gallery.hide();
      guide.dismiss();
      engine.swing = swing = 0;
      tufts.sway(0, false);
      sails.live = dust.live = false;
      sails.hoist.fill(0);
      engine.calm = 0;
      engine.solids = engine.solids.filter((d) => d !== sails.draw);
      engine.blends = engine.blends.filter((d) => d !== prints.draw && d !== sails.drawShadow && d !== dust.draw);
    },
    ready: () => sails.ready() && dust.ready(),
    camera({ through, view, ratio }) {
      // From the salt flat: a wide turn around the gallery, which stays in view all the time.
      const flight = through(TAKEOFF, LANDING);
      if (flight <= 0) return view;
      if (flight < 1) return mixView(view, above(ratio, turn(flight)), smooth(0, 0.25, flight));
      const down = smooth(0, 1, through(opening(0.64), work(0, 0.42))),
        away = smooth(0, 1, through(...LEAVING));
      let i = 0;
      for (let k = 0; k < COUNT - 1; k++) i += smooth(0.15, 0.85, through(work(k), work(k + 1)));
      return mixView(mixView(above(ratio), beside(i, ratio), down), view, away);
    },
    update({ time, dt, through, view, ratio, robot, still, pointer, sound }) {
      const down = through(opening(0.64), work(0, 0.42)),
        flight = through(TAKEOFF, LANDING),
        away = through(...LEAVING),
        tall = isTall(ratio),
        sees = picture(view, ratio),
        moved = last ? hypot(last.eye[0] - view.eye[0], last.eye[2] - view.eye[2]) : 99;
      last = view;
      aspect = ratio;
      quiet = still;
      let near = 0,
        at = 0; // where the reader stands, in works
      for (let k = 1; k < COUNT; k++) {
        const t = through(work(k - 1), work(k));
        if (t > 0.5) near = k;
        at += smooth(0.15, 0.85, t);
      }

      gallery.move(time, dt);
      for (let i = 0; i < COUNT; i++) {
        const [x, y, z] = gallery.middle(i),
          far = hypot(x - view.eye[0], y - view.eye[1], z - view.eye[2]);
        // Out of the picture nothing is drawn, except a shadow that still reaches into it.
        level[i] = sees([x, y, z], 2.2) ? (far < 24 ? 2 : 1) : sees([x, y - 1, z - 6], 6) ? 0 : -1;
        glow[i] = max(0, glow[i] - dt * 0.35);
        // Chimes hang in the rigging next to every work and speak when the wind picks up.
        if (sound && far < 26 && Math.random() < dt * 0.22) sound.chimes(i, 1 / (1 + (far / 11) ** 3), engine.project([x, y + 2, z])[0]);
      }
      gallery.show(level, glow);

      // The masts take up their flags one after another as we arrive, and the word appears letter by letter. While the
      // reader walks along the works, the flags behind him are gathered in, where the words are, and those ahead of
      // him by half, so the work has the sky to itself.
      const close = smooth(0.25, 0.8, down) * (1 - smooth(0.2, 0.6, away));
      for (let n = 0; n < word.length; n++) {
        const up = smooth(0.5 + n * 0.035, 0.68 + n * 0.035, flight),
          behind = tall ? 0 : 0.42 + 0.58 * smooth(0.35, 0.85, first + at - n),
          want = 0.05 + 0.95 * up * (1 - close * behind);
        sails.hoist[n] = still ? want : damp(sails.hoist[n], want, 3.4, dt);
      }
      engine.calm = tall ? 0.88 * down * (1 - away) : 0;

      // He is there as long as anybody could make him out: a few pixels tall when the lens is still over the salt.
      if (flight > 0 && away < 0.86) {
        // After a jump through the page he is found at his place.
        if (moved > 6) guide.dismiss();
        guide.update(robot, {
          along: station(near) + STAND, work: gallery.middle(near), from: station(near) + (down > 0.3 || still ? STAND : -15),
          still, ground,
        }, view, ratio, time, dt);
      } else guide.dismiss();
      dust.begin();
      for (const [x, z, born] of guide.steps) {
        const age = (time - born) / 1.6;
        if (age < 0 || age > 1) continue;
        const y = ground(x, z);
        dust.puff([x - 0.2 * age, y + 0.03 + 0.16 * age ** 0.6, z - 0.35 * age], 0.06 + 0.3 * age ** 0.6, 0.4 * smooth(0, 0.06, age) * (1 - age) ** 1.5, (x * 3.7) % 1, y);
      }
      drag(pointer[0], flight === 1 && down === 0 && !still, dt);
      tufts.sway(time, true);
    },
    api: {
      hover(i) {
        glow[i] = 0.3;
        if (!quiet) gallery.stir(i);
      },
      poke(x, y) {
        if (!last || !here) return;
        // What is under the finger? The nearest of the works and the wanderer whose outline covers it.
        const zoom = 1 / Math.tan((last.fov * PI) / 360),
          hits: { miss: number; then: () => void }[] = [];
        const aim = (at: V3, radius: number, then: () => void) => {
          const [px, py, d] = engine.project(at),
            miss = hypot((px - x) * aspect, py - y) / max(0.06, (radius * zoom) / d);
          if (d > 0.3 && miss < 1) hits.push({ miss, then });
        };
        NAMES.forEach((_, i) =>
          aim(gallery.middle(i), gallery.radius(i), () => {
            gallery.stir(i);
            glow[i] = 0.3;
          }),
        );
        aim(guide.middle, 0.7, () => guide.greet());
        hits.sort((a, b) => a.miss - b.miss)[0]?.then();
      },
    },
  };
}
