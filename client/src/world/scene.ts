import type { Slide } from "./cinema/film";
import type { Engine, View } from "./engine";
import { PI, type V3 } from "./math";
import { before } from "./places";
import type { Anchor, Knot } from "./rail";
import type { Robot } from "./robot";
import type { Sound } from "./sound";
import { towards } from "./rail";

/** What the page can tell the world. */
export interface World {
  /** Paper experiment: kind of errors, model size 0..3, share of the correct answer in per cent. */
  experiment(errors: "random" | "coherent", size: number, share: number): void;
  /** Index of the project the reader points at. */
  hover(project: number): void;
  /** A row of the lists beside the wall, by the name of its sign. An empty one means none. */
  screen(title: string, sign: string): void;
  /** What the cinema shows. */
  film(slide: Slide): void;
  /** One of the four ways of working together, in page order. */
  tent(format: number): void;
  /** A click on the picture, in clip space (-1..1). `engine.project` tells what was hit. */
  poke(x: number, y: number): void;
  /** Resolves once the sound is on its way; rejects when it cannot be loaded. Call it inside a click. */
  sound(on: boolean): Promise<void>;
  /** Follow the film's position on the same rail, or return to the reader. */
  direct(position: number | null, seconds?: number): void;
  /** Render the current view without the interface for a local download. */
  photo(): Promise<Blob | null>;
}

/** What scenes answer to; the rest is up to the loop. */
export type Api = Omit<World, "sound" | "direct" | "photo">;

/** Everything a scene may need to know about the current frame. */
export interface Now {
  /** Seconds since the world appeared, and since the last frame. */
  time: number;
  /** Time on the film's timeline. The sunrise can be replayed and scrubbed. */
  flight?: number;
  dt: number;
  view: View;
  /** Pointer in -1..1, eased. Stays at 0 on touch screens. */
  pointer: [number, number];
  /** Where the pointer really is. */
  aim: [number, number];
  /** Width / height of the window. */
  ratio: number;
  /** Progress of the reader through a part of the page: 0 when `a` passes mid-screen, 1 at `b`. */
  through(a: Anchor, b: Anchor): number;
  /** The one wanderer. The scene that has him poses him every frame. */
  robot: Robot;
  engine: Engine;
  /** Only there while the visitor listens: `now.sound?.knock(0.5, engine.project(place)[0])`. */
  sound?: Sound;
  /** The visitor asked for less motion. */
  still: boolean;
}

/** One place on the climb. Its things are drawn only while the reader is between `from` and `to`. */
export interface Scene {
  from: Anchor;
  to: Anchor;
  /** Camera positions for this part of the page. Evaluated again whenever the window changes. */
  knots(ratio: number): Knot[];
  update(now: Now): void;
  /** Takes over the camera, for shots that follow something moving. Runs before `update`. */
  camera?(now: Now): View;
  enter?(): void;
  leave?(): void;
  layout?(ratio: number): void;
  ready?(): boolean;
  api?: Partial<Api>;
}
export interface Kit {
  engine: Engine;
  english: boolean;
}

/**
 * The picture keeps the size it has with the address bar of a phone out of the way; the words keep to what is
 * left when it is there. `stage` is the height of the picture in CSS pixels, `fold` the share that is always seen.
 */
export const stage = () => document.querySelector("#world")!.clientHeight || innerHeight;
export const fold = () => Math.min(1, document.querySelector(".hero")!.clientHeight / stage());
/** Upright windows get their own framing: picture above, words below. */
export const isTall = (ratio: number) => ratio < 0.85;
/** He leaves the salt while the valley path is still half a kilometre away. */
export const LEAVES: [Anchor, Anchor] = [["#edge", 0.099], ["#edge", 0.1]];
/** The gaps between the lists give the camera time to cross the next ridge. */
export const TO_FILM: [Anchor, Anchor] = [["#services .copy", 1], ["#best .copy", 0]],
  TO_WALL: [Anchor, Anchor] = [["#best .copy", 1], ["#media .copy", 0]];
/** A knot a fraction of the way across a gap, independent of the length of either list. */
export function crossing([a, b]: [Anchor, Anchor]) {
  const start = document.querySelector(a[0])!.getBoundingClientRect(),
    end = document.querySelector(b[0])!.getBoundingClientRect(),
    distance = end.top + end.height * b[1] - start.top - start.height * a[1];
  return (t: number): Anchor => [a[0], a[1] + (t * distance) / start.height];
}
/** The dune hides the projector from the camp. The screen in turn hides the wall. */
export function host({ view: { eye } }: Now): "wall" | "cinema" | "camp" {
  if (eye[2] < -1519) return "camp";
  return before(eye) > 10 ? "cinema" : "wall";
}
/** Between phone and desktop, widen the lens rather than crop the subject. */
export const lens = (fov: number, ratio: number) =>
  isTall(ratio)
    ? fov
    : (2 * Math.atan(Math.tan((fov * PI) / 360) * Math.max(1, 1.5 / ratio)) * 180) / PI;
/** Position plus the angles that look at a target. `near` picks the closest full turn of the yaw. */
export const look = (eye: V3, target: V3, near = 0) => ({ eye, ...towards(eye, target, near) });
