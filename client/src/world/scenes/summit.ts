import type { Bank, Screen } from "../clouds";
import type { Lamp } from "../engine";
import { add, clamp, damp, floor, max, min, mix3, sin, smooth, type V3 } from "../math";
import { CRAG } from "../places";
import { fold, isTall, lens, look, type Kit, type Scene } from "../scene";
import { Crag } from "../summit/crag";
import { drift } from "../summit/drift";
import { Life } from "../summit/life";
import { at, EYE, fit, plunge, SEA, sunAt, TALL, weather, WIDE, type Layout } from "../summit/picture";
import { Rays } from "../summit/rays";
import { Sea } from "../summit/sea";
import type { Ledge } from "../summit/team";

/** The letter the rope team walks on: a T of the first name, in both languages. On upright screens the sun blinds us above the first one. */
const plateau = (L: Layout) => (L === TALL ? 7 : 4);

/** He reaches the crag at sunrise. As the camera clears the cloud bank, the name rises with the sun. */
export function summit({ engine, english }: Kit): Scene {
  const { gl, letters, clouds, canvas } = engine,
    words: [string, string] = english ? ["KONSTANTIN", "KRESTNIKOV"] : ["КОНСТАНТИН", "КРЕСТНИКОВ"],
    crag = new Crag(gl, CRAG),
    sea = new Sea(gl),
    rays = new Rays(gl),
    glints = drift(gl),
    lantern: Lamp = { at: CRAG, radius: 0.38, color: [1.32, 0.64, 0.23] },
    life = new Life(gl, crag.tufts),
    banks = new Map<string, Bank>(),
    layers = clouds.bank(plunge(), true),
    ledge: Ledge = { left: 0, right: 1, top: 0, front: 0, depth: 1 },
    row = new Float32Array(8),
    size = new Float32Array(8);
  let L = WIDE,
    key = "",
    active = false,
    screens: Screen[] = [],
    stale = true,
    /** Cloud cover, from 1 as the climber enters the mist to 0 at the summit. */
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
    blends = () => {
      rays.draw(beams);
      glints.draw(engine.quality > 0.6, smooth(0.14, 0.025, gone));
    },
    before = () => {
      if (gone < 0.6) crag.shadow.draw(engine.cast);
    };
  return {
    from: ["#contact", 0.28],
    to: ["#contact", 2],
    layout: place,
    knots(ratio) {
      const { fov, shift } = fit(L, canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, fold()),
        tall = L === TALL,
        on = (x: number, y: number, z: number, yaw: number, pitch: number) => ({ eye: add(EYE, [x, y, z]), yaw, pitch }),
        wide = lens(46, ratio);
      // Rise through the pass, clear the ledge and pull back to reveal the climber.
      return [
        { at: ["#contact", 0.28], ...look([-122, 163, -152], [-122, 171, -250]), fov: wide, mood: 0.8, white: 1 },
        { at: ["#contact", 0.315], ...on(-7, -27, -90, -9, 6), fov: wide, mood: 0.38, white: 1 },
        { at: ["#contact", 0.36], ...on(-4, -19, -49, -6, 6), fov: wide, mood: 0.16, white: 0.38 },
        { at: ["#contact", 0.42], ...on(0, -7, -21, -3, 4), fov: wide, mood: 0.05 },
        { at: ["#contact", 0.48], ...on(-0.8, -0.1, -9, -2, 1), fov: wide, mood: 0.01 },
        { at: ["#contact", 0.54], ...on(-1.1, 0, -4.7, 0, 0), fov: fov * 0.8 + wide * 0.2, shift: [shift[0] * 0.7, shift[1] * 0.7], mood: 0 },
        { at: ["#contact", 0.65], ...on(0, 0, 0, 0, 0), fov, shift, mood: 0, veil: tall ? -0.52 : -0.2, corner: tall ? 0 : 1, rest: true },
        { at: ["#contact", 1], ...on(0, 0, 0, 0, 0), fov, shift, mood: 0, veil: tall ? -0.72 : -0.32, corner: tall ? 0 : 1, rest: true },
      ];
    },
    enter() {
      active = true;
      greeted = false;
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
      if (engine.lamps[1] === lantern) engine.lamps[1] = null;
      engine.showLand = true;
      engine.lift = 0;
      engine.squeeze = engine.dawn = engine.rise = 1;
      engine.bright = 100;
      clouds.calm[4] = 0;
    },
    ready: () => crag.ready() && sea.ready() && rays.ready() && life.ready() && glints.ready(),
    camera({ view, pointer, through }) {
      const k = through(["#contact", 0.5], ["#contact", 0.65]) * (L === TALL ? 0.52 : 1);
      view.eye = add(view.eye, [pointer[0] * 0.32 * k, pointer[1] * 0.12 * k, 0]);
      view.at = add(view.at, [pointer[0] * 1.5 * k, pointer[1] * 0.8 * k, 0]);
      return view;
    },
    update({ time, dt, robot, pointer, aim, still, view, through, sound }) {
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
        t = still ? 60 : 5 * through(["#contact", 0.33], ["#contact", 0.63]),
        up = 1 - (1 - clamp((t - 0.2) / 3.6)) ** 3;
      gone = 1 - through(["#contact", 0.29], ["#contact", 0.65]);
      foam = 1 - through(["#contact", 0.34], ["#contact", 0.46]);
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
      if (!greeted && t > 4.15) {
        greeted = true;
        if (!still) hail = 0;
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
      lantern.at = robot.lamp;
      engine.lamps[1] = lantern;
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
