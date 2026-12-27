import type { Bank, Screen } from "../clouds";
import { add, clamp, damp, floor, max, min, mix3, sin, smooth, type V3 } from "../math";
import { CRAG } from "../places";
import { fold, isTall, lens, look, type Kit, type Scene } from "../scene";
import { Crag } from "../summit/crag";
import { Life } from "../summit/life";
import { at, EYE, fit, plunge, SEA, sunAt, TALL, weather, WIDE, type Layout } from "../summit/picture";
import { Rays } from "../summit/rays";
import { Sea } from "../summit/sea";
import type { Ledge } from "../summit/team";

/** The letter the rope team walks on: a T of the first name, in both languages. On upright screens the sun blinds us above the first one. */
const plateau = (L: Layout) => (L === TALL ? 7 : 4);

/** Dawn above the clouds. The name rises with the sun, he says hello, and the way down begins with a dive. */
export function summit({ engine, english }: Kit): Scene {
  const { gl, letters, clouds, canvas } = engine,
    words: [string, string] = english ? ["KONSTANTIN", "KRESTNIKOV"] : ["КОНСТАНТИН", "КРЕСТНИКОВ"],
    crag = new Crag(gl, CRAG),
    sea = new Sea(gl),
    rays = new Rays(gl),
    life = new Life(gl, crag.tufts),
    banks = new Map<string, Bank>(),
    layers = clouds.bank(plunge(), true),
    ledge: Ledge = { left: 0, right: 1, top: 0, front: 0, depth: 1 },
    // How the name stands here. The lake puts the same letters somewhere else.
    row = new Float32Array(8),
    size = new Float32Array(8);
  let L = WIDE,
    key = "",
    active = false,
    screens: Screen[] = [],
    stale = true,
    /** How far the way down has come: 0 at rest, 1 in the white. */
    gone = 0,
    beams = 0,
    foam = 0,
    /** Seconds since he noticed the visitor, or -1. */
    hail = -1,
    greeted = false,
    touched = -1,
    tapped: [letter: number, x: number] | null = null,
    wave = 0,
    gaze: V3 = [CRAG[0] - 6, EYE[1], CRAG[2] - 26];

  const raise = () => {
    letters.row.set(row);
    letters.size.set(size);
    clouds.screens = screens;
  };
  const place = (ratio: number) => {
    const next = isTall(ratio) ? TALL : WIDE,
      rich = engine.quality > 0.6,
      name = next.cut + rich;
    if (name === key) return;
    key = name;
    L = next;
    if (!banks.has(key)) banks.set(key, clouds.bank(weather(L, rich), true, 0.21));
    letters.build(words, L.cut, L.rows[0].track);
    screens = L.rows.map((r, i) => {
      const unit = ((r.width / L.f) * r.z) / letters.widths[i],
        [x, y, z] = at(L, r.cx, r.foot, r.z),
        half = (unit * letters.widths[i]) / 2;
      row.set([x, y, z, unit], i * 4);
      size.set([unit * r.stretch, unit * r.depth, 1, r.mist], i * 4);
      if (!i) {
        const [left, right] = letters.edges[0][plateau(L)],
          edge = letters.bevel * unit * r.depth;
        Object.assign(ledge, { left: x + left * unit, right: x + right * unit, top: y + unit * r.stretch, front: z - edge, depth: unit * r.depth - edge });
      }
      return { z, box: [x - half, x + half, y, y + unit * r.stretch], solid: 0.68 };
    });
    life.flock(at(L, ...L.birds, 175));
    stale = true;
    if (active) raise();
  };

  /** The letter at a point of the picture, 0..19 along both names, or -1. */
  const letter = (px: number, py: number) => {
    for (const i of [0, 1]) {
      const [x, y, z, unit] = letters.row.subarray(i * 4),
        half = (unit * letters.widths[i]) / 2,
        [left, low] = engine.project([x - half, y, z]),
        [right, high] = engine.project([x + half, y + letters.size[i * 4], z]),
        u = (px - left) / (right - left);
      if (u > 0 && u < 1 && py > low && py < high) return i * 10 + floor(u * 10);
    }
    return -1;
  };

  const solids = () => {
      crag.draw();
      life.draw();
      sea.draw(SEA - 2, foam);
    },
    blends = () => rays.draw(beams),
    before = () => {
      if (gone < 0.6) crag.shadow.draw(engine.cast);
    };
  return {
    from: ["body", -1],
    // Everything is white here, so the valley takes over unseen.
    to: [".hero", 1.2],
    layout: place,
    knots(ratio) {
      const { fov, shift } = fit(L, canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, fold()),
        tall = L === TALL,
        // Offsets from where the picture is taken: past his right shoulder, over the edge and down.
        on = (x: number, y: number, z: number, yaw: number, pitch: number) => ({ eye: add(EYE, [x, y, z]), yaw, pitch }),
        wide = lens(46, ratio);
      return [
        { at: [".hero", 0.5], ...look(EYE, add(EYE, [0, 0, -60])), fov, shift, mood: 0, veil: tall ? -0.72 : -0.2, corner: tall ? 0 : 1, rest: true },
        { at: [".hero", 0.63], ...on(0.62, 0.1, -3, 0, -3), fov, shift: [shift[0] * 0.8, shift[1] * 0.8], mood: 0, veil: tall ? -0.6 : -0.2, corner: tall ? 0 : 1 },
        { at: [".hero", 0.74], ...on(1.25, 0.12, -6.2, -2, -12), fov: fov * 0.6 + wide * 0.4, shift: [shift[0] * 0.4, shift[1] * 0.4], mood: 0 },
        { at: [".hero", 0.83], ...on(1.3, -1.1, -9, -3, -30), fov: wide, mood: 0 },
        { at: [".hero", 0.93], ...on(0.4, -9.5, -21, -5, -38), fov: wide, mood: 0.03 },
        { at: [".hero", 1.03], ...on(-2.5, -25, -48, -8, -34), fov: wide, mood: 0.14, white: 0.16 },
        { at: [".hero", 1.11], ...on(-5.5, -36.5, -76, -11, -28), fov: wide, mood: 0.38, white: 0.74 },
        // All is white before the eye goes under and could see the letters from below.
        { at: [".hero", 1.155], ...on(-7.5, -43, -95, -12, -23), fov: wide, mood: 0.54, white: 1 },
        { at: [".hero", 1.2], ...look([-122, 163, -152], [-122, 128, -250]), fov: wide, mood: 0.8, white: 1 },
      ];
    },
    enter() {
      active = true;
      raise();
      engine.solids.push(solids);
      engine.blends.push(blends);
      engine.before.push(before);
      engine.showLetters = true;
    },
    leave() {
      active = false;
      letters.echo.fill(0);
      hail = -1; // a greeting that was cut short is not finished on the way back
      clouds.screens = [];
      engine.solids = engine.solids.filter((d) => d !== solids);
      engine.blends = engine.blends.filter((d) => d !== blends);
      engine.before = engine.before.filter((d) => d !== before);
      engine.banks = engine.banks.filter((b) => b.bank !== layers && ![...banks.values()].includes(b.bank));
      engine.showLetters = false;
      engine.showLand = true;
      engine.lift = 0;
      engine.squeeze = engine.dawn = engine.rise = 1;
      engine.bright = 100;
      clouds.calm[4] = 0;
    },
    ready: () => crag.ready() && sea.ready() && rays.ready() && life.ready(),
    camera({ view, pointer, through }) {
      const k = (1 - through([".hero", 0.5], [".hero", 0.8])) * (L === TALL ? 0.52 : 1);
      view.eye = add(view.eye, [pointer[0] * 0.32 * k, pointer[1] * 0.12 * k, 0]);
      view.at = add(view.at, [pointer[0] * 1.5 * k, pointer[1] * 0.8 * k, 0]);
      return view;
    },
    update({ time, flight, dt, robot, pointer, aim, still, view, through, sound }) {
      // The letters ring like glass under the pointer or a finger.
      const under = letter(...aim);
      const chime = (i: number, x: number) => {
        sound?.chime(i, x);
        if (!still) letters.echo[i] = 1;
      };
      for (let i = 0; i < letters.echo.length; i++) letters.echo[i] = still ? 0 : max(0, letters.echo[i] - dt * 1.6);
      if (under >= 0 && under !== touched && (aim[0] || aim[1])) chime(under, aim[0]);
      if (tapped) chime(...tapped);
      touched = under;
      tapped = null;
      const tall = L === TALL,
        // The sun comes up, one letter after another breaks through the cloud, then the light finds its way between them.
        t = still ? 60 : flight === undefined ? time : flight * 2,
        up = 1 - (1 - clamp((t - 0.2) / 3.6)) ** 3;
      gone = through([".hero", 0.5], [".hero", 1.2]);
      foam = through([".hero", 0.9], [".hero", 1.06]);
      engine.rise = clamp((t - 0.1) / 3.4);
      engine.dawn = smooth(0, 2.8, t);
      engine.lift = ((tall ? 2 : 0) - 11 * (1 - up)) * (1 - smooth(0.6, 1, gone));
      engine.squeeze = tall ? 1.7 : 1;
      engine.bright = 100 + 1500 * smooth(0.25, 0.85, gone);
      beams = smooth(2.2, 4.6, t) * (1 - smooth(0.12, 0.62, gone));
      // Up here the valley is out of sight, and no way leads out of the cloud before all is white.
      engine.deck = -5000;
      engine.showLand = gone >= 1;
      if (tall) engine.veil[1] = 0.4;
      clouds.calm = tall ? [0, 0, 1, 1, 0] : [-0.65, -0.63, 1 / 0.65, 1 / 0.56, 0.72 * (1 - smooth(0.1, 0.5, gone))];
      if (stale) {
        rays.bake(letters, EYE, sunAt(L));
        stale = false;
      }
      engine.banks = [
        { bank: banks.get(key)!, opacity: 1 },
        { bank: layers, opacity: smooth(0.3, 0.55, gone) },
      ];
      const sunk = letters.sunk(0, plateau(L), engine.rise);
      // Who asked for calm finds the team in the middle of its way.
      life.march(still ? 6 : time, { ...ledge, top: ledge.top - sunk }, tall ? 3 : 4, tall ? 2.4 : 2.8, sunk < 0.8 * letters.size[0]);

      // Once the letters stand he looks back over his shoulder, raises a hand and turns to the horizon again.
      if (!greeted && t > 3.1) {
        greeted = true;
        if (!still && t < 20) hail = 0;
      }
      if (hail >= 0) hail = hail > 4.8 ? -1 : hail + dt;
      wave = damp(wave, hail > 0.7 && hail < 3.25 ? 1 : 0, 5.5, dt);
      const [x, , z] = CRAG,
        idle: V3 = [x - 5 + 6 * sin(time * 0.13), EYE[1] + 1.2 * sin(time * 0.21), z - 26],
        follow: V3 = [x + pointer[0] * 16, EYE[1] + pointer[1] * 7, z - 26],
        seen = hail >= 0 && hail < 4.5;
      gaze = seen || still ? view.eye : mix3(idle, follow, min(1, 4 * max(Math.abs(pointer[0]), Math.abs(pointer[1]))));
      const foot = (k: 0 | 1) => ({ at: add(crag.boots[k], [0, 0.085, 0]), yaw: crag.yaw[k], pitch: 0, down: 1 }),
        shift = sin(time * 0.43) * 0.006;
      // One boot on the stone, the weight on the straight leg, a hand on the staff.
      robot.solve(
        {
          root: [x + 0.02 + shift, 0, z - 0.02], yaw: 0.24, feet: [foot(0), foot(1)],
          hips: 0.968, sway: 0.03 + shift, lean: 0.045, look: gaze, wave, scarf: tall ? 0.63 : 1,
          hands: [null, add(crag.staff, [-0.03, 1.12, 0.04])], staff: crag.staff,
        },
        [-3.3 + 0.5 * sin(time * 0.6), 0.23 + 0.24 * sin(time * 0.9 + 1), -0.7],
        time, dt,
      );
    },
    api: {
      /** A click on him: he waves. A letter rings. */
      poke(px, py) {
        if (!active) return;
        const under = letter(px, py);
        tapped = under < 0 ? null : [under, px];
        const top = engine.project(add(CRAG, [0, 1.95, 0])),
          foot = engine.project(CRAG),
          w = ((top[1] - foot[1]) * canvas.height) / canvas.width;
        if (gone < 0.3 && py < top[1] && py > foot[1] - 0.04 && Math.abs(px - top[0]) < w * 0.42 && (hail < 0 || hail > 2.6)) hail = 0;
      },
    },
  };
}
