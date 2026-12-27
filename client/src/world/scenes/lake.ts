import type { Bank, Puff } from "../clouds";
import { F } from "../glsl";
import { add, clamp, mix, PI, random, smooth, type V3 } from "../math";
import { isTall, lens, stage, type Kit, type Scene } from "../scene";
import { Water } from "../water";

/** Where the journey ends: a boat's length above the water, looking back at the way down. */
const EYE: V3 = [56, 2.4, -1628],
  EYE_TALL: V3 = [39.5, 2.6, -1640];

/** One row of the name as it stands over the pass, in metres. */
interface Row {
  z: number;
  x: number;
  foot: number;
  width: number;
}
const WIDE: Row[] = [
    // Clear of the monument, which stands out against the pass on the right.
    { z: -300, x: 48, foot: 219, width: 350 },
    { z: -430, x: 48, foot: 158, width: 329 },
  ],
  TALL: Row[] = [
    { z: -300, x: 64, foot: 232, width: 205 },
    { z: -430, x: 64, foot: 158, width: 192 },
  ];

/** The minimum. Still water, stars, and the whole way down reflected in it. */
export function lake({ engine }: Kit): Scene {
  const water = new Water(engine),
    { letters } = engine;
  let active = false,
    low = false, // no room for the name between the words and the shore
    rows = WIDE,
    up = 0,
    now = 0;
  // The summit sets the letters up again when it begins. While we look back at them they face the other way.
  const turn = () =>
    rows.forEach((r, i) => {
      const unit = r.width / letters.widths[i];
      // Until the camera has drifted out the name lies hidden in the cloud.
      letters.row.set([r.x, r.foot - (1 - up) * (150 - 40 * i), r.z, unit], i * 4);
      letters.size.set([unit * 1.38, unit * 0.6, -1, 3.4], i * 4);
    });

  // Cloud lies in the pass and hides what the letters stand on.
  const bank = (list: Row[]): Bank => {
    const rnd = random(1907), puffs: Puff[] = [], pick = (...a: number[]) => a[(rnd() * a.length) | 0],
      half = list[1].width / 2 + 90,
      line = (z: number, y: number, w: number, n: number, kinds: number[], alpha = 1) => {
        for (let i = 0; i < n; i++) {
          const width = w * (0.75 + 0.6 * rnd());
          puffs.push({ at: [22 - half + ((i + rnd()) * 2 * half) / n, y + (rnd() - 0.5) * 9 - width * 0.14, z + (rnd() - 0.5) * 16], width, height: width * (0.4 + 0.12 * rnd()), kind: pick(...kinds), drift: 0.12 + 0.1 * rnd(), flip: rnd() < 0.5, alpha });
        }
      };
    for (let k = 0; k < 4; k++) line(mix(-312, -412, k / 3), mix(list[0].foot - 9, list[1].foot - 2, k / 3), 118, 9, [3, 2, 0, 5], 0.85);
    line(-440, list[1].foot - 16, 104, 10, [2, 3, 5], 0.85);
    line(-456, list[1].foot - 30, 130, 8, [2, 3, 0]);
    return engine.clouds.bank(puffs);
  };
  const around = { wide: bank(WIDE), tall: bank(TALL) };
  // A breath of mist on the water, drawn after it.
  const mist = (() => {
    const rnd = random(63), puffs: Puff[] = [];
    for (let i = 0; i < 17; i++) {
      const width = 30 + 36 * rnd(), x = -45 + 180 * ((i + rnd()) / 17), camp = Math.abs(x - 38) < 24;
      puffs.push({ at: [x, -0.5, -1572 - 16 * rnd()], width, height: (camp ? 1.2 : 2.4) + 2 * rnd(), kind: i % 3 ? 5 : 3, drift: 0.015 + 0.01 * rnd(), flip: rnd() < 0.5, alpha: (camp ? 0.05 : 0.11) + 0.08 * rnd() });
    }
    return engine.clouds.bank(puffs);
  })();
  let haze = 0;
  const drawMist = () => engine.clouds.draw(mist, [engine.frame[F.cam], engine.frame[F.cam + 1], engine.frame[F.cam + 2]], haze);

  const { meteors } = engine.sky;
  let splash: number | null = null,
    arrived = false;
  return {
    from: ["#services", 0],
    to: ["#contact", 2],
    layout(ratio) {
      rows = isTall(ratio) ? TALL : WIDE;
      low = stage() < 480;
    },
    knots(ratio) {
      const tall = isTall(ratio),
        eye = tall ? EYE_TALL : EYE,
        fov = tall ? 45 : lens(45, ratio),
        // The name stands right under the last line of text, wherever that ends in this window.
        text = document.querySelector("#contact .copy")!.getBoundingClientRect().bottom + scrollY - (document.documentElement.scrollHeight - innerHeight),
        high = stage(),
        top = (tall ? 0.102 : 0.096) / Math.tan((fov * PI) / 360),
        shift: [number, number] = [0, 1 - 2 * clamp(text / high + 0.045 + top, tall ? 0.66 : 0.71, 0.8)];
      return [
        tall
          ? { at: ["#contact", 0.02], eye: [39.5, 2.4, -1603], yaw: 182, pitch: 0, fov: 46, shift: [0, -0.16], mood: 5, veil: -0.1 }
          : { at: ["#contact", 0.02], eye: [46, 2.2, -1597], yaw: 181, pitch: 0, fov: lens(42, ratio), shift: [0.1, -0.2], mood: 5, veil: -0.1 },
        { at: ["#contact", 0.48], eye, yaw: 180, pitch: 0, fov, shift, mood: 5, rest: true },
        { at: ["#contact", 1], eye, yaw: 180, pitch: 0, fov, shift, mood: 5, rest: true },
      ];
    },
    enter() {
      active = true;
      engine.before.push(water.mirror);
      engine.blends.unshift(water.draw, drawMist);
    },
    leave() {
      active = arrived = false;
      meteors.clear();
      engine.showLetters = false;
      engine.banks = [];
      engine.before = engine.before.filter((f) => f !== water.mirror);
      engine.blends = engine.blends.filter((f) => f !== water.draw && f !== drawMist);
    },
    ready: water.ready,
    // A step to the side with the pointer: the shore moves against the mountains, and one feels the distance.
    camera({ view, pointer, through, still }) {
      const k = still ? 0 : through(["#contact", 0.05], ["#contact", 0.45]);
      const step: V3 = [-pointer[0] * 0.9 * k, pointer[1] * 0.25 * k, 0];
      view.eye = add(view.eye, step);
      view.at = add(view.at, step);
      return view;
    },
    update({ through, time, sound, still, ratio }) {
      now = time;
      if (splash !== null) sound?.drop(0.8, splash);
      splash = null;
      // Once the camera is out over the water a small shower passes above the moon.
      // Wait for the new view before tracing a ray through the clear part of the sky.
      const atLake = through(["#contact", 0], ["#contact", 0.48]);
      if (arrived && (atLake < 0.1 || still)) {
        arrived = false;
        meteors.clear();
      } else if (!still && !arrived && atLake === 1 && engine.frame[F.cam + 2] < EYE[2] + 1) {
        arrived = true;
        const ray = isTall(ratio) ? engine.ray(-0.5, 0.94) : engine.ray(-0.71, 0.76);
        meteors.fall(ray, time + 0.4, ratio);
      }
      // First cloud gathers in the pass, then the name rises out of it.
      // The last thing to happen: by then the words have passed.
      // In low windows they never do, and the name stays in the cloud.
      up = low ? 0 : smooth(0, 1, through(["#contact", 0.44], ["#contact", 0.72]));
      turn();
      haze = smooth(0, 1, through(["#contact", 0], ["#contact", 0.4]));
      engine.rise = 1;
      engine.showLetters = up > 0.01;
      engine.banks = [{ bank: rows === TALL ? around.tall : around.wide, opacity: 0.9 * smooth(0, 1, through(["#services", 0.95], ["#contact", 0.2])) }];
    },
    api: {
      /** A falling star over the pass, a pebble where the picture meets the water. */
      poke(x, y) {
        if (!active) return;
        const [ex, ey, ez] = engine.ray(x, y),
          eye = [engine.frame[F.cam], engine.frame[F.cam + 1], engine.frame[F.cam + 2]];
        if (arrived && ey > 0.12 && ez > 0.1) meteors.fall([ex, ey, ez], now, engine.width / engine.height);
        if (ey > -0.01) return;
        const far = -eye[1] / ey;
        for (let d = 1; d < far; d += 1 + d * 0.03) if (engine.land.height(eye[0] + ex * d, eye[2] + ez * d) > eye[1] + ey * d) return;
        water.drop(eye[0] + ex * far, eye[2] + ez * far, now, 1.5);
        splash = x;
      },
    },
  };
}
