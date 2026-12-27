import type { Api, Kit, Scene } from "./scene";
import { camp } from "./scenes/camp";
import { cinema } from "./scenes/cinema";
import { dunes } from "./scenes/dunes";
import { flat } from "./scenes/flat";
import { lake } from "./scenes/lake";
import { monument } from "./scenes/monument";
import { summit } from "./scenes/summit";
import { valley } from "./scenes/valley";

/** From the waterline to the crag above the clouds. */
export function route(kit: Kit) {
  kit.engine.showLetters = false;
  const list: Scene[] = [],
    /** What the page has set for good. Places that are built later have to hear it too. */
    set: Partial<{ [K in keyof Api]: Parameters<Api[K]> }> = {},
    tell =
      <K extends keyof Api>(key: K) =>
      (...args: Parameters<Api[K]>) => {
        if (key === "experiment" || key === "film") set[key] = args as never;
        list.forEach((s) => (s.api?.[key] as ((...a: Parameters<Api[K]>) => void) | undefined)?.(...args));
      };
  const api: Api = {
    experiment: tell("experiment"),
    hover: tell("hover"),
    screen: tell("screen"),
    film: tell("film"),
    tent: tell("tent"),
    poke: tell("poke"),
  };
  return {
    list,
    api,
    /** Prepare the distant screen and camp before drawing the pier and its reflection. */
    *climb() {
      for (const make of [monument, cinema, camp, lake, dunes, flat, valley, summit]) {
        const place = make(kit);
        if (set.experiment) place.api?.experiment?.(...set.experiment);
        if (set.film) place.api?.film?.(...set.film);
        list.push(place);
        yield place;
      }
    },
    knots: (ratio: number) => list.flatMap((s) => s.knots(ratio)),
    layout: (ratio: number) => list.forEach((s) => s.layout?.(ratio)),
  };
}
