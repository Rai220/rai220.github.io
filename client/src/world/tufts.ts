import type { Cast, Model } from "./cast";
import { cos, mat4, random, rgb, sin, TAU, type V3 } from "./math";
import { Shape } from "./shape";

/** Dry desert grass, drawn as one mesh. Three groups of tufts bow to the wind in turn. */
export class Tufts {
  private model: Model | null = null;
  private base: number;
  private m = mat4();
  constructor(
    private cast: Cast,
    /** Height of the ground, where the blades are rooted. */
    private level: number,
  ) {
    this.base = cast.reserve(3);
  }
  /** Makes the mesh, a few tufts per bite. */
  *build(spots: V3[]) {
    const s = new Shape(),
      rnd = random(733);
    for (const [n, [x, y, z]] of spots.entries()) {
      s.on(n % 3);
      const size = 0.7 + rnd() * 0.6;
      for (let k = 0; k < 11; k++) {
        const a = rnd() * TAU,
          lean = 0.06 + rnd() * 0.2,
          high = (0.2 + rnd() * 0.24) * size,
          w = 0.012 * size,
          c = cos(a), d = sin(a),
          foot: V3 = [x + c * 0.03, y - 0.02, z + d * 0.03],
          mid: V3 = [x + c * (0.03 + lean * 0.35), y + high * 0.62, z + d * (0.03 + lean * 0.35)],
          tip: V3 = [x + c * (0.03 + lean), y + high, z + d * (0.03 + lean)],
          l: V3 = [foot[0] - d * w, foot[1], foot[2] + c * w], r: V3 = [foot[0] + d * w, foot[1], foot[2] - c * w],
          ml: V3 = [mid[0] - d * w * 0.8, mid[1], mid[2] + c * w * 0.8], mr: V3 = [mid[0] + d * w * 0.8, mid[1], mid[2] - c * w * 0.8];
        // Cloth-like gloss lets the evening sun shine through the blades.
        s.use({ color: rgb(k % 3 ? "#c9b06a" : "#a89a58"), gloss: 0.03 });
        s.mesh([l, r, ml, mr, tip], [0, 1, 2, 2, 1, 3, 2, 3, 4]).mesh([l, r, ml, mr, tip], [0, 2, 1, 2, 3, 1, 2, 4, 3]);
      }
      if (n % 30 === 29) yield;
    }
    this.model = this.cast.add(s, 1);
    this.model.actors.set([this.base, 0, 1, 0]);
    this.model.live = 0;
  }
  /** Shows them or not. Blades stay rooted: the whole field is sheared around the level of the ground. */
  sway(time: number, shown: boolean) {
    if (!this.model) return;
    this.model.live = shown ? 1 : 0;
    if (!shown) return;
    for (let k = 0; k < 3; k++) {
      const x = 0.06 * sin(time * 2.1 + k * 2) + 0.03 * sin(time * 5.3 + k), z = -0.16 + 0.09 * sin(time * 1.7 + k * 1.3) + 0.04 * sin(time * 6.1 + k * 2);
      this.m[4] = x;
      this.m[6] = z;
      this.m[12] = -x * this.level;
      this.m[14] = -z * this.level;
      this.cast.set(this.base + k, this.m);
    }
  }
}
