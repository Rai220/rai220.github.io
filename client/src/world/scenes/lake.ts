import type { Puff } from "../clouds";
import type { Lamp } from "../engine";
import { F } from "../glsl";
import { add, clamp, damp, max, min, norm, PI, random, sin, smooth, type V3 } from "../math";
import { Pier } from "../pier";
import { Pass } from "../pass";
import { fold, isTall, lens, stage, type Kit, type Scene } from "../scene";
import { Water } from "../water";

/** Before dawn, on the last board of a landing across the water from camp. */
export function lake({ engine }: Kit): Scene {
  const water = new Water(engine),
    pier = new Pier(engine),
    pass = new Pass(engine),
    { meteors } = engine.sky,
    lantern: Lamp = { at: [0, 0, 0], radius: 0.68, color: [5, 2.7, 1.1] };
  let active = false, calm = false, now = 0, greeted = false, hailed = -20, wave = 0,
    splash: number | null = null, haze = 1;

  // A breath of mist on the far shore.
  const mist = (() => {
    const rnd = random(63), puffs: Puff[] = [];
    for (let i = 0; i < 17; i++) {
      const width = 30 + 36 * rnd(), x = -45 + 180 * ((i + rnd()) / 17), camp = Math.abs(x - 38) < 24;
      puffs.push({ at: [x, -0.5, -1572 - 16 * rnd()], width, height: (camp ? 1.2 : 2.4) + 2 * rnd(), kind: i % 3 ? 5 : 3, drift: 0.015 + 0.01 * rnd(), flip: rnd() < 0.5, alpha: (camp ? 0.05 : 0.11) + 0.08 * rnd() });
    }
    return engine.clouds.bank(puffs);
  })();
  const drawMist = () => engine.clouds.draw(mist, [engine.frame[F.cam], engine.frame[F.cam + 1], engine.frame[F.cam + 2]], haze);

  return {
    from: ["body", -1],
    to: ["#services", 1],
    knots(ratio) {
      // Work upwards from the intro to the boots, then leave a little sky between
      // the peak and the name. On phones the address bar covers part of the lake.
      const tall = isTall(ratio), visible = fold(), high = stage(),
        heading = document.querySelector<HTMLElement>(".hero h1")!,
        title = (heading.offsetTop + heading.offsetHeight) / high,
        text = document.querySelector<HTMLElement>(".intro")!.offsetTop / high,
        foot = tall ? clamp(text - 0.032 * visible, 0.53 * visible, 0.65 * visible) : 0.824 * visible,
        height = tall ? clamp(foot - title - 0.07 * visible, 0.21 * visible, 0.33 * visible) : 0.405 * visible,
        horizon = foot - height * 0.383,
        field = max(2 * Math.tan(lens(45, ratio) * PI / 360), 0.235 / max(0.16, horizon - title - 0.013 * visible)),
        fov = 360 * Math.atan(field / 2) / PI,
        metres = 1.96 / height,
        eye: V3 = tall ? [34, 1.07, -1634] : [39, 1.07, -1628],
        shift: [number, number] = [0, 1 - 2 * horizon],
        start = { eye, shift, fov, yaw: 180, pitch: 0, mood: 5, veil: tall ? -0.78 : -0.38, corner: tall ? 0 : 1, rest: true };
      pier.at = add(eye, [-(tall ? 0.14 : 0.229) * ratio * metres, -0.75, metres / field]);
      const moon = tall ? title + 0.036 * visible : 0.153 * visible;
      engine.sky.aurora.size = [ratio * field / 1.45, tall ? 0.89 : 1];
      engine.sky.lake.set(norm([tall ? min(0.138, 0.348 * ratio * field) : 0.414 * ratio * field, (horizon - moon) * field, 1]));
      return [
        { at: [".hero", 0.5], ...start },
        { at: [".hero", 0.63], ...start },
        // Lift past his shoulder, over the end of the landing and down to the reflection.
        { at: [".hero", 0.79], eye: add(eye, [0.65, 1.15, 3]), yaw: 180, pitch: -4, fov, shift: [0, -0.2], mood: 5 },
        { at: [".hero", 0.95], eye: add(eye, [1.58, 2, 9]), yaw: 180, pitch: -7, fov, shift: [0, -0.13], mood: 5 },
        { at: [".hero", 1.45], eye: tall ? [39.5, 2.4, -1603] : [46, 2.2, -1597], yaw: 181, pitch: 0, fov: lens(42, ratio), shift: [0.1, -0.2], mood: 5, veil: -0.1 },
      ];
    },
    enter() {
      active = true;
      engine.before.push(water.mirror);
      engine.solids.push(pier.draw, pass.draw);
      engine.blends.unshift(water.draw, drawMist, pier.gleam);
    },
    leave() {
      active = false;
      engine.sky.lake[3] = 0;
      meteors.clear();
      if (engine.lamps[1] === lantern) engine.lamps[1] = null;
      engine.before = engine.before.filter((f) => f !== water.mirror);
      engine.solids = engine.solids.filter((f) => f !== pier.draw && f !== pass.draw);
      engine.blends = engine.blends.filter((f) => f !== water.draw && f !== drawMist && f !== pier.gleam);
    },
    ready: () => engine.sky.aurora.ready() && water.ready() && pier.ready() && pass.ready(),
    camera({ view, pointer, through, still, ratio }) {
      const k = still ? 0 : (1 - through([".hero", 0.5], [".hero", 0.83])) * min(1, ratio);
      const step: V3 = [-pointer[0] * 0.14 * k, pointer[1] * 0.06 * k, 0];
      view.eye = add(view.eye, step);
      view.at = add(view.at, step);
      return view;
    },
    update({ through, time, sound, still, ratio, dt, robot, view, pointer }) {
      now = time;
      if (splash !== null) sound?.drop(0.8, splash);
      splash = null;
      if (still && !calm) meteors.clear();
      calm = still;
      haze = 1 - smooth(0, 1, through([".hero", 1.12], ["#about", 0.05]));
      engine.sky.lake[3] = haze;
      if (through([".hero", 1.45], [".hero", 1.46]) > 0) {
        pier.visible = false;
        if (engine.lamps[1] === lantern) engine.lamps[1] = null;
        return;
      }

      const tall = isTall(ratio), root = pier.at;
      pier.visible = true;
      if (tall) engine.veil[1] = 0.43;
      if (!greeted && !still && through([".hero", 0.63], [".hero", 0.8]) === 0) {
        greeted = true;
        hailed = now + 1.6;
        meteors.fall(tall ? [-0.095, 0.196, 1] : [0.086 * ratio, 0.211, 1], now + 1, ratio);
      }
      const age = time - hailed,
        meets = age >= 0 && age < 3.4 && !still,
        staff = add(root, [-0.54, 0, 0.08]),
        gaze = add(root, [6 + pointer[0] * 4, 6 + sin(time * 0.4) + pointer[1] * 3, 25]),
        yaw = -PI + 0.36,
        foot = (side: number) => ({ at: add(root, [-side * 0.21, 0.085, -side * 0.03]), yaw, pitch: 0, down: 1 });
      wave = still ? 0 : damp(wave, age > 0.48 && age < 2.83 ? 1 : 0, 6, dt);
      robot.shown = true;
      robot.distant = false;
      robot.model.byFire = 0;
      robot.solve({
        root, yaw: yaw - 0.28 * wave, feet: [foot(-1), foot(1)], hips: 0.951,
        lean: 0.044, sway: 0.022 + 0.005 * sin(time * 0.91),
        hands: [null, add(staff, [-0.015, 1.16, 0.03])], staff,
        look: meets ? view.eye : gaze, wave, scarf: tall ? 0.62 : 1,
      }, [3.4 + 0.4 * sin(time * 0.56), 0.24 + 0.25 * sin(time * 0.85 + 1), -1], time, dt);
      lantern.at = robot.lamp;
      engine.lamps[1] = lantern;
    },
    api: {
      poke(x, y) {
        if (!active) return;
        if (pier.visible && !calm) {
          const [u, v, d] = engine.project(pier.at), [, h] = engine.project(add(pier.at, [0, 2, 0]));
          if (d > 0 && y > v && y < h && Math.abs(x - u) * engine.width < (h - v) * engine.height * 0.33) {
            if (now - hailed > 2.5 || now < hailed) hailed = now;
            return;
          }
        }
        const [ex, ey, ez] = engine.ray(x, y),
          eye = [engine.frame[F.cam], engine.frame[F.cam + 1], engine.frame[F.cam + 2]];
        if (!calm && ey > 0.12 && ez > 0.1) meteors.fall([ex, ey, ez], now, engine.width / engine.height);
        if (ey > -0.01) return;
        const far = -eye[1] / ey;
        for (let d = 1; d < far; d += 1 + d * 0.03) if (engine.land.height(eye[0] + ex * d, eye[2] + ez * d) > eye[1] + ey * d) return;
        water.drop(eye[0] + ex * far, eye[2] + ez * far, now, 1.5);
        splash = x;
      },
    },
  };
}
