import { abs, ceil, clamp, cos, exp, floor, max, PI, random, round, sin, sqrt, TAU } from "./math";

/**
 * Every sound of the site is computed from a recipe; there are no recordings. This runs once, in a
 * worker, when the visitor first asks for sound. A hall that rings for five seconds is too heavy to
 * compute live, so notes are stored together with their echo and playing one costs next to nothing.
 */
export const RATE = 24000;
/** Adds one fading sine: when, how high, how loud, seconds until it is gone, change of pitch per second. */
type Ring = (at: number, hz: number, level: number, fade: number, bend?: number) => void;

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12),
  peak = (a: Float32Array) => a.reduce((top, v) => max(top, abs(v)), 0),
  bump = (t: number, at: number, width: number) => exp(-(((t - at) / width) ** 2));

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) for (const v of [re, im]) [v[i], v[j]] = [v[j], v[i]];
  }
  for (let m = 1; m < n; m *= 2)
    for (let k = 0; k < m; k++) {
      const c = cos((PI * k) / m),
        s = sin((PI * k) / m);
      for (let i = k; i < n; i += 2 * m) {
        const j = i + m,
          x = re[j] * c - im[j] * s,
          y = re[j] * s + im[j] * c;
        re[j] = re[i] - x;
        im[j] = im[i] - y;
        re[i] += x;
        im[i] += y;
      }
    }
}

/** Computes the samples one by one and hands each over with its name; what is needed first comes first. */
export function bake(give: (name: string, channels: Float32Array[]) => void) {
  const rnd = random(11),
    LOOP = 1 << 17,
    HALL = 1 << 18;

  /** A seamless loop with the given spectrum and random phases. The two halves of the spectrum differ, which makes it stereo. */
  function loop(name: string, spectrum: Float32Array, ears = 2) {
    const re = new Float32Array(LOOP),
      im = new Float32Array(LOOP);
    let power = 0;
    for (let k = 1; k < LOOP / 2; k++)
      for (const j of [k, LOOP - k]) {
        const a = rnd() * TAU;
        re[j] = spectrum[k] * cos(a);
        im[j] = spectrum[k] * sin(a);
        power += spectrum[k] ** 2;
      }
    fft(re, im);
    give(name, [re, im].slice(0, ears).map((v) => v.map((q) => (q * 0.28) / sqrt(power))));
  }
  /**
   * A whole section playing one note: every partial is a narrow band instead of a line. A wide band
   * sounds like many players, a tight one like glass; the breath is a much wider, softer band around it.
   */
  function choir(name: string, note: number, partials: number[], width: number, breath: number, ears?: number) {
    const bins = new Float32Array(LOOP);
    partials.forEach((level, n) => {
      for (const [loud, cents] of [[level, width], [level * breath, 70]]) {
        const c = (hertz(note) * (n + 1) * LOOP) / RATE,
          w = c * (2 ** (cents / 1200) - 1);
        for (let k = ceil(c - 4 * w); k < c + 4 * w; k++) bins[k] += (loud / sqrt(w)) * exp(-(((k - c) / w) ** 2) / 2);
      }
    });
    loop(name, bins, ears);
  }

  // These answer the click, so they come first. Wind lacks its deep part, which would only be a rumble in headphones.
  loop("air", Float32Array.from({ length: LOOP }, (_, k) => (1 - exp(-((k / 1400) ** 2))) / sqrt(k + 1)));
  const row = (n: number, level: (n: number) => number) => Array.from({ length: n }, (_, i) => level(i + 1));
  choir("strings", 74, row(18, (n) => n ** -1.5 * (0.8 + 0.4 * rnd())), 9, 0.2);
  // Low strings carry less of the lowest partial, which small speakers cannot play, and more of the rest.
  choir("basses", 50, row(39, (n) => n ** -1.05 * (n > 1 ? 0.8 + 0.4 * rnd() : 0.6)), 9, 0.2, 1);
  choir("glass", 86, [1, 0.16, 0.17, 0, 0.03], 2.4, 0.3);

  /** One stroke: a sum of fading sines, eased in over `soft` seconds, its peak at full scale. */
  function shot(seconds: number, play: (ring: Ring) => void, soft = 0.003) {
    const o = new Float32Array(seconds * RATE);
    play((at, hz, level, fade, bend = 0) => {
      const drop = exp(-6.9 / (fade * RATE));
      let phase = 0;
      for (let i = floor(at * RATE), t = 0; i < o.length && t < fade * 1.4; i++, t += 1 / RATE) {
        o[i] += level * sin(phase);
        level *= drop;
        phase += (TAU * hz * (1 + bend * t)) / RATE;
      }
    });
    const top = peak(o);
    return o.map((v, i) => (v / top) * clamp(i / (soft * RATE)) * clamp((1 - i / o.length) * 8));
  }

  // The hall: noise that fades over five seconds, the highs sooner, with no rumble in it.
  const [left, right] = [0, 0].map(() => {
    const ear = new Float32Array(HALL);
    let low = 0,
      rumble = 0,
      power = 0;
    for (let t = 0; t < 5.5; t += 1 / RATE) {
      low += (0.62 * exp(-t * 0.62) + 0.05) * (rnd() * 2 - 1 - low);
      rumble += 0.05 * (low - rumble);
      const v = (low - rumble) * (1 - exp(-t * 22)) * exp(-1.28 * t) * clamp(5.5 - t);
      ear[round((t + 0.024) * RATE)] = v;
      power += v * v;
    }
    return ear.map((v) => v / sqrt(power));
  });
  fft(left, right);
  /** Puts a dry stroke into the hall. Left and right come out of one transform as its two halves. */
  function hall(name: string, dry: Float32Array, wet: number, seconds: number) {
    const re = new Float32Array(HALL),
      im = new Float32Array(HALL),
      n = seconds * RATE;
    re.set(dry);
    fft(re, im);
    for (let i = 0; i < HALL; i++) {
      const x = re[i];
      re[i] = x * left[i] - im[i] * right[i];
      im[i] = x * right[i] + im[i] * left[i];
    }
    fft(im, re);
    const ears = [re, im].map((v) => v.slice(0, n).map((q, i) => ((dry[i] ?? 0) + (q / HALL) * wet) * clamp((1 - i / n) * 5))),
      top = max(...ears.map(peak));
    give(name, ears.map((v) => v.map((q) => q / top)));
  }

  /** Things that are struck, as a list of partials: ratio to the note, level, seconds to fade, change of pitch, delay. */
  const struck = (name: string, note: number, partials: number[][], long: number, wet: number, seconds: number) =>
      hall(name, shot(seconds, (ring) => partials.forEach(([n, level, fade, bend, at = 0]) => ring(at, hertz(note) * n, level, fade * long, bend))), wet, seconds),
    bell = [[1, 1, 1], [1.0013, 0.6, 0.9], [2.002, 0.2, 0.5], [3.004, 0.11, 0.3], [4.18, 0.045, 0.16], [5.42, 0.04, 0.09], [8.9, 0.02, 0.03]],
    harp = Array.from({ length: 19 }, (_, i) => i + 1).map((n) => [n * sqrt(1 + 0.00012 * n * n), sin(n * PI * 0.27) / n ** 1.6, 1 / (1 + 0.12 * n ** 1.5)]);
  [7, 5, 3].forEach((long, i) => struck("glass" + i, 57 + 14 * i, bell, long, 0.9, 6));
  [5, 4, 2.8].forEach((long, i) => struck("harp" + i, 57 + 12 * i, harp.slice(0, 19 - 5 * i), long, 0.7, 5.4));
  // A metal tube that hangs free, as in wind chimes
  struck("tube", 76, [[1, 1, 1], [1.002, 0.45, 0.9], [2.756, 0.5, 0.4], [5.404, 0.2, 0.16], [8.933, 0.08, 0.06]], 1.9, 0.7, 4);
  struck("knock", 76, [[1, 1, 0.16], [2.57, 0.4, 0.06], [4.6, 0.16, 0.03], [0.32, 0.3, 0.05]], 1, 0.4, 0.9);
  struck("tile", 69, [[1, 0.5, 0.03], [4.3, 0.8, 0.05], [6.2, 0.5, 0.035], [9.8, 0.2, 0.02]], 1, 0.35, 0.8);
  // A bubble closes under the surface and its pitch jumps up; a smaller one follows.
  struck("drop", 79, [[0.97, 1, 0.12, 9], [1.33, 0.35, 0.09, 7, 0.085], [5.2, 0.06, 0.02]], 1, 1.2, 5);

  // A cello, far away. Its vibrato wakes up late and, as in a wooden body, shakes every partial differently.
  let phase = 0,
    drift = 0;
  hall("cello", new Float32Array(3.4 * RATE).map((_, i) => {
    const t = i / RATE,
      bow = clamp(t / 0.5) ** 1.4 * clamp((3.4 - t) / 1.3) ** 1.3 * (0.8 + 0.12 * t),
      shake = clamp((t - 0.45) / 1.1);
    drift += (rnd() - 0.5) * 3e-5 - drift * 2e-4;
    phase += (TAU * hertz(65) * (1 + drift + 0.0075 * shake * sin(TAU * 5.2 * t))) / RATE;
    return [1, 0.7, 0.52, 0.4, 0.24, 0.27, 0.15, 0.1, 0.08, 0.05, 0.04, 0.03].reduce(
      (sum, level, n) => sum + level * bow * exp(-0.4 * n * (1 - bow)) * (1 + 0.35 * shake * sin(TAU * 5.2 * t + 2.1 * n)) * sin((n + 1) * phase + n * n),
      (rnd() - 0.5) * 0.05 * bow,
    );
  }), 0.8, 6);

  /** Snow, gravel and sand are heaps of tiny cracks; what differs is how many, how high, how long, and heel against sole. */
  const heap = (count: number, low: number, high: number, fade: number, weight: number, heel: number, sole: number, spread: number) =>
    shot(0.5, (ring) => {
      for (let k = 0; k < count; k++) {
        const t = rnd() * 0.4;
        ring(t, low * (high / low) ** rnd(), (heel * bump(t, 0.03, 0.03) + bump(t, sole, spread)) * rnd() ** 3, fade * (0.5 + rnd()));
      }
      ring(0.004, 92, weight, 0.13, -2.2);
    });
  for (let k = 0; k < 3; k++) {
    give("snow" + k, [heap(420, 700, 5200, 0.012, 0.3, 0.7, 0.15, 0.06)]);
    give("gravel" + k, [heap(60, 600, 3600, 0.026, 0.25, 1.6, 0.13, 0.05)]);
    give("sand" + k, [heap(900, 380, 2600, 0.006, 0.4, 0, 0.1, 0.075)]);
    give("crackle" + k, [shot(0.25, (ring) => {
      ring(0, 900 + 900 * rnd(), 1, 0.012 + 0.012 * rnd());
      for (let i = 0; i < 3 + 4 * k; i++) ring(rnd() ** 2 * 0.14, 1200 * 4 ** rnd(), 0.5 * rnd(), 0.004 + 0.01 * rnd());
    }, 0.0004)]);
  }
}
