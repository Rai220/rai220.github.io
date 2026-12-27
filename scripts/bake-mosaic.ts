// Lays the mosaic of the stele: npx tsx scripts/bake-mosaic.ts [preview.json]
// The drawing is in scripts/mosaic/cartoon.ts, the setting of tiles in scripts/mosaic/tessera.ts.
// Output: client/src/world/mosaic.bin with corners and colour of every tile, the relief of the
// concrete under them and how much of the floodlight reaches each point of it.
import { writeFileSync } from "node:fs";
import { Decoder } from "../client/src/world/codec";
import { MAP, transfer, UNIT, type Bits, type Plan } from "../client/src/world/mosaic-format";
import { beam, crown, FLOODS, FRIEZE, PANEL, SMALTS, within, type Smalt } from "../client/src/world/wall";
import { cartoon, SWELL } from "./mosaic/cartoon";
import { blur, centre, layout, random } from "./mosaic/tessera";

const { floor, hypot, max, min, pow, round } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));

const SCALE = 60,
  STEP = SCALE * MAP.cell,
  W = MAP.w * STEP,
  H = MAP.h * STEP,
  board = { x0: MAP.left, y0: MAP.foot, scale: SCALE, w: W, h: H };
const { regions, shapes } = cartoon(),
  L = layout(board, regions, shapes, (u, v) => within(PANEL, u, v) || within(FRIEZE, u, v) || (v >= PANEL.v1 && crown(u, v)));

// Relief: every region has its height and a rounded edge, whole bodies bulge out of the wall.
const round_ = (x: number) => 1 - pow(1 - clamp(x), 2.3),
  high = new Float32Array(W * H);
for (let p = 0; p < W * H; p++) {
  const r = regions[L.label[p]];
  if (!r) continue;
  const [height, reach] = SWELL[r.group] ?? [0, 1];
  high[p] = r.base + r.bevel * round_(L.toRegion[p] / SCALE / r.width) + height * round_(L.toGroup[p] / SCALE / reach);
}
const soft = blur(high, W, H, 4),
  relief = new Int16Array(MAP.w * MAP.h);
for (let j = 0; j < MAP.h; j++)
  for (let i = 0; i < MAP.w; i++) {
    let s = 0;
    for (let y = 0; y < STEP; y++) for (let x = 0; x < STEP; x++) s += soft[(j * STEP + y) * W + i * STEP + x];
    relief[j * MAP.w + i] = round((s / STEP / STEP) * 100);
  }

// Light: march from every point towards each lamp and see what the relief hides.
const bed = Float32Array.from(relief, (v) => v / 100),
  wide = blur(bed, MAP.w, MAP.h, 4),
  light = new Uint8Array(bed.length);
const bedAt = (u: number, v: number) => {
  const x = clamp((u - MAP.left) / MAP.cell - 0.5, 0, MAP.w - 1.01),
    y = clamp((v - MAP.foot) / MAP.cell - 0.5, 0, MAP.h - 1.01),
    i = floor(x),
    j = floor(y),
    a = x - i,
    b = y - j,
    p = j * MAP.w + i;
  return (bed[p] * (1 - a) + bed[p + 1] * a) * (1 - b) + (bed[p + MAP.w] * (1 - a) + bed[p + MAP.w + 1] * a) * b;
};
for (let j = 0, p = 0; j < MAP.h; j++)
  for (let i = 0; i < MAP.w; i++, p++) {
    const u = MAP.left + (i + 0.5) * MAP.cell,
      v = MAP.foot + (j + 0.5) * MAP.cell,
      w = bed[p] + 0.05;
    let all = 0,
      seen = 0;
    for (const [fu, fv, fw] of FLOODS) {
      const d = [fu - u, fv - v, fw - w],
        far = hypot(...d),
        power = beam([u, v, w], [fu, fv, fw]);
      let open = 1;
      for (let t = 0.12; t < 4 && open > 0; t *= 1.22) open = min(open, 0.5 + (w + (d[2] / far) * t - bedAt(u + (d[0] / far) * t, v + (d[1] / far) * t)) / (0.16 * t + 0.03));
      all += power;
      seen += power * clamp(open);
    }
    const shelter = clamp(1 - 1.5 * max(0, wide[p] - bed[p]), 0.3);
    light[p] = round((0.15 + (0.85 * seen) / all) * shelter * 15);
  }

// Smalt: the tone picks a glass, chance blurs the choice and drops in a few gold ones.
const rnd = random(77),
  chips = L.tiles.filter((t) => t.kind === 3),
  cell = (t: { c: number[] }) => {
    const [x, y] = centre(t.c).map((v) => floor(v / 40));
    return y * 100 + (y & 1 ? 99 - x : x);
  },
  // Loose chips are sorted along a zigzag: near neighbours cost less.
  tiles = [...L.tiles.filter((t) => t.kind !== 3), ...chips.sort((a, b) => cell(a) - cell(b))],
  corners = new Int16Array(tiles.length * 8),
  smalt = new Uint8Array(tiles.length);
tiles.forEach((t, i) => {
  const r = regions[t.region]!,
    [x, y] = centre(t.c),
    tone = r.tone((x + 0.5) / SCALE + MAP.left, (y + 0.5) / SCALE + MAP.foot),
    pick = floor(tone * r.pal.length + (rnd() - 0.5) * r.spread);
  let name: Smalt = r.pal[clamp(pick, 0, r.pal.length - 1)];
  if (rnd() < r.gold) {
    const q = rnd();
    name = q < 0.62 ? "gilt" : q < 0.8 ? "rose" : q < 0.94 ? "pale" : "bronze";
  }
  if (r.outline && t.kind === 1 && t.row === 0) name = r.outline;
  smalt[i] = SMALTS.indexOf(name);
  t.c.forEach((v, k) => (corners[i * 8 + k] = round(((v + 0.5) / SCALE) * UNIT)));
});

/** Adaptive binary range coder, the other half of `Decoder`. */
class Encoder implements Bits {
  private low = 0;
  private range = 0xffffffff;
  private cache = 0;
  private size = 1;
  private out: number[] = [];
  private shift() {
    if (this.low < 0xff000000 || this.low > 0xffffffff) {
      const carry = this.low > 0xffffffff ? 1 : 0;
      let c = this.cache;
      do {
        this.out.push((c + carry) & 255);
        c = 255;
      } while (--this.size);
      this.cache = floor(this.low / 0x1000000) & 255;
    }
    this.size++;
    this.low = (this.low % 0x1000000) * 256;
  }
  bit(p: Uint16Array, i: number, v: number) {
    const bound = Math.imul(this.range >>> 12, p[i]) >>> 0;
    if (v) {
      this.low += bound;
      this.range = (this.range - bound) >>> 0;
      p[i] -= p[i] >> 5;
    } else {
      this.range = bound;
      p[i] += (4096 - p[i]) >> 5;
    }
    while (this.range < 0x1000000) {
      this.range = (this.range << 8) >>> 0;
      this.shift();
    }
    return v;
  }
  end() {
    for (let i = 0; i < 5; i++) this.shift();
    return Uint8Array.from(this.out.slice(1));
  }
}
const encoder = new Encoder(),
  mosaic: Plan = { corners, smalt, relief, light };
transfer(encoder, mosaic);
const bytes = encoder.end(),
  back = transfer(new Decoder(bytes));
for (const key of ["corners", "smalt", "relief", "light"] as const)
  if (back[key].length !== mosaic[key].length || back[key].some((v, i) => v !== mosaic[key][i])) throw Error("The decoder disagrees about " + key);
writeFileSync("client/src/world/mosaic.bin", bytes);
console.log(`mosaic.bin ${bytes.length} bytes, ${tiles.length} tiles, relief up to ${max(...relief) / 100} m`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ corners: [...corners], smalt: [...smalt], relief: [...relief], light: [...light] }));
