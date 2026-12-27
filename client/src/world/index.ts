import { body } from "./body";
import { Engine, type View } from "./engine";
import type { Field } from "./field";
import FieldWorker from "./field.worker?worker";
import { clamp, damp, hypot, max, min, mix, sub, type V3 } from "./math";
import { blend, N, type Light } from "./mood";
import type { MoodName } from "./moods";
import { Pace } from "./pace";
import { DECK } from "./places";
import { drop, settle, spare, waiting, wake as spareTime, type Job } from "./idle";
import { Rail, type Anchor } from "./rail";
import { Robot } from "./robot";
import { route } from "./route";
import { isTall, stage, type Now, type Scene, type World } from "./scene";
import type { Sound } from "./sound";
import terrainUrl from "./terrain.bin?url";

export type { World };
const MOODS: MoodName[] = ["dawn", "morning", "noon", "gold", "dusk", "night"];
/** Seconds after which nobody waits for a file any longer. */
const PATIENCE = 40;

const prepare = <T>(what: string) =>
  new Promise<T>((resolve, reject) => {
    const w = new FieldWorker();
    w.onmessage = ({ data }) => {
      resolve(data);
      w.terminate();
    };
    w.onerror = (e) => reject(Error(e.message || "Terrain worker failed"));
    w.postMessage(what);
  });

/** `?stats` logs what a frame costs: draw calls, triangles and time on this machine. */
function stats(engine: Engine) {
  const gl = engine.gl,
    count = { calls: 0, triangles: 0 };
  const watch = <K extends "drawArrays" | "drawElements" | "drawArraysInstanced" | "drawElementsInstanced">(key: K) => {
    const real = gl[key].bind(gl) as (...a: number[]) => void;
    (gl as unknown as Record<string, unknown>)[key] = (...a: number[]) => {
      count.calls++;
      const n = key.startsWith("drawArrays") ? a[2] : a[1],
        times = key.endsWith("Instanced") ? a[a.length - 1] : 1;
      count.triangles += (a[0] === gl.TRIANGLES ? n / 3 : n - 2) * times;
      real(...a);
    };
  };
  (["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"] as const).forEach(watch);
  const render = engine.render.bind(engine);
  const pixel = new Uint8Array(4);
  let quiet = 0;
  engine.render = (...a) => {
    count.calls = count.triangles = 0;
    const t = performance.now();
    render(...a);
    if (performance.now() < quiet) return;
    // Reading a pixel back is the only call that waits for the picture.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const ms = performance.now() - t;
    quiet = performance.now() + 400;
    console.log(`frame: ${count.calls} calls, ${Math.round(count.triangles)} triangles, ${ms.toFixed(0)} ms at ${engine.width}x${engine.height}, scroll ${Math.round(scrollY)}`);
  };
}

const breathe = () => new Promise<void>((done) => setTimeout(done));

/** Builds the world. `gone` hears why there will be none, or none any more, and whether it may come back. */
export async function start(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, gone: (why: unknown, again: boolean) => void): Promise<World> {
  // The first screen does without the land, so nobody has to wait until a worker has unpacked it.
  const stone = prepare<Uint8Array>("stone"),
    unpacking = prepare<Field>(new URL(terrainUrl, location.href).href);
  // While there is nothing to draw yet, the screen shows how fast it can be.
  const idle: number[] = [];
  let before = 0,
    raf = 0;
  const listen = (now: number) => {
    if (before) idle.push((now - before) / 1000);
    before = now;
    if (idle.length < 90) raf = requestAnimationFrame(listen);
  };
  raf = requestAnimationFrame(listen);
  await breathe();
  const close = body(true);
  await breathe();
  const far = body(false),
    query = new URLSearchParams(location.search),
    phone = matchMedia("(pointer: coarse)").matches,
    still = matchMedia("(prefers-reduced-motion: reduce)"),
    engine = new Engine(canvas, gl),
    robot = new Robot(engine.cast, close, far);
  const english = document.documentElement.lang === "en",
    scene = route({ engine, english }),
    rail = new Rail(() => scene.knots(ratio));

  // Positions in the page. An anchor is the moment its point crosses the middle of the window.
  const boxes = new Map<string, [number, number]>();
  let height = stage(),
    ratio = 1,
    landed = false,
    ready = false;
  const locate = ([id, f]: Anchor) => {
    let box = boxes.get(id);
    if (!box) {
      const r = document.querySelector(id)!.getBoundingClientRect();
      boxes.set(id, (box = [r.top + scrollY, r.height]));
    }
    return box[0] + box[1] * f - height / 2;
  };

  const finest = () => min(devicePixelRatio, phone ? 1.75 : 2),
    pace = new Pace(finest(), phone ? 1.4 : 1.25, 0.55),
    fixed = +(query.get("sharp") ?? 0);
  let dots = devicePixelRatio,
    wide = innerWidth,
    /** The page has changed its shape. A new size empties the canvas, so it waits for the next picture. */
    stale = false;
  const reshape = () => {
    stale = true;
  };
  function layout() {
    stale = false;
    if (devicePixelRatio !== dots) pace.screen(finest(), wide / innerWidth);
    dots = devicePixelRatio;
    wide = innerWidth;
    height = stage();
    // The canvas keeps its size while a phone's address bar slides away, so it sets the framing.
    ratio = canvas.clientWidth / canvas.clientHeight;
    boxes.clear();
    // Small viewports already have few pixels. Preserve the edges of the type
    // on the summit even when the rest of the journey needs less detail.
    const floor = onSummit ? 1 : min(0.86, 390 / canvas.clientWidth);
    const k = fixed || max(pace.sharp, min(floor, finest()));
    engine.resize(max(1, Math.round(canvas.clientWidth * k)), max(1, Math.round(canvas.clientHeight * k)));
    engine.quality = clamp((k - 0.45) / (phone ? 0.85 : 0.6));
    engine.land.reach = mix(4.6, 7, engine.quality);
    scene.layout(ratio);
    rail.measure(locate);
  }
  let onSummit = scrollY < height * 0.3;
  addEventListener("resize", reshape);
  new ResizeObserver(reshape).observe(document.body);
  layout();

  const pointer: [number, number] = [0, 0],
    aim: [number, number] = [0, 0];
  let quiet = 0;
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      aim[0] = (e.clientX / innerWidth) * 2 - 1;
      aim[1] = 1 - (e.clientY / height) * 2;
      quiet = 0;
    },
    { passive: true },
  );

  // Nothing of the sound is loaded, created or heard before the visitor asks for it.
  let heard: Sound | undefined,
    opening: Promise<Sound> | undefined,
    listening = false,
    was: V3 = [0, 0, 0];
  const sound = async (on: boolean) => {
    listening = on;
    if (heard) return heard.play(on);
    if (!opening) {
      // Phones let audio start only inside the click itself, so it starts here, silent, and does not wait for the module.
      const audio = new AudioContext({ latencyHint: "playback" });
      audio.resume().catch(() => {});
      opening = import("./sound").then(({ voice }) => (heard = voice(audio)));
      opening.catch(() => {
        opening = undefined;
        audio.close();
      });
    }
    return (await opening).play(listening);
  };
  // Boots know the ground by the same rules the terrain is painted with; the salt crust crunches like snow.
  robot.onstep = ({ at }) => {
    if (!listening) return;
    const [x, , far] = engine.project(at);
    heard?.step(at[2] < -925 ? "sand" : at[2] < -640 || at[1] > light!.numbers[N.snow] - 12 ? "snow" : "gravel", min(1, 7 / far), x);
  };

  let s = clamp(scrollY, 0, 1e6),
    time = +(query.get("t") ?? 4.8),
    last = 0,
    light: Light | undefined,
    mood = -1,
    first = true,
    fresh = true; // nothing has thrown a shadow on the land yet
  const frozen = query.has("t"),
    active = new Set<Scene>(),
    /** Scenes that have everything they need. The others are asked again every frame they are on. */
    complete = new Set<Scene>();
  const check = (stage: Scene) => {
    if (!complete.has(stage) && (stage.ready?.() ?? true)) complete.add(stage);
    return complete.has(stage);
  };

  let scrollStep = 0, directed: number | null = null, flight: number | undefined, lastView: View;
  function frame(dt: number, rehearse = false, whole = false) {
    const position = directed ?? scrollY;
    if (onSummit !== (position < height * 0.3)) {
      onSummit = !onSummit;
      stale = true;
    }
    if (stale) layout();
    // Until the land is there the way ends in the clouds.
    const target = landed ? position : min(position, locate(scene.list[0].to)),
      gap = Math.abs(target - s) / height;
    const cut = first || still.matches || frozen || directed !== null;
    s = cut ? target : damp(s, target, gap > 2.5 ? 6 : 9, max(dt, scrollStep));
    pointer[0] = damp(pointer[0], aim[0], 3, dt);
    pointer[1] = damp(pointer[1], aim[1], 3, dt);
    const f = rail.at(s);
    if (Math.abs(f.mood - mood) > 1e-4) {
      mood = f.mood;
      const i = clamp(Math.floor(mood), 0, MOODS.length - 2);
      light = blend(MOODS[i], MOODS[i + 1], mood - i, light);
      engine.setLight(light);
    }
    if (!rehearse && landed) {
      engine.land.shade(light!.sun, 0.05, fresh ? f.view.eye : was, fresh || whole);
      fresh = false;
    }
    engine.sea[2] = f.sea;
    const upright = isTall(ratio);
    engine.veil = [f.veil, upright ? 0.62 : 0.66, upright ? 1 : 0, f.corner];
    // A long jump through the page is a dash through cloud, not a blur of scenery. That cloud has no underside.
    const dash = cut ? 0 : clamp((gap - 2.2) * 0.5) * 0.97;
    engine.whiteout = max(f.white, dash);
    engine.deck = engine.whiteout > f.white ? -5000 : DECK;
    // On white only dark words can be read, whatever place they belong to.
    document.documentElement.classList.toggle("white", engine.whiteout > 0.4);
    const now: Now = {
      time, flight, dt, view: f.view, pointer, aim, ratio, robot, engine, sound: listening ? heard : undefined, still: still.matches,
      through: (a, b) => {
        const from = locate(a);
        return clamp((s - from) / (locate(b) - from || 1));
      },
    };
    // Old places are cleared before new ones are set up: a jump may lead from any scene to any other.
    const here = (stage: Scene) => s >= locate(stage.from) && s <= locate(stage.to);
    for (const stage of active)
      if (!here(stage)) {
        active.delete(stage);
        stage.leave?.();
      }
    for (const stage of scene.list) {
      if (!here(stage)) continue;
      if (!active.has(stage)) {
        active.add(stage);
        stage.enter?.();
      }
      if (stage.camera) now.view = stage.camera(now);
    }
    // In the film, captions only occupy a strip across the bottom. Bring the
    // subject towards the centre, especially where it clears a long paragraph
    // by going off the top of the phone in the scrolling version.
    if (directed !== null && now.view.shift && f.mood >= 1) {
      const [x, y] = now.view.shift;
      now.view.shift = upright ? [x, min(y * 0.75, 0.29)] : [x * 0.48, y];
    }
    for (const stage of active) {
      check(stage);
      stage.update(now);
    }
    // Keep the lens out of the ground whatever the path does.
    const eye = now.view.eye;
    if (landed) eye[1] = max(eye[1], engine.land.height(eye[0], eye[2]) + 0.6);
    if (rehearse) return;
    if (directed !== null) engine.veil[0] = 0;
    lastView = now.view;
    // The lake is as dark as the camp but calmer: the score counts it as one place more. Air rushes past a flying camera.
    now.sound?.follow(f.mood + now.through(["#services", 0.85], ["#contact", 0.45]), hypot(...sub(eye, was)) / dt / 90);
    was = eye;
    engine.cast.upload();
    engine.before.forEach((draw) => draw(now.view, time));
    engine.render(now.view, time);
    first = false;
  }

  let seenAt = NaN;
  /** Lets some time pass unseen, so that whatever moves has arrived, and draws the end of it. */
  const arrange = (steps: number) => {
    const end = time;
    for (let i = steps - 1; i >= 0; i--) {
      // Where the reader wants no motion, the clock stands still as well.
      if (!still.matches) time = end - i / 30;
      frame(1 / 30, i > 0, true);
    }
    time = end;
  };

  /** The page or something in it has asked for a new picture. */
  let due = false,
    /** The last picture was drawn on the way, with things that had not arrived yet. */
    loose = true,
    glided = 0,
    drawn = 0,
    left = 0;
  /** Nothing moves without the reader when they asked for calm: pictures of finished places, and only when needed. */
  function rest(now: number) {
    const way = Math.abs(scrollY - seenAt);
    seenAt = scrollY;
    if (way > 0 && way < height / 2) {
      // The page glides past. What needs time to arrive gets it as soon as the page stops.
      loose = true;
      glided = now;
      return frame(clamp((now - last) / 1000, 0.001, 0.05));
    }
    // Things are still being made in spare moments, and some of them belong into this picture.
    if (waiting() !== left && now - drawn > 500) due = true;
    if (!way && !due && !stale && !(loose && now - glided > 100)) return;
    arrange(60);
    due = loose = false;
    left = waiting();
    drawn = now;
  }
  function turn(now: number) {
    if (devicePixelRatio !== dots) stale = true;
    if (frozen) {
      // A fixed clock (?t=) draws one repeatable picture per scroll position, for screenshots.
      if (seenAt === scrollY && !stale && !due) return;
      due = false;
      seenAt = scrollY;
      return arrange(45);
    }
    if (still.matches) {
      rest(now);
      last = now;
      return;
    }
    loose = true;
    const passed = last ? (now - last) / 1000 : 0.016,
      dt = min(0.05, passed);
    // Slow displays need small physics steps but the camera must catch up to the document.
    scrollStep = min(passed, 0.35);
    if (scrollY !== seenAt) {
      seenAt = scrollY;
      quiet = 0;
    } else quiet += passed;
    // Left alone for a while, the world idles at half the frame rate to save the battery.
    if (quiet > 15 && passed < 0.03 && !stale) return;
    if (last && quiet < 15 && !fixed && passed < 0.25 && pace.frame(passed)) stale = true;
    last = now;
    time += dt;
    frame(dt);
  }

  // Without the world the page is a page like any other.
  let broken: unknown;
  const fail = (why: unknown, again = false) => {
    if (broken) return;
    broken = why;
    cancelAnimationFrame(raf);
    drop();
    listening = false;
    heard?.play(false);
    gone(why, again);
  };
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    try {
      turn(now);
    } catch (why) {
      fail(why);
    }
  };
  const wake = () => {
    cancelAnimationFrame(raf);
    last = quiet = 0;
    if (!document.hidden && !broken) raf = requestAnimationFrame(tick);
  };
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    fail(Error("The WebGL context is lost"), true);
  });

  if (query.has("stats")) stats(engine);
  if (frozen) {
    // For inspection: moves the clock on by hand and draws the last frame, unless nobody looks.
    const step = (dt: number, n = 1, draw = true) => {
      for (let i = 1; i <= n; i++) {
        time += dt;
        frame(dt, i < n || !draw);
      }
    };
    Object.assign(window, { world: { engine, robot, api: scene.api, play: step } });
  }
  // A place that can do without whatever it waits for says so. One that cannot takes the world with it.
  const finish = function* (stage: Scene): Job {
    try {
      while (!check(stage)) yield true;
    } catch (why) {
      fail(why);
    }
  };
  spare(finish(scene.list[0]));
  // The rest of the way is built as soon as there is ground to build on, one place after another.
  const landing = unpacking.then(async (data) => {
    if (broken) return;
    engine.land.fill(data);
    for (const stage of scene.descend()) {
      spare(finish(stage));
      if (!frozen) await breathe();
      if (broken) return;
    }
    landed = true;
    layout();
    due = true;
  });
  if (!frozen) setTimeout(() => (landed && ready) || fail(Error("The world takes too long")), PATIENCE * 1000);
  if (frozen || scrollY > locate(scene.list[0].to)) await landing;
  else landing.catch(fail);
  // Broken stone for the ground: worth having, not worth waiting for.
  const paved = stone.then((tile) => {
    engine.land.pave(tile);
    due = true;
  }, console.warn);
  if (frozen) await paved;
  if (frozen) await settle();
  // Everything compiles in parallel; draw as soon as the place the reader starts from is there.
  const { eye } = rail.at(s).view,
    here = scene.list.filter((l) => s >= locate(l.from) && s <= locate(l.to));
  for (;;) {
    if (broken) throw broken;
    // The summit is asked wherever he starts: if it cannot be built, that is better known now.
    check(scene.list[0]);
    if (engine.ready(eye[1] > DECK ? null : eye) && here.map(check).every(Boolean)) break;
    await new Promise((next) => setTimeout(next, 20));
  }
  cancelAnimationFrame(raf);
  pace.idle(idle);
  if (still.matches) arrange(60);
  else if (s === 0) arrange(45); // Match the summit poster, including the wind in the scarf.
  else frame(1 / 60);
  ready = true;
  document.addEventListener("visibilitychange", wake);
  wake();
  spareTime();
  // Anything the page asks for is worth a fresh picture, even in a world at rest.
  const stir =
    <A extends unknown[]>(run: (...args: A) => void) =>
    (...args: A) => {
      due = true;
      quiet = 0;
      run(...args);
    };
  const { api } = scene;
  return {
    experiment: stir(api.experiment),
    hover: stir(api.hover),
    screen: stir(api.screen),
    // The show goes on by itself, which is no reason to stay awake: a hand on the list wakes the world anyway.
    film(slide) {
      due = true;
      api.film(slide);
    },
    tent: stir(api.tent),
    poke: stir(api.poke),
    direct(position, seconds) {
      if (position === directed && flight === seconds) return;
      // The link's default action updates scrollY after the dialog closes.
      // Read the destination on the next frame, before applying any damping.
      if (position === null) first = true;
      flight = seconds;
      directed = position;
      due = true;
      quiet = 0;
    },
    photo() {
      // The browser discards the buffer after compositing. Redraw the exact pose,
      // including its reflections, without advancing any of the simulations.
      const scale = min(2, 2160 / max(canvas.clientWidth, canvas.clientHeight));
      engine.resize(Math.round(canvas.clientWidth * scale), Math.round(canvas.clientHeight * scale));
      stale = true;
      engine.render(lastView, time);
      return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
    },
    sound,
  };
}
