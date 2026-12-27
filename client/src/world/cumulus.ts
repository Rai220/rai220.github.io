import type { Puff } from "./clouds";
import { polar, random, type V3 } from "./math";
import { DECK } from "./places";

/** Fair-weather cumulus over the valley: flat feet, towers above, smaller and closer together towards the horizon. */
export function heaps(): Puff[] {
  const rnd = random(1207),
    puffs: Puff[] = [];
  const heap = (azimuth: number, distance: number, base: number, width: number, height: number) => {
    const [x, , z] = polar(azimuth, 0),
      put = (side: number, up: number, near: number, w: number, h: number, kind: number) => {
        const d = distance - near;
        puffs.push({
          at: [-150 + x * d - z * side * width, base + up * height, -190 + z * d + x * side * width],
          width: w * width, height: h * height, kind, flip: rnd() < 0.5,
        });
      };
    // A tower, a shoulder on either side, a long back, then small lobes along the foot.
    put((rnd() - 0.5) * 0.16, 0, 0, 0.62, 1, 1);
    put(-0.2 - rnd() * 0.08, 0, 20, 0.6, 0.62 + rnd() * 0.14, 0);
    put(0.22 + rnd() * 0.08, 0, 30, 0.58, 0.5 + rnd() * 0.16, 0);
    put((rnd() - 0.5) * 0.2, -0.02, 40, 0.9, 0.36, 3);
    for (let i = 0; i < 4; i++) put((i - 1.5) * 0.26 + (rnd() - 0.5) * 0.12, -0.03, 50 + i, 0.32 + rnd() * 0.14, 0.24 + rnd() * 0.12, i & 1 ? 4 : 2);
  };
  heap(25, 2700, 300, 1150, 420);
  heap(2, 3300, 330, 820, 250);
  heap(-19, 2500, 420, 760, 270);
  heap(52, 2300, 380, 900, 330);
  heap(13, 5200, 350, 1000, 250);
  heap(35, 5600, 360, 1300, 330);
  heap(-8, 5800, 360, 1200, 260);
  return puffs;
}

/** The belly of the cloud the camera falls out of: billows that hang upside down and slide away like a curtain. */
export function belly(): Puff[] {
  const rnd = random(88),
    n = 64;
  return Array.from({ length: n }, (_, i) => {
    const d = 60 + 420 * (i / n) ** 1.5,
      [x, , z] = polar(-30 + 96 * rnd(), 0),
      width = (30 + 46 * rnd()) * (0.5 + d / 170);
    return {
      at: [-164 + x * d, DECK + 5 + width * 0.04, -174 + z * d] as V3,
      width, height: -width * (0.2 + 0.16 * rnd()) - 4, kind: [0, 4, 2, 0, 1][i % 5], flip: rnd() < 0.5, drift: 0.05,
    };
  });
}
