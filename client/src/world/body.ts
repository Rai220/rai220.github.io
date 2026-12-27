import { abs, add, cos, hypot, max, min, mix, norm, PI, rgb, sin, smooth, sqrt, sub, TAU, type V3 } from "./math";
import { Ribbon } from "./ribbon";
import { Shape, skin, type Row } from "./shape";

export const INK = {
  shell: rgb("#efe8da"),
  shade: rgb("#cfc6b4"),
  dark: rgb("#23252c"),
  steel: rgb("#6d737d"),
  signal: rgb("#ff4a1c"),
  canvas: rgb("#8b7a48"),
  leather: rgb("#6e3f24"),
  brass: rgb("#c8923e"),
  glass: rgb("#0b0e14"),
  light: rgb("#ffe2b0"),
};
/** Bones of the wanderer. Fingers of a hand move together, in three pieces. */
export enum B {
  Hip, WaistA, WaistB, Chest, Neck, Head, Eyes, Smile, Aerial, Pack, Mug,
  ArmL, ForeL, HandL, GripL, CurlL, TipL, ThumbL, NailL,
  ArmR, ForeR, HandR, GripR, CurlR, TipR, ThumbR, NailR,
  ThighL, ShinL, FootL, ToeL, ThighR, ShinR, FootR, ToeR,
  Staff, Lamp, Scarf,
}
/** Points in each end of the scarf. */
export const TAIL = 16,
  BONES = B.Scarf + TAIL * 2;
/** Measures of the body for whoever moves it. The edges of a boot are measured from under the ankle. */
export const BUILD = { thigh: 0.45, shin: 0.44, ankle: 0.085, hip: 0.098, toe: 0.17, heel: 0.08 };
export const UPPER = 0.27,
  FORE = 0.27,
  /** Where a stick runs through a closed hand, from the wrist. */
  HOLD: V3 = [0, -0.083, -0.027],
  /** First row of finger joints, and the length of each piece. */
  KNUCKLE = -0.078,
  FINGER = [0.034, 0.026, 0.021],
  AERIAL: V3 = [0.112, 0.303, 0.06],
  MUG: V3 = [0.142, 0.226, 0.205];

const CHEST: Row[] = [
    [0.018, 0.098, 0.08, 0.078], [0.07, 0.117, 0.094, 0.086], [0.15, 0.14, 0.108, 0.094], [0.235, 0.156, 0.114, 0.1],
    [0.305, 0.157, 0.106, 0.098], [0.355, 0.136, 0.088, 0.088], [0.388, 0.096, 0.066, 0.07],
  ],
  PACK: Row[] = [
    [0.046, 0.118, 0.052, 0.058, 0, 0.17], [0.1, 0.13, 0.06, 0.068, 0, 0.172], [0.18, 0.132, 0.062, 0.07, 0, 0.172], [0.25, 0.126, 0.06, 0.064, 0, 0.17], [0.288, 0.116, 0.054, 0.056, 0, 0.168],
  ];
const shell = { color: INK.shell, gloss: 0.74 },
  dark = { color: INK.dark, gloss: 0.42 },
  rubber = { color: rgb("#1d1f25"), gloss: 0.22 },
  metal = { color: rgb("#33363f"), gloss: 0.5 },
  steel = { color: INK.steel, gloss: 0.62 },
  brass = { color: INK.brass, gloss: 0.82 },
  canvas = { color: rgb("#6f6749"), gloss: 0.12 },
  leather = { color: rgb("#5b3520"), gloss: 0.3 };

/** Enamel with joints between its panels. The nearest of the given distances counts; it also wears along them. */
const enamel = (f: (p: V3) => number[], color = INK.shell) => ({ ...shell, color, seam: (p: V3) => f(p).reduce((a, b) => (abs(b) < abs(a) ? b : a)) });
/** What one of them is painted, and whether he is on the road: with staff, backpack and a long scarf. */
interface Look {
  shell: V3;
  /** Whatever is wound round the neck. */
  scarf: V3;
  /** A knitted cap. He who wears one has no handle on his head. */
  cap?: V3;
  roams?: boolean;
}
const WANDERER: Look = { shell: INK.shell, scarf: rgb("#f26a34"), roams: true },
  COLLEAGUE: Look = { shell: rgb("#4a86c8"), scarf: rgb("#e9dcc0"), cap: rgb("#ffcf4a") };
const across: V3 = [0, 0, PI / 2], // turns things that stand upright to lie along x
  away: V3 = [PI / 2, 0, 0]; // and along z

/** Everything a robot is made of. */
function figure(s: Shape, fine: boolean, look: Look) {
  hips(s, fine, look);
  chest(s, fine, look);
  if (look.roams) pack(s, fine);
  collar(s, fine, look);
  head(s, fine, look);
  for (const [first, x] of [[B.ArmL, -1], [B.ArmR, 1]] as const) arm(s, first, x, fine, look);
  for (const [first, x] of [[B.ThighL, -1], [B.ThighR, 1]] as const) leg(s, first, x, fine, look);
  if (look.roams) staff(s, fine);
  // From afar two lit eyes are all one sees of a face, so the light model has them too.
  eyes(s, fine);
}
/** Width before the wind and the gathering at the collar take effect. */
export const scarfWidth = (tail: number, t: number) =>
  (tail ? 0.195 : 0.225) * mix(0.42, 1, smooth(0, 0.2, t)) * (1 - 0.05 * smooth(0.9, 1, t));

/** The wanderer. Shadows get by without the `fine` parts. */
export function body(fine: boolean) {
  const s = new Shape(fine ? 0.62 : 0.3);
  figure(s, fine, WANDERER);
  s.use({ color: WANDERER.scarf, gloss: 0.05 });
  Ribbon.build(s, B.Scarf, TAIL, (t) => scarfWidth(0, t), { woven: fine ? 15 : 7, along: fine ? 3 : 1, across: fine ? 5 : 1 });
  Ribbon.build(s, B.Scarf + TAIL, TAIL, (t) => scarfWidth(1, t), { woven: fine ? 13 : 7, along: fine ? 2 : 1, across: fine ? 5 : 1 });
  return fine ? shaded(s) : s;
}
/** Somebody of the same make who is at home here: no luggage, a cap against the cold of the night. */
export function colleague(fine: boolean) {
  const s = new Shape(fine ? 0.5 : 0.2);
  figure(s, fine, COLLEAGUE);
  return fine ? shaded(s) : s;
}

/** Small flat part with bevelled edges: buckles, vents, slots. */
function plate(s: Shape, w: number, h: number, d: number, at: V3, turn: V3 = [0, 0, 0], bevel = 0) {
  const x = w / 2, y = h / 2;
  return s.slab([[-x, -y], [x, -y], [x, y], [-x, y]], d, bevel, { at, turn });
}
/** Belt round something turned: only its outside. */
const hoop = (s: Shape, r: number, h: number, at: V3, segments = 24) => s.lathe([[r, -h / 2], [r, h / 2]], { at, turn: across }, segments);

function hips(s: Shape, fine: boolean, { shell: color }: Look) {
  // An enamel shell over two ball joints, a belt with a buckle and a pouch for small finds
  s.on(B.Hip).use(enamel((p) => [p[2] - 0.004, p[1] + 0.02], color));
  s.loft([[-0.066, 0.066, 0.046, 0.056], [-0.04, 0.112, 0.07, 0.082], [-0.004, 0.129, 0.083, 0.094], [0.032, 0.122, 0.086, 0.094], [0.056, 0.106, 0.08, 0.086]], {}, { segments: 36, steps: 2, low: 0.016, high: 0.008 });
  for (const x of [-1, 1]) s.use(dark).ball(0.057, { at: [x * 0.098, -0.03, 0] }, 8);
  s.use(leather).loft([[0.026, 0.1255, 0.0885, 0.097], [0.05, 0.114, 0.0865, 0.093]], {}, { segments: 36, steps: 1, low: 0.003, high: 0.003 });
  s.box(0.074, 0.066, 0.04, 0.014, { at: [-0.072, 0.008, 0.108], turn: [0.06, -0.42, 0] }, { n: 1 });
  if (fine) {
    s.box(0.078, 0.03, 0.045, 0.012, { at: [-0.0725, 0.032, 0.109], turn: [0.06, -0.42, 0] }, { n: 1 });
    s.use(brass);
    plate(s, 0.04, 0.03, 0.01, [0, 0.038, -0.0905], undefined, 0.003);
    plate(s, 0.012, 0.016, 0.006, [-0.082, 0.013, 0.129], [0.06, -0.42, 0], 0.002);
  }
  // Waist: rubber ribs, each on a joint of its own
  for (const [bone, y] of [[B.Hip, 0.066], [B.WaistA, 0], [B.WaistB, 0], [B.Chest, 0.006]] as const)
    s.on(bone).use(rubber).lathe([[0.058, -0.017], [0.068, -0.0155], [0.079, -0.008], [0.082, 0], [0.079, 0.008], [0.068, 0.0155], [0.058, 0.017]].filter((_, i) => i !== 1 && i !== 5) as [number, number][], { at: [0, y, 0] }, 28);
}

function chest(s: Shape, fine: boolean, { shell: color, roams }: Look) {
  // Enamel in two halves, a round lamp for a heart, vents
  s.on(B.Chest).use(enamel((p) => [p[2] - 0.018, p[2] < 0 ? p[1] - 0.112 - abs(p[0]) * 0.42 : 1, p[2] < -0.02 && p[1] < 0.112 ? p[0] : 1, p[1] - 0.016], color));
  s.loft(CHEST, {}, { segments: 33, steps: 2, square: 2.5, low: -0.006, high: 0.022 });
  s.use(rubber).drum(0.052, 0.045, 0.01, { at: [0, 0.41, 0] }, 20, 0.046);
  for (const x of [-1, 1]) s.use(dark).ball(0.047, { at: [x * 0.192, 0.325, 0] }, 9);
  s.use(dark).lathe([[0.046, -0.008], [0.046, 0.008], [0.042, 0.011], [0.034, 0.011]], { at: [0, 0.252, -0.11], turn: [-PI / 2, 0, 0] }, 34);
  s.use({ color: rgb("#ff9a3a"), glow: 0.4 }).lathe([[0.036, 0], [0.032, 0.004], [0.02, 0.0085], [0.0001, 0.0105]], { at: [0, 0.252, -0.1175], turn: [-PI / 2, 0, 0] }, 34);
  if (fine) {
    s.use(brass).ring(0.039, 0.0052, { at: [0, 0.252, -0.1215], turn: away }, 34, 6);
    s.use(dark);
    for (const k of [0, 1, 2]) plate(s, 0.034, 0.0045, 0.006, [0.082, 0.176 - k * 0.0125, -0.0985 + k * 0.0015], [0.1, -0.52, 0]);
  }
  if (!roams) return;
  // Shoulder straps follow the shell from the pack over the shoulders, down the front and back under the arms
  for (const x of [-1, 1]) {
    const path: V3[] = [],
      outs: V3[] = [],
      lay = (p: V3, o: V3) => { path.push([p[0] * x, p[1], p[2]]); outs.push([o[0] * x, o[1], o[2]]); };
    lay([0.086, 0.262, 0.118], [0, 0.2, -1]);
    lay([0.088, 0.33, 0.099], [0, 0.35, 0.95]);
    lay([0.089, 0.372, 0.076], [0.1, 0.72, 0.7]);
    lay([0.089, 0.393, 0.04], [0.12, 1, 0.25]);
    lay([0.089, 0.396, 0.002], [0.12, 1, -0.1]);
    lay([0.09, 0.384, -0.036], [0.14, 0.86, -0.5]);
    for (let i = 0; i <= (fine ? 9 : 4); i++) {
      const t = i / (fine ? 9 : 4),
        y = mix(0.352, 0.078, t),
        a = -PI / 2 + mix(0.66, 1.4, smooth(0.15, 1, t)),
        p = skin(CHEST, y, a, 2.5, 0.0035);
      lay(p, norm(sub(skin(CHEST, y, a, 2.5, 0.02), p)));
    }
    lay([0.1225, 0.07, 0.04], [1, 0, 0.25]);
    lay([0.1235, 0.066, 0.085], [1, 0, 0]);
    lay([0.117, 0.064, 0.14], [1, 0, 0.1]);
    s.use(leather).band(path, outs, 0.03, 0.0055);
    const at = skin(CHEST, 0.206, -PI / 2 + 0.755, 2.5, 0.01);
    if (fine) plate(s.use(brass), 0.038, 0.026, 0.007, [at[0] * x, at[1], at[2]], [0.06, -0.62 * x, 0.12 * x], 0.0025);
  }
  if (!fine) return;
  const belt: V3[] = [],
    outs: V3[] = [];
  for (let i = 0; i <= 8; i++) {
    const p = skin(CHEST, 0.306 - 0.006 * sin((i / 8) * PI), -PI / 2 + mix(-0.62, 0.62, i / 8), 2.5, 0.0045);
    belt.push(p);
    outs.push(norm([p[0], 0, p[2]]));
  }
  s.use(leather).band(belt, outs, 0.016, 0.004);
  plate(s.use(brass), 0.026, 0.022, 0.008, [0, 0.3, -0.1135], undefined, 0.0025);
}

/** Soft canvas, a leather lid with two buckled straps, a pocket, a bedroll on top and a mug that swings. */
function pack(s: Shape, fine: boolean) {
  s.on(B.Pack).use(canvas).loft(PACK, {}, { segments: 30, steps: 1, square: 3.4, low: 0.012, high: 0.02 });
  s.use(leather).loft([[0.222, 0.133, 0.066, 0.073, 0, 0.172], [0.262, 0.131, 0.064, 0.07, 0, 0.171], [0.29, 0.121, 0.058, 0.062, 0, 0.169]], {}, { segments: 30, steps: 1, square: 3.4, low: -0.004, high: 0.02 });
  const roll: V3 = [0, 0.352, 0.184];
  s.use({ color: rgb("#3d5a62"), gloss: 0.1 }).lathe([[0.004, -0.17], [0.03, -0.17], [0.03, -0.166], [0.042, -0.166], [0.042, -0.17], [0.05, -0.168], [0.0535, -0.158], [0.0535, 0.158], [0.05, 0.168], [0.042, 0.17], [0.042, 0.166], [0.03, 0.166], [0.03, 0.17], [0.004, 0.17]], { at: roll, turn: across }, 25);
  if (fine) {
    s.use(canvas).loft([[0.066, 0.088, 0.02, 0.03, 0, 0.232], [0.115, 0.093, 0.02, 0.036, 0, 0.234], [0.15, 0.088, 0.02, 0.028, 0, 0.232]], {}, { segments: 26, steps: 1, square: 3.6, low: 0.008, high: 0.006 });
    s.use({ color: rgb("#d9c79e"), gloss: 0.1 });
    for (const x of [-0.128, -0.112, 0.112, 0.128]) hoop(s, 0.0543, 0.007, [x, roll[1], roll[2]], 28);
    for (const x of [-0.066, 0.066]) {
      hoop(s.use(leather), 0.0565, 0.018, [x, roll[1], roll[2]], 28);
      s.band(
        [[x, 0.312, 0.15], [x, 0.313, 0.186], [x, 0.302, 0.22], [x, 0.272, 0.2425], [x, 0.22, 0.247], [x, 0.168, 0.266], [x, 0.12, 0.2715], [x, 0.084, 0.264]],
        [[0, 1, 0], [0, 1, 0.3], [0, 0.8, 0.7], [0, 0.3, 1], [0, 0, 1], [0, 0.25, 1], [0, 0, 1], [0, -0.3, 1]], 0.02, 0.004,
      );
      plate(s.use(brass), 0.03, 0.026, 0.006, [x, 0.196, 0.2585], [-0.3, 0, 0], 0.0025);
    }
    s.use(steel).ring(0.008, 0.0018, { at: [MUG[0] - 0.006, MUG[1] + 0.004, MUG[2]], turn: across }, 12, 5);
    s.on(B.Mug).use(steel).tube([[0, 0.002, 0], [0.01, -0.012, 0.03]], () => 0.0018, 4);
    s.use({ color: rgb("#dfe3dd"), gloss: 0.7 }).tube([[0.012, -0.026, 0.033], [0.012, -0.024, 0.048], [0.012, -0.042, 0.056], [0.012, -0.06, 0.047], [0.012, -0.066, 0.033]], () => 0.0038, 6);
  }
  s.on(B.Mug).use({ color: rgb("#dfe3dd"), gloss: 0.7 }).lathe([[0.001, -0.08], [0.03, -0.08], [0.033, -0.076], [0.034, -0.02], [0.0355, -0.017], [0.031, -0.019], [0.03, -0.074], [0.001, -0.076]], { at: [0.012, 0, 0] }, 22);
}
/** The neck and the scarf wound round it. */
function collar(s: Shape, fine: boolean, { scarf }: Look) {
  s.on(B.Neck).use(rubber).drum(0.04, 0.1, 0.008, { at: [0, 0.03, 0] }, 16);
  s.use({ color: scarf, gloss: 0 });
  wound(s, fine, 0.006, 0.082, 0.032, [0.1, 0.12], 0.7, 1.05);
  wound(s, fine, 0.045, 0.074, 0.027, [-0.08, -0.07], 2.9, 1);
  s.ball(0.034, { at: [-0.066, 0.023, 0.062] }, 8, [1.05, 1.15, 0.9]);
}
/** One turn of the scarf round the neck, with creases that follow the winding. */
function wound(s: Shape, fine: boolean, y: number, R: number, r: number, tilt: [number, number], phase: number, tall: number) {
  const n = fine ? 26 : 10,
    k = fine ? 9 : 5,
    points: V3[] = [],
    faces: number[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++) {
      const a = (i / n) * TAU,
        b = (j / k) * TAU,
        q = r + 0.005 * sin(3 * b + a * 1.6 + phase) + 0.003 * sin(5 * b - a * 2.3 + phase * 2) + 0.0045 * sin(a * 2.2 + phase * 3) * sin(a * 0.5) ** 2,
        x = cos(a) * (R + cos(b) * q),
        z = sin(a) * (R + cos(b) * q) * 1.04,
        o = i * k,
        m = ((i + 1) % n) * k,
        l = (j + 1) % k;
      points.push([x, y + sin(b) * q * tall + x * tilt[0] + z * tilt[1], z]);
      faces.push(o + j, o + l, m + l, o + j, m + l, m + j);
    }
  s.mesh(points, faces);
}

/** A soft portable television. Its casing turns inwards around the glass. */
function head(s: Shape, fine: boolean, { shell: color, cap }: Look) {
  const at: V3 = [0, 0.174, 0];
  s.on(B.Head).use(enamel((p) => [p[1] - 0.034, p[1] + 0.13], color));
  s.loft(
    [[-0.128, 0.15, 0.121, 0.121], [-0.116, 0.16, 0.1305, 0.1305], [-0.086, 0.165, 0.135, 0.135], [0, 0.168, 0.138, 0.138], [0.06, 0.164, 0.1345, 0.1345], [0.098, 0.15, 0.122, 0.122], [0.122, 0.122, 0.098, 0.098]],
    { at, turn: away }, { segments: 52, steps: 1, square: 4, low: -0.012, high: 0.014 },
  );
  s.use({ color: INK.glass, gloss: 1 }).loft([[-0.105, 0.131, 0.1035, 0.1035], [-0.09, 0.131, 0.1035, 0.1035]], { at, turn: away }, { segments: 40, steps: 1, square: 3.6, low: 0.0165, high: 0.002 });
  // The tube at the back: a hump with vents, a socket and screws
  s.use({ ...shell, color }).box(0.208, 0.164, 0.09, 0.042, { at: [0, 0.166, 0.138] }, { taper: 0.94, n: 4 });
  // Sides: a speaker and a dial
  for (const x of [-1, 1]) s.use(dark).drum(0.052, 0.018, 0.005, { at: [x * 0.172, 0.176, 0.006], turn: across }, 30);
  if (cap) {
    // Wool pulled down to the glass, with a rolled brim
    s.use({ color: cap, gloss: 0 });
    s.loft([[0.276, 0.16, 0.128, 0.136], [0.31, 0.16, 0.127, 0.136], [0.35, 0.147, 0.115, 0.124], [0.385, 0.112, 0.088, 0.095]], {}, { segments: 40, steps: 2, square: 3.2, low: -0.004, high: 0.024 });
    s.loft([[0.27, 0.166, 0.134, 0.142], [0.284, 0.172, 0.139, 0.147], [0.302, 0.168, 0.135, 0.143]], {}, { segments: 40, steps: 1, square: 3.4, low: 0.006, high: 0.006 });
  } else {
    // A handle on top, for he is a portable, and a telescopic aerial on a ball joint
    s.use(leather).tube([[-0.076, 0.3, 0.012], [-0.074, 0.324, 0.012], [-0.056, 0.337, 0.012], [0, 0.341, 0.012], [0.056, 0.337, 0.012], [0.074, 0.324, 0.012], [0.076, 0.3, 0.012]], () => 0.0072, 8);
    s.on(B.Aerial).use(steel).lathe([[0.0044, 0], [0.0044, 0.096], [0.0032, 0.098], [0.0032, 0.18], [0.0021, 0.182], [0.0021, 0.256]], {}, 9);
    s.use(brass).ball(0.0072, { at: [0, 0.26, 0] }, 6);
  }
  if (!fine) return;
  s.on(B.Head).use(rubber).loft([[-0.108, 0.141, 0.1125, 0.1125], [-0.08, 0.141, 0.1125, 0.1125]], { at, turn: away }, { segments: 32, steps: 1, square: 4, low: 0.002, high: 0.002 });
  if (!cap) s.use(dark).ball(0.0135, { at: AERIAL }, 7);
  s.use(dark);
  for (let k = 0; k < 5; k++) plate(s, 0.104 - abs(k - 2) * 0.006, 0.0065, 0.006, [0, 0.198 - k * 0.0135, 0.1815]);
  s.use(steel).drum(0.013, 0.01, 0.003, { at: [0.052, 0.114, 0.18], turn: away }, 16);
  s.use(brass);
  for (const [x, y] of [[-0.078, 0.224], [0.078, 0.224], [-0.078, 0.108]]) s.lathe([[0.0062, -0.003], [0.0062, 0.002], [0.004, 0.0035], [0.0001, 0.0035]], { at: [x, y, 0.18], turn: away }, 12);
  if (!cap) for (const x of [-0.076, 0.076]) s.lathe([[0.0125, -0.005], [0.0115, 0.004], [0.007, 0.006]], { at: [x, 0.312, 0.012] }, 14);
  for (const x of [-1, 1]) s.ring(0.045, 0.0034, { at: [x * 0.181, 0.176, 0.006], turn: across }, 30, 5);
  s.use(steel).drum(0.028, 0.026, 0.006, { at: [0.181, 0.176, 0.006], turn: across }, 26);
  plate(s.use(brass), 0.01, 0.04, 0.006, [0.1945, 0.176, 0.006], [0.5, 0, 0], 0.002);
  s.use(steel).drum(0.034, 0.022, 0.004, { at: [-0.179, 0.176, 0.006], turn: across }, 28);
  s.use(dark);
  for (let k = -1; k <= 1; k++) plate(s, 0.006, 0.004, 0.044 - abs(k) * 0.01, [-0.19, 0.176 + k * 0.013, 0.006]);
}
/** Eyes that blink, and another pair for when he is glad to see somebody. */
function eyes(s: Shape, fine: boolean) {
  const n = fine ? 8 : 4;
  s.on(B.Eyes).use({ color: rgb("#ffb65c"), glow: 0.5 });
  const pill = Array.from({ length: 16 }, (_, i) => {
    const a = ((i + 0.5) / 16) * TAU;
    return [cos(a) * 0.0155, sin(a) * 0.0155 + Math.sign(sin(a)) * 0.016] as [number, number];
  });
  for (const x of [-0.052, 0.052]) s.slab(pill, 0.004, 0, { at: [x, 0, 0] });
  s.on(B.Smile);
  for (const x of [-0.052, 0.052])
    s.tube(Array.from({ length: n + 1 }, (_, i) => { const a = PI * (0.06 + (0.88 * i) / n); return [x - cos(a) * 0.024, sin(a) * 0.026 - 0.008, 0] as V3; }), (t) => 0.0066 - 0.0022 * abs(t * 2 - 1) ** 3, 7);
}

function arm(s: Shape, first: B, x: number, fine: boolean, { shell: color }: Look) {
  // The rods inside the shells only show at the joints, and only from close by.
  s.on(first);
  if (fine) s.use(dark).limb(0.029, 0.024, UPPER, {}, 2, 12);
  s.use(enamel((p) => [p[1] + 0.062, p[1] + 0.228], color)).loft([[-0.226, 0.0365, 0.0375, 0.0375], [-0.17, 0.043, 0.044, 0.044], [-0.1, 0.0475, 0.0495, 0.0495, x * 0.005], [-0.04, 0.049, 0.0545, 0.0545, x * 0.013], [0.006, 0.046, 0.0535, 0.0535, x * 0.017]], {}, { segments: 23, steps: 2, square: 2.2, low: -0.004, high: 0.036 });
  s.use(dark).drum(0.031, 0.056, 0.006, { at: [0, -UPPER, 0], turn: across }, 20);
  s.on(first + 1);
  if (fine) s.use(dark).limb(0.024, 0.021, FORE, {}, 2, 12);
  s.use(enamel((p) => [p[1] + 0.176, p[1] + 0.046], color)).loft([[-0.226, 0.0365, 0.0365, 0.0365], [-0.205, 0.035, 0.035, 0.035], [-0.15, 0.041, 0.0405, 0.0415], [-0.09, 0.046, 0.0445, 0.047], [-0.048, 0.04, 0.039, 0.042]], {}, { segments: 23, steps: 2, square: 2.3, low: -0.004, high: -0.004 });
  // Palm, four fingers in three pieces and a thumb. The palm faces -z, the thumb sits on the outer side.
  const hand = first + 2;
  s.on(hand).use(dark).ball(0.0215, { at: [0, -0.004, 0] }, 7);
  s.use(metal).loft([[-0.08, 0.036, 0.0115, 0.0125], [-0.056, 0.0375, 0.0135, 0.0145], [-0.028, 0.031, 0.014, 0.015], [-0.012, 0.022, 0.014, 0.0145]], {}, { segments: 18, steps: 1, square: 3.2, low: 0.004, high: 0.006 });
  if (!fine) return void s.on(hand + 1).box(0.066, 0.06, 0.02, 0.004, { at: [0, -0.022, 0] }, { n: 1 });
  const wide = [-0.027, -0.009, 0.009, 0.0265],
    long = [0.94, 1.03, 1, 0.86];
  for (let k = 0; k < 3; k++)
    wide.forEach((f, i) => {
      const r = (0.0091 - k * 0.0008) * (i === 3 ? 0.93 : 1);
      s.on(hand + 1 + k).use(k === 2 ? rubber : metal).limb(r, r * 0.95, FINGER[k] * long[i], { at: [f * x, k ? FINGER[k - 1] * (1 - long[i]) : 0, 0] }, 2, 10);
    });
  s.on(hand + 4).use(metal).limb(0.0108, 0.0096, 0.034, {}, 2, 10);
  s.on(hand + 5).use(rubber).limb(0.0096, 0.0084, 0.026, {}, 2, 10);
  plate(s.on(hand).use(rubber), 0.054, 0.038, 0.006, [0, -0.05, -0.0135], undefined, 0.002);
  s.on(first + 1).use(brass).ring(0.0365, 0.003, { at: [0, -0.217, 0] }, 28, 5);
  s.on(first).drum(0.017, 0.062, 0.003, { at: [0, -UPPER, 0], turn: across }, 18);
}

function leg(s: Shape, first: B, x: number, fine: boolean, { shell: color }: Look) {
  const [foot, toe] = [first + 2, first + 3];
  s.on(first);
  if (fine) s.use(dark).limb(0.044, 0.034, BUILD.thigh, {}, 2, 14);
  s.use(enamel((p) => [p[1] + 0.335, p[1] + 0.112 + p[2] * 0.35, p[1] + 0.382], color)).loft([[-0.38, 0.05, 0.05, 0.051], [-0.33, 0.056, 0.057, 0.055], [-0.24, 0.066, 0.07, 0.061], [-0.15, 0.072, 0.077, 0.066], [-0.095, 0.07, 0.073, 0.064], [-0.072, 0.063, 0.064, 0.058]], {}, { segments: 24, steps: 2, square: 2.3, low: -0.005, high: -0.005 });
  s.use(dark).drum(0.044, 0.078, 0.008, { at: [0, -BUILD.thigh, 0], turn: across }, 24);
  s.on(first + 1);
  if (fine) s.use(dark).limb(0.031, 0.024, BUILD.shin, {}, 2, 12);
  s.use(enamel((p) => [p[1] + 0.262 - p[2] * 0.3, p[1] + 0.382, p[1] + 0.056], color)).loft([[-0.38, 0.044, 0.044, 0.047], [-0.345, 0.0405, 0.0405, 0.044], [-0.27, 0.0455, 0.0435, 0.054], [-0.17, 0.0535, 0.049, 0.067], [-0.1, 0.0515, 0.052, 0.061], [-0.058, 0.044, 0.049, 0.045]], {}, { segments: 24, steps: 2, square: 2.3, low: -0.005, high: -0.005 });
  s.use({ ...shell, color }).ball(0.04, { at: [0, 0.004, -0.032] }, 10, [0.94, 1.22, 0.6]);
  s.use(rubber).lathe([[0.026, -0.424], [0.041, -0.420], [0.043, -0.413], [0.037, -0.404], [0.043, -0.395], [0.041, -0.387], [0.026, -0.383]], {}, 26);
  // A boot in two parts: the toes stay on the ground while the heel lifts. Lofts run from toe to heel.
  s.on(foot).use(dark).ball(0.036, {}, 7);
  s.use(enamel((p) => [p[1] - 0.018, p[2] - 0.004], color)).loft([[-0.08, 0.051, 0.033, 0.014], [-0.045, 0.0505, 0.045, 0.014], [-0.01, 0.048, 0.0575, 0.014], [0.03, 0.047, 0.062, 0.014], [0.058, 0.043, 0.054, 0.014], [0.072, 0.0365, 0.043, 0.013]], { at: [x * 0.004, -0.051, 0], turn: away }, { segments: 25, steps: 1, square: 2.7, low: 0.002, high: 0.01 });
  s.use(rubber).loft([[-0.08, 0.056, 0.011, 0.011], [-0.01, 0.0515, 0.011, 0.011], [0.074, 0.044, 0.011, 0.011]], { at: [x * 0.004, -0.0735, 0], turn: away }, { segments: 22, steps: 1, square: 4.5, low: 0.001, high: 0.012 });
  s.on(toe).use(enamel((p) => [p[2] - 0.004], color)).loft([[-0.082, 0.033, 0.019, 0.013], [-0.06, 0.044, 0.0255, 0.014], [-0.03, 0.0508, 0.0305, 0.014], [0.002, 0.0515, 0.0328, 0.014]], { at: [0, 0.0225, 0], turn: away }, { segments: 25, steps: 1, square: 2.7, low: 0.012, high: 0.002 });
  s.use(rubber).loft([[-0.084, 0.037, 0.011, 0.011], [-0.055, 0.05, 0.011, 0.011], [0, 0.056, 0.011, 0.011]], { at: [0, 0, 0], turn: away }, { segments: 22, steps: 1, square: 4.5, low: 0.012, high: 0.001 });
  if (fine) s.on(first).use(brass).ring(0.027, 0.0036, { at: [x * 0.04, -BUILD.thigh, 0], turn: across }, 26, 6);
}

/** A weathered branch with a brass tip, a leather grip and a crook for the storm lantern. */
function staff(s: Shape, fine: boolean) {
  s.on(B.Staff).use({ color: rgb("#5f4029"), gloss: 0.24 });
  s.tube([[0, 0.03, 0], [0.003, 0.24, 0.002], [-0.002, 0.46, 0.001], [0.004, 0.7, -0.002], [0, 0.92, 0], [-0.003, 1.18, 0.002], [0.002, 1.4, 0], [0, 1.6, 0.001], [0, 1.69, -0.004], [0, 1.75, -0.026], [0, 1.778, -0.064], [0, 1.772, -0.104], [0, 1.742, -0.128]], (t) => 0.0142 - 0.0035 * t + 0.0009 * sin(t * 46), 11);
  s.use(brass).lathe([[0.001, 0], [0.006, 0.004], [0.0115, 0.04], [0.0162, 0.046], [0.0162, 0.054], [0.014, 0.058]], {}, 14);
  s.use(leather).lathe([[0.0138, 1.03], [0.0158, 1.034], [0.016, 1.2], [0.0138, 1.204]], {}, 14);
  s.on(B.Lamp).use(brass);
  s.lathe([[0.001, -0.064], [0.0345, -0.064], [0.0365, -0.06], [0.0355, -0.056], [0.02, -0.046], [0.013, -0.036], [0.0085, -0.028], [0.001, -0.027]], {}, 22);
  s.lathe([[0.001, -0.162], [0.034, -0.162], [0.037, -0.157], [0.037, -0.144], [0.033, -0.139], [0.018, -0.136], [0.001, -0.136]], {}, 22);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    s.tube([[cos(a) * 0.0315, -0.06, sin(a) * 0.0315], [cos(a) * 0.0345, -0.1, sin(a) * 0.0345], [cos(a) * 0.0325, -0.142, sin(a) * 0.0325]], () => 0.0021, 4);
  }
  s.use({ color: rgb("#ffd08a"), glow: 0.9 }).lathe([[0.001, -0.134], [0.01, -0.13], [0.0155, -0.116], [0.012, -0.098], [0.005, -0.082], [0.001, -0.074]], {}, 14);
  if (!fine) return;
  s.ring(0.0165, 0.0026, { at: [0, -0.014, 0], turn: away }, 18, 5).ring(0.035, 0.0016, { at: [0, -0.1, 0] }, 26, 5);
  s.on(B.Staff).use(brass).ring(0.0118, 0.0028, { at: [0, 1.748, -0.122], turn: [0.8, 0, 0] }, 14, 5);
  s.use(leather);
  for (let k = 0; k < 6; k++) s.lathe([[0.0158, -0.003], [0.0176, 0], [0.0158, 0.003]], { at: [0, 1.05 + k * 0.026, 0], turn: [0, 0, 0.14] }, 14);
}

/** How much open sky every vertex sees, measured against a rough body of capsules in a relaxed stance. */
function shaded(s: Shape) {
  const rest = new Map<number, V3>([
    [B.Hip, [0, 0, 0]], [B.WaistA, [0, 0.082, 0]], [B.WaistB, [0, 0.106, 0]], [B.Chest, [0, 0.125, 0]], [B.Pack, [0, 0.125, 0]], [B.Neck, [0, 0.545, 0]], [B.Head, [0, 0.545, 0]], [B.Mug, [MUG[0], MUG[1] + 0.125, MUG[2]]],
  ]);
  for (const [k, x] of [[0, -1], [1, 1]]) {
    const [a, t] = k ? [B.ArmR, B.ThighR] : [B.ArmL, B.ThighL];
    rest.set(a, [x * 0.202, 0.45, 0]).set(a + 1, [x * 0.215, 0.18, 0]).set(a + 2, [x * 0.225, -0.09, 0]);
    rest.set(t, [x * 0.098, -0.03, 0]).set(t + 1, [x * 0.1, -0.48, 0]).set(t + 2, [x * 0.1, -0.92, 0]).set(t + 3, [x * 0.1, -0.9935, -0.084]);
  }
  const lying = (bone: B, w: number, y: number, z: number, r: number) => [bone, [-w, y, z], [w, y, z], r] as const,
    limb = (bone: B, l: number, r: number) => [bone, [0, -0.05, 0], [0, 0.03 - l, 0], r] as const,
    solid = [
      lying(B.Hip, 0.05, 0, 0, 0.085), lying(B.Chest, 0.05, 0.14, 0, 0.095), lying(B.Chest, 0.06, 0.28, 0, 0.1), lying(B.Pack, 0.07, 0.1, 0.175, 0.062), lying(B.Pack, 0.07, 0.24, 0.175, 0.062),
      lying(B.Pack, 0.14, 0.352, 0.184, 0.052), lying(B.Neck, 0.03, 0.045, 0, 0.088), lying(B.Head, 0.06, 0.17, 0, 0.125),
      ...[B.ArmL, B.ArmR].flatMap((b) => [limb(b, UPPER, 0.042), limb(b + 1, FORE, 0.036)]), ...[B.ThighL, B.ThighR].flatMap((b) => [limb(b, BUILD.thigh, 0.056), limb(b + 1, BUILD.shin, 0.042)]),
    ].map(([bone, a, b, r]) => {
      const e = sub([...b] as V3, [...a] as V3);
      return { bone: bone as number, a: add([...a] as V3, rest.get(bone)!), e, l: e[0] ** 2 + e[1] ** 2 + e[2] ** 2, r };
    }),
    // Only what is close enough to a part can shade it.
    around = new Map([...rest].map(([bone, at]) => {
      const long = bone >= B.ThighL && bone <= B.ShinR ? 0.45 : 0.27;
      return [bone, solid.filter(({ bone: own, a, e, l, r }) => {
        if (own === bone) return false;
        const p = sub(at, a), t = max(0, min(1, (p[0] * e[0] + p[1] * e[1] + p[2] * e[2]) / l));
        return hypot(p[0] - e[0] * t, p[1] - e[1] * t, p[2] - e[2] * t) < long + 0.12 + r;
      })];
    }));
  const data = Float64Array.from(s.data);
  for (let i = 0, o = 0; o < data.length; i++, o += 12) {
    const bone = data[o + 11],
      at = rest.get(bone);
    if (!at || s.fine[i * 2] < -1) continue;
    const near = around.get(bone)!;
    const x = data[o] + at[0], y = data[o + 1] + at[1], z = data[o + 2] + at[2];
    let open = 1;
    for (let q = 0; q < near.length; q++) {
      const { a, e, l, r } = near[q],
        px = x - a[0], py = y - a[1], pz = z - a[2],
        t = max(0, min(1, (px * e[0] + py * e[1] + pz * e[2]) / l)),
        dx = e[0] * t - px, dy = e[1] * t - py, dz = e[2] * t - pz,
        d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 0.2) continue;
      const d = sqrt(d2) || 1e-3,
        k = min(1, r / d),
        facing = ((dx * data[o + 3] + dy * data[o + 4] + dz * data[o + 5]) / d) * 0.8 + 0.25;
      if (facing > 0) open *= 1 - min(1, facing) * k * k * 0.85;
    }
    s.fine[i * 2 + 1] = max(0.08, open);
  }
  return s;
}
