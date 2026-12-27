// The cartoon: the drawing under the mosaic. Every shape is a region with its own tile size,
// smalt, relief and guide for the rows. Soviet space age, one robot, no saints.
import { flame, FRIEZE, PANEL, SUN, type Smalt } from "../../client/src/world/wall";
import letters from "./letters.json";
import { band, curve, ellipse, offset, type Path, type Point, type Region, type Shape } from "./tessera";

const { abs, cos, exp, hypot, PI, sin } = Math;
const D = PI / 180;

export interface Area extends Region {
  /** Colours from dark to light; `tone` (0..1) picks one, `spread` blurs the choice. */
  pal: Smalt[];
  tone: (u: number, v: number) => number;
  spread: number;
  /** Share of gold tiles. */
  gold: number;
  /** Random lean of a tile, degrees. */
  tilt: number;
  /** Relief in metres: height of the region, and a bevel that reaches full height at `width`. */
  base: number;
  bevel: number;
  width: number;
  /** Colour of the first row along the border, and of tiles that touch a letter. */
  outline?: Smalt;
}

export function cartoon() {
  const regions: (Area | null)[] = [null],
    shapes: Shape[] = [];
  const add = (o: Partial<Area> & Pick<Area, "group" | "name" | "h" | "pal">) =>
    regions.push({ tone: () => 0.5, spread: 1, gold: 0, tilt: 4.5, base: 0, bevel: 0, width: 0.4, ...o }) - 1;
  const area = (o: Parameters<typeof add>[0], ...contours: Path[]) => shapes.push({ id: add(o), contours });
  const line = (o: Parameters<typeof add>[0], path: Path, closed = false) => shapes.push({ id: add({ line: true, ...o }), line: path, closed });
  const spin = (r: number, a: number): [number, number] => [SUN.u + r * cos(a), SUN.v + r * sin(a)];
  const fromSun = (u: number, v: number) => hypot(u - SUN.u, v - SUN.v);

  /* Sky: rays from the sun. */
  const SKY: { pal: Smalt[]; base: number }[] = [
    { pal: ["night", "night", "navy", "navy", "ultra", "cobalt"], base: 0.3 },
    { pal: ["navy", "ultra", "ultra", "cobalt", "azure", "sky", "ice"], base: 0.4 },
    { pal: ["night", "petrol", "petrol", "teal", "turq", "mint", "foam"], base: 0.38 },
  ];
  for (let a = 4, k = 0; a < 364; k++) {
    const width = [9.4, 5.6, 8.6, 4.2][k % 4],
      b = Math.min(364, a + width),
      { pal, base } = SKY[[0, 1, 0, 2][k % 4]];
    area(
      {
        group: "sky", name: "ray", h: 0.232, pal, gold: k % 4 === 1 ? 0.03 : 0.012, spread: 1.5, tilt: 5,
        polar: [SUN.u, SUN.v], shared: true, courses: (u, v) => (fromSun(u, v) < SUN.r * 1.24 + 0.5 ? 1 : 2),
        tone: (u, v) => base + 0.5 * exp(-(fromSun(u, v) - SUN.r) / 3.4) - 0.005 * fromSun(u, v), bevel: 0.05, width: 0.6,
      },
      [SUN.u, SUN.v, ...[a, (a + b) / 2, b].flatMap((q) => spin(40, q * D))],
    );
    a = b;
  }
  /* Orbits, one with a planet on it. */
  for (const r of [6.35, 8.6, 12.4]) line({ group: "sky", name: "orbit", h: 0.19, pal: ["gilt"], gold: 1, tilt: 6, len: 1.25, base: 0.03 }, ellipse(SUN.u, SUN.v, r), true);
  const planet = spin(6.35, -70 * D);
  area(
    { group: "planet", name: "planet", h: 0.16, pal: ["petrol", "teal", "turq", "mint", "foam"], tone: (u, v) => 0.5 + 0.5 * ((planet[0] - u) * 0.8 + (v - planet[1]) * 0.5) / 0.62, bevel: 0.24, width: 0.55, base: 0.05 },
    ellipse(...planet, 0.64),
  );

  /* The slope: a loss curve with a ball on its way down. Its bands are whole rows deep. */
  const slope = (u: number) => PANEL.v0 - 0.35 + 4.9 * exp(-(u - PANEL.u0) / 3.9),
    crest = Array.from({ length: 80 }, (_, i) => PANEL.u0 - 1.5 + i * 0.25).flatMap((u) => [u, slope(u)]);
  const LAND: [number, Smalt[], number][] = [
    [0, ["azure", "sky", "ice", "ice", "ivory"], 0.6],
    [0.8, ["cobalt", "azure", "azure", "sky"], 0.5],
    [1.6, ["ultra", "cobalt", "cobalt", "azure"], 0.5],
    [2.6, ["navy", "ultra", "ultra", "cobalt"], 0.45],
  ];
  LAND.forEach(([d, pal, tone], i) =>
    area(
      { group: "land", name: "slope", h: 0.2, pal, tone: (u) => tone + 0.028 * (u + 6), gold: 0.012, along: crest, rows: [0], base: 0.1 + i * 0.05, bevel: 0.06, width: 0.3 },
      [...offset(crest, -d), 12, PANEL.v0 - 6, PANEL.u0 - 8, PANEL.v0 - 6],
    ),
  );
  line({ group: "land", name: "descent", h: 0.17, pal: ["gilt"], gold: 1, tilt: 6, len: 1.2, base: 0.16 }, offset(crest, 0.06));
  const at = -8.15,
    ball = [at + 0.36, slope(at) + 0.52] as const;
  area({ group: "ball", name: "ball", h: 0.15, pal: ["crimson", "cinnabar", "vermil", "orange", "amber"], tone: (u, v) => 0.5 + (v - ball[1] - (u - ball[0]) * 0.4) * 0.7, base: 0.2, bevel: 0.22, width: 0.45 }, ellipse(...ball, 0.56));

  /* Stars. */
  for (const [u, v, r] of [[9.15, 13.1, 0.66], [8.75, 5.75, 0.42], [-9.75, 13.8, 0.44]])
    area(
      { group: "star", name: "star", h: 0.15, pal: ["ivory", "white", "lemon"], gold: 0.35, tilt: 7, base: 0.12, bevel: 0.06, width: 0.2 },
      Array.from({ length: 8 }, (_, i) => {
        const a = (i * 45 + 90) * D,
          k = i % 2 ? r * 0.32 : i % 4 ? r * 0.8 : r * 1.2;
        return [u + k * cos(a), v + k * sin(a)];
      }).flat(),
    );

  /* The sun. */
  const ring = (r: number, inner: number, o: Omit<Parameters<typeof add>[0], "group" | "h">) =>
    area({ group: "sun", h: 0.18, polar: [SUN.u, SUN.v], rows: [SUN.r * inner, SUN.r * r], tilt: 5, spread: 1.1, bevel: 0.035, width: 0.2, ...o }, ellipse(SUN.u, SUN.v, SUN.r * r));
  for (let k = 0; k < SUN.flames; k++) {
    const mid = ((k + 0.5) / SUN.flames) * 2 * PI,
      half = (PI / SUN.flames) * 0.86,
      long = k % 2 === 0;
    area(
      { group: "sun", name: "flame", h: 0.168, pal: long ? ["orange", "amber", "yellow"] : ["crimson", "vermil"], gold: long ? 0.8 : 0.04, tilt: 6, base: 0.06, bevel: 0.05, width: 0.3 },
      [...spin(SUN.r - 0.12, mid - half), ...spin(flame(mid), mid), ...spin(SUN.r - 0.12, mid + half)],
    );
  }
  const between = (a: number, b: number) => (u: number, v: number) => (fromSun(u, v) / SUN.r - a) / (b - a);
  ring(1, 0.955, { name: "rim", pal: ["gilt"], gold: 1, base: 0.16 });
  ring(0.955, 0.872, { name: "dark", pal: ["maroon", "crimson"], base: 0.08 });
  ring(0.872, 0.665, { name: "red", pal: ["vermil", "vermil", "cinnabar", "cinnabar", "crimson"], tone: between(0.665, 0.872), base: 0.1, gold: 0.02 });
  ring(0.665, 0.624, { name: "gold", pal: ["gilt"], gold: 1, base: 0.16 });
  ring(0.624, 0.415, { name: "orange", pal: ["amber", "orange", "orange", "vermil", "vermil"], tone: between(0.415, 0.624), base: 0.13, gold: 0.04 });
  ring(0.415, 0.23, { name: "yellow", pal: ["lemon", "yellow", "yellow", "amber", "orange"], tone: between(0.23, 0.415), base: 0.16, gold: 0.12 });
  ring(0.23, 0.095, { name: "core", pal: ["yellow", "amber"], gold: 1, base: 0.21, bevel: 0.1, width: 0.6 });
  ring(0.095, 0, { name: "eye", pal: ["white", "lemon"], tone: () => 0.4, base: 0.27 });

  /* The figure is drawn facing right in its own units and set into the wall looking at the sun. */
  const head = { u: 3.15, v: 9.75, s: 1.5, turn: 0.1 },
    c = cos(head.turn) * head.s,
    k = sin(head.turn) * head.s;
  const place = (p: Path) => p.map((_, i) => (i & 1 ? head.v + p[i - 1] * k + p[i] * c : head.u - p[i] * c + p[i + 1] * k));
  const own = (f: (x: number, y: number) => number) => (u: number, v: number) => {
    const X = head.u - u,
      Y = v - head.v,
      q = head.s * head.s;
    return f((X * c + Y * k) / q, (Y * c - X * k) / q);
  };
  type Part = Omit<Partial<Area>, "tone"> & { name: string; tone?: (x: number, y: number) => number };
  const flat = (p: Path | Point[], closed = true) => (typeof p[0] === "number" ? (p as Path) : curve(p as Point[], closed, 0.03));
  const part = ({ tone = () => 0.5, ...o }: Part, ...ps: (Path | Point[])[]) =>
    area({ group: "robot", h: 0.146, tilt: 4.5, spread: 1.1, base: 0.18, bevel: 0.05, width: 0.45, pal: ["ink"], ...o, tone: own(tone) }, ...ps.map((p) => place(flat(p))));
  const stroke = ({ tone = () => 0.5, ...o }: Part, p: Path | Point[]) =>
    line({ group: "robot", h: 0.14, tilt: 4, len: 1.3, base: 0.24, pal: ["ink"], ...o, tone: own(tone) }, place(flat(p, false)));
  const INK: Part = { name: "ink", h: 0.112, pal: ["ink", "night"] },
    GILT: Part = { name: "gilt", h: 0.135, pal: ["gilt"], gold: 1, tilt: 5, base: 0.26 },
    STEEL: Smalt[] = ["slate", "steel", "ice", "ice", "ivory", "white"];

  // Pressure suit.
  const suit = (o: Part, p: Point[]) => part({ group: "suit", h: 0.186, gold: 0.008, spread: 1.25, base: 0.1, bevel: 0.1, width: 0.7, ...o }, p);
  suit({ name: "back", pal: ["maroon", "crimson", "crimson", "cinnabar"], tone: (x, y) => 0.75 + 0.13 * (x + 2.4) + 0.1 * (y + 4) }, [[-2.2, -3.2, 1], [-3.7, -3.28], [-4.9, -3.75], [-5.7, -4.6], [-6.4, -9, 1], [-1.3, -9, 1], [-1.7, -3.9, 1]]);
  suit({ name: "chest", pal: ["maroon", "crimson", "cinnabar", "cinnabar", "vermil"], tone: (x, y) => 0.55 + 0.1 * (x - 0.5) + 0.12 * (y + 4.2) }, [[-1.7, -3.9, 1], [-0.2, -4.1], [0.5, -3.75, 1], [1.9, -3.82], [2.95, -4.3], [3.65, -5.1], [4.3, -9, 1], [-1.3, -9, 1]]);
  suit({ name: "yoke", pal: ["navy", "ultra", "cobalt", "azure"], tone: (x) => 0.5 + 0.12 * (x + 0.8), base: 0.14 }, [[-2.2, -3.2, 1], [-2.95, -3.22], [-3.5, -3.3, 1], [-2.9, -4.02], [-1.75, -4.44], [-0.5, -4.56], [0.7, -4.36], [1.75, -3.82, 1], [1.2, -3.72], [0.5, -3.75, 1], [-0.2, -4.1], [-1.7, -3.9]]);
  stroke({ ...GILT, group: "suit", base: 0.15 }, [[-3.5, -3.3], [-2.9, -4.02], [-1.75, -4.44], [-0.5, -4.56], [0.7, -4.36], [1.75, -3.82]]);

  // Neck: an enamel ring with red locks, steel bellows standing inside it.
  const [cx, cy, lean] = [-0.93, -3.62, -0.07];
  part({ name: "collar", group: "collar", h: 0.152, pal: STEEL, tone: (x) => 0.62 + 0.24 * (x - cx), base: 0.26, bevel: 0.08, width: 0.22 }, ellipse(cx, cy, 1.7, 0.56, lean), ellipse(cx, cy + 0.05, 1.38, 0.29, lean));
  for (const a of [-152, -116, -80, -44]) {
    const corner = (q: number, d: number): Point => {
      const [x, y] = [1.53 * q * cos((a + d) * D), 0.435 * q * sin((a + d) * D)];
      return [cx + x * cos(lean) - y * sin(lean), cy + 0.02 + x * sin(lean) + y * cos(lean), 1];
    };
    part({ name: "lock", group: "collar", h: 0.16, fit: "whole", pal: ["cinnabar", "vermil"], base: 0.3 }, [corner(0.88, -6), corner(1.12, -6), corner(1.12, 6), corner(0.88, 6)]);
  }
  part({ name: "throat", group: "neck", pal: ["ink", "night"], base: 0 }, ellipse(cx, cy + 0.05, 1.38, 0.29, lean));
  const RINGS = 5,
    spine = (f: number) => [-0.42 - 0.51 * f, -1.7 - 2 * f, 0.8 + 0.2 * f],
    edges: [Point[], number][] = [];
  for (let i = 0; i < RINGS; i++) {
    const [ax, ay, aw] = spine(i / RINGS),
      [bx, by, bw] = spine((i + 1) / RINGS),
      low: Point[] = [[bx - bw, by + 0.2, 1], [bx, by - 0.05], [bx + bw, by - 0.05, 1]];
    part(
      { name: "neck", group: "neck", h: 0.142, pal: ["night", "navy", "ultra", "cobalt", "azure", "sky"], tone: (x) => 0.42 + 0.5 * (x - (ax + bx) / 2), base: 0.1, bevel: 0.12, width: 0.28 },
      [[ax - aw, ay + 0.2, 1], [ax, ay - 0.05], [ax + aw, ay - 0.05, 1], low[2], low[1], low[0]],
    );
    if (i < RINGS - 1) edges.push([low, bx]);
  }
  for (const [p, mid] of edges) stroke({ name: "steel", group: "neck", h: 0.128, base: 0.15, pal: STEEL, tone: (x) => 0.52 + 0.42 * (x - mid) }, p);

  // Face.
  const profile: Point[] = [[1, 2.64, 1], [1.62, 2.12], [1.98, 1.46], [2.08, 1.1, 1], [1.86, 0.72, 1], [2.62, -0.42, 1], [2.53, -0.62], [2.1, -0.7, 1], [2.24, -1], [2.06, -1.15, 1], [2.22, -1.34], [2, -1.56], [2.2, -1.86], [2.14, -2.18], [1.74, -2.42], [1.2, -2.5, 1]];
  part({ name: "cheek", pal: ["petrol", "teal", "teal", "turq", "mint"], tone: (x, y) => 0.36 + 0.2 * (x - 0.6) + 0.05 * y }, [...profile, [-0.1, -1.9, 1], [-0.5, 0.2, 1], [0.4, 2.4, 1]]);
  part({ name: "brow", pal: ["turq", "mint", "foam", "foam", "ivory"], tone: (x) => 0.3 + 0.3 * (x - 0.6) }, [[1, 2.64, 1], [1.62, 2.12], [1.98, 1.46], [2.08, 1.1, 1], [0.95, 1.16], [-0.08, 0.92, 1], [0.12, 1.5], [0.5, 2.2]]);
  part({ name: "temple", pal: ["teal", "turq", "turq", "mint"], tone: (x) => 0.4 + 0.3 * x, base: 0.16 }, [[0.12, 1.5, 1], [0.5, 2.2], [1, 2.64, 1], [0.98, 1.9], [0.72, 1.14, 1], [-0.08, 0.92, 1]]);
  part({ name: "socket", h: 0.12, pal: ["ink", "night"], tone: () => 0.4, base: 0.05 }, [[2.04, 1.04, 1], [0.95, 1.08], [-0.12, 0.84, 1], [-0.1, 0.36, 1], [0.6, 0.2], [1.2, 0.16], [1.7, 0.42, 1], [1.86, 0.72, 1]]);
  for (const [x, w] of [[0.14, 0.15], [0.42, 0.1]])
    part({ name: "flare", h: 0.116, pal: ["cobalt", "azure", "sky"], tone: (_, y) => 0.3 + 0.8 * (y - 0.3), base: 0.07 }, [[x, 0.27, 1], [x + w, 0.26, 1], [x + w + 0.26, 0.98, 1], [x + 0.26, 0.97, 1]]);
  part({ name: "nose", pal: ["mint", "foam", "foam", "ivory", "white"], tone: (x, y) => 0.5 + 0.26 * (x - 1.9) + 0.12 * y, base: 0.27 }, [[1.86, 0.72, 1], [2.62, -0.42, 1], [2.53, -0.62], [2.1, -0.7, 1], [1.86, -0.62, 1], [2.06, -0.3], [1.7, 0.42, 1]]);
  part({ name: "nostril", pal: ["petrol", "teal", "turq"], tone: () => 0.45 }, [[1.7, 0.42, 1], [2.06, -0.3], [1.86, -0.62, 1], [1.42, -0.52], [1.26, 0.16, 1]]);
  part({ name: "lip", pal: ["mint", "foam", "ivory"], base: 0.23 }, [[2.1, -0.7, 1], [2.24, -1], [2.06, -1.15, 1], [1.36, -1.18, 1], [1.5, -0.8], [1.86, -0.62, 1]]);
  part({ name: "chin", pal: ["turq", "mint", "foam", "foam", "ivory"], tone: (x, y) => 0.55 + 0.3 * (x - 1.7) + 0.2 * (y + 1.8), base: 0.24 }, [[2.06, -1.15, 1], [2.22, -1.34], [2, -1.56], [2.2, -1.86], [2.14, -2.18], [1.74, -2.42], [1.3, -2.49, 1], [1.12, -1.9], [1.3, -1.19, 1]]);
  stroke({ ...INK, h: 0.1, base: 0.12 }, offset(curve(profile, false, 0.03), 0.035));
  part({ name: "jaw", pal: ["navy", "ultra", "cobalt", "azure", "sky"], tone: (x, y) => 0.45 + 0.24 * (x - 0.2) + 0.1 * (y + 1.4), base: 0.25 }, [[-0.5, -1, 1], [0.1, -0.72], [0.72, -0.9], [1.3, -1.19, 1], [1.12, -1.9], [1.3, -2.49, 1], [0.7, -2.3], [0, -1.95], [-0.42, -1.6, 1]]);
  for (let i = 0; i < 4; i++) stroke({ ...INK, h: 0.105, base: 0.27 }, [[0.3 + i * 0.21, -1.2 - i * 0.02], [0.4 + i * 0.21, -1.64 - i * 0.04]]);
  stroke({ ...INK, base: 0.25 }, [[2.08, -1.15], [1.7, -1.17], [1.26, -1.19]]);
  // Lens.
  const lens = (r: number, o: Part, x = 0) => part({ base: 0.22, ...o }, ellipse(1.16 + x, 0.6 + x, r));
  lens(0.4, { name: "bezel", h: 0.13, pal: ["gilt"], gold: 1 });
  lens(0.3, { name: "iris", h: 0.12, pal: ["crimson", "vermil"], base: 0.17 });
  lens(0.2, { name: "glow", h: 0.13, pal: ["orange", "amber"], base: 0.2 });
  lens(0.1, { name: "pupil", h: 0.15, pal: ["white"], base: 0.24 }, 0.02);

  // Cranial shell: courses run along the crown.
  const outer: Point[] = [[1, 2.64, 1], [0.25, 3], [-0.85, 3.04], [-1.92, 2.52], [-2.62, 1.52], [-2.8, 0.36], [-2.52, -0.74], [-1.98, -1.5], [-1.5, -1.92, 1]],
    front: Point[] = [[-0.42, -1.62, 1], [-0.52, -0.9], [-0.42, 0.1], [-0.1, 1.2], [0.42, 2.1], [1, 2.64, 1]],
    crownLine = curve(outer, false, 0.03),
    frontLine = curve(front, false, 0.03),
    guide = place(crownLine),
    light = (low: number, q: number) => (x: number, y: number) => low + q * (0.17 * x + 0.13 * y);
  const helm = (o: Part, p: Path | Point[]) => part({ h: 0.168, spread: 1.15, base: 0.22, ...o }, p);
  helm({ name: "shell", along: guide, rows: [0.945 * head.s], courses: 1, pal: ["ultra", "azure", "sky", "ice", "ivory", "white", "white"], tone: light(0.72, 1.05) }, curve([...outer, [-0.95, -1.84], ...front.slice(0, -1)], true, 0.03));
  helm({ name: "stripe", along: guide, rows: [0.405 * head.s, 0.855 * head.s], pal: ["maroon", "crimson", "cinnabar", "vermil", "orange"], tone: light(0.62, 0.9), base: 0.24 }, band(crownLine, 0.42, 0.86));
  helm({ name: "edge", along: guide, rows: [0, 0.315 * head.s], pal: ["navy", "cobalt", "azure", "sky", "ice", "ivory"], tone: light(0.5, 0.95), base: 0.17 }, band(crownLine, -0.02, 0.3));
  stroke(GILT, offset(crownLine, 0.9));
  stroke(GILT, offset(crownLine, 0.36));
  stroke({ name: "halo", h: 0.13, pal: ["ice", "ivory", "white"], base: 0.15 }, offset(crownLine, -0.05));
  helm({ name: "crest", h: 0.146, pal: ["gilt"], gold: 1, base: 0.32, bevel: 0.07, width: 0.2 }, band(frontLine, 0, 0.27));
  stroke({ ...INK, base: 0.22 }, offset(frontLine, -0.035));
  stroke({ ...INK, base: 0.25 }, offset(frontLine, 0.31));
  // Whip antennas, swept back like the ones on the first satellite.
  for (const [a, l, m] of [[184, 3.3, 1.86], [200, 3.1, 1.84]]) {
    const [x, y] = [cos(a * D), sin(a * D)],
      on = (d: number): Point => [-1.22 + x * d, 0.02 + y * d];
    stroke({ name: "whip", group: "sky", h: 0.12, len: 1.5, pal: STEEL, tone: () => 0.8, base: 0.1 }, [on(m - 0.1), on((m + l) / 2), on(l)]);
    stroke({ name: "whip", h: 0.12, len: 1.5, pal: STEEL, tone: () => 0.8, base: 0.3 }, [on(0.9), on((0.9 + m) / 2), on(m)]);
    part({ name: "tip", group: "sky", h: 0.15, pal: ["gilt"], gold: 1, base: 0.12 }, ellipse(...(on(l + 0.08).slice(0, 2) as [number, number]), 0.12));
  }
  // Earpiece.
  const ear = (r: number, o: Part) => helm({ h: 0.146, bevel: 0.03, width: 0.2, ...o }, ellipse(-1.22, 0.02, r));
  ear(1, { name: "ear", pal: ["ink", "night", "navy"], tone: () => 0.4, base: 0.3 });
  ear(0.91, { name: "ear", pal: ["gilt"], gold: 1, base: 0.4 });
  ear(0.72, { name: "ear", pal: ["navy", "ultra", "cobalt", "azure"], tone: (x) => 0.5 + 0.35 * (x + 1.22), base: 0.36 });
  ear(0.43, { name: "ear", pal: ["cinnabar", "vermil", "orange"], tone: (x) => 0.55 + 0.5 * (x + 1.22), base: 0.43 });
  ear(0.17, { name: "ear", pal: ["ivory", "white"], tone: () => 0.6, base: 0.48 });
  // Headset: this robot gives talks.
  stroke({ name: "boom", h: 0.142, len: 1.2, pal: STEEL, tone: () => 0.75, base: 0.38 }, [[-0.72, -0.82], [-0.2, -1.66], [0.62, -2.12], [1.5, -2.06], [2.2, -1.72]]);
  part({ name: "mic", group: "mic", h: 0.14, pal: ["ink", "night", "navy", "ultra", "steel"], tone: (x, y) => 0.45 + 0.9 * (x - 2.44) + 1.1 * (y + 1.56), base: 0.5, tilt: 3 }, ellipse(2.44, -1.56, 0.27));

  /* The name of the channel, on crimson, between speed lines. */
  const word = [..."RoboFuture"],
    glyphs = letters as unknown as Record<string, [number, Path[]]>,
    cap = 1.42,
    middle = (FRIEZE.v0 + FRIEZE.v1) / 2,
    width = (word.reduce((s, ch) => s + glyphs[ch][0], 0) / 1000) * cap,
    level = [FRIEZE.u0 - 1, middle, FRIEZE.u1 + 1, middle];
  area(
    { group: "frieze", name: "ground", h: 0.172, pal: ["maroon", "maroon", "crimson", "crimson", "cinnabar"], tone: (u) => 0.5 - 0.012 * abs(u), spread: 1.6, along: level, shared: true, courses: 1 },
    [FRIEZE.u0, FRIEZE.v0, FRIEZE.u1, FRIEZE.v0, FRIEZE.u1, FRIEZE.v1, FRIEZE.u0, FRIEZE.v1],
  );
  for (const side of [-1, 1])
    for (const [d, end] of [[-0.43, 0.9], [0, 0], [0.43, 0.9]]) {
      const a = side * (width / 2 + 0.32),
        b = side * (FRIEZE.u1 - 0.35 - end);
      line({ group: "frieze", name: "speed", h: 0.17, pal: ["gilt"], gold: 1, tilt: 6, len: 1.25, base: 0.02 }, [a, middle + d, (a + b) / 2, middle + d, b, middle + d]);
    }
  let x = -width / 2;
  for (const ch of word) {
    const [advance, contours] = glyphs[ch];
    area(
      { group: "letters", name: "letter", h: 0.15, fit: "stroke", jitter: 0.12, pal: ["bone", "ivory", "ivory", "white", "white"], tone: () => 0.6, spread: 1.6, tilt: 3.2, base: 0.05, outline: "gilt" },
      ...contours.map((p) => p.map((v, i) => (i & 1 ? middle - cap * 0.5 : x) + (v / 1000) * cap)),
    );
    x += (advance / 1000) * cap;
  }
  return { regions, shapes };
}

/** Whole bodies bulge out of the wall: height and distance from the outline at which it is reached. */
export const SWELL: Record<string, [number, number]> = {
  robot: [0.62, 2.9], neck: [0.3, 1.3], suit: [0.42, 2.6], sun: [0.24, 4.4], planet: [0.16, 0.6], ball: [0.16, 0.5], land: [0.12, 1.6],
};
