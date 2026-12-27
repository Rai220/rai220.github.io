import { abs, clamp, exp, floor, max, min, mix, mod, round } from "./math";
import { RATE } from "./timbre";
import TimbreWorker from "./timbre.worker?worker";

/**
 * The score: seven places, a few chords in each, written for the same five players from low to high
 * as MIDI numbers. D is home everywhere, and the top line walks down from A5. By the water the five
 * become the first five overtones of a single D, tuned pure, so nothing beats against anything.
 */
const CHORDS = [
  [[50, 57, 64, 71, 76], [50, 59, 64, 71, 80], [50, 57, 66, 73, 81], [50, 57, 64, 73, 78]],
  [[50, 57, 64, 69, 78], [47, 54, 62, 69, 76], [43, 50, 59, 69, 74], [45, 52, 59, 69, 73]],
  [[50, 57, 67, 72, 76], [50, 57, 66, 71, 74], [50, 55, 67, 71, 74], [45, 55, 64, 72, 76]],
  [[38, 57, 60, 67, 72], [38, 59, 62, 67, 74], [38, 57, 64, 67, 72], [41, 57, 60, 64, 69]],
  [[46, 53, 62, 69, 72], [45, 53, 60, 69, 72], [43, 50, 58, 65, 69], [38, 53, 57, 64, 69]],
  [[38, 50, 58, 62, 65], [39, 46, 58, 62, 67], [41, 53, 57, 60, 67], [38, 50, 57, 60, 65]],
  [[38, 50, 57.02, 62, 64.04], [38, 50, 57.02, 62, 65.86]],
];
const LAKE = 6;
/** Master level. At 1 every place plays at about -22 LUFS, some 8 dB below an ordinary video: company for reading. */
const MASTER = 1;
/** Every place on the way down lowers one more note of the scale by a semitone: G#, C#, F#, B, E. By the lake they are back. */
const scale = (place: number) => [0, 2, 4, 6, 7, 9, 11].map((v, i) => v - +(place < LAKE && [3, 6, 2, 5, 1].slice(0, place).includes(i)));
/**
 * The theme, in steps of that scale: a big drop, a small bump, and home, like the loss in the corner
 * of the page. A E F# D by day, A E F D towards the night. Only the lake adds the last, lowest note.
 */
const THEME = [0, -3, -2, -4, -11],
  RHYTHM = [1.5, 0.6, 0.9, 2.4];
/** Wind chimes are cut once and cannot follow the harmony, so they keep to notes every chord there likes. */
const CHIMES = [74, 69, 79, 81, 76, 67, 86, 74];

// The mixing desk. One digit, 0..9, for each place: dawn, morning, noon, gold, dusk, night, lake.
const WIND = "9435410",
  WHISTLE = "9311300",
  HISS = "2129300",
  FIRE = "0000090",
  /** How bright all the music is, and how many players, from the top, have glass instead of strings. */
  TONE = "8594323",
  GLASS = "3140123",
  /** How loud each player is. */
  PLAYERS = ["45577", "78875", "52589", "88765", "67776", "88765", "55887"],
  /** Melody: length of a beat, rest after it, chance of a bell instead of the harp, a cello that sings the theme first. */
  BEAT = "5445669",
  REST = "6456789",
  BELL = "9291259",
  CELLO = "0004500",
  /** First note of the theme. */
  START = [81, 81, 86, 69, 69, 74, 69];

const dial = (row: string, p: number) => mix(+row[floor(p)], +row[min(LAKE, floor(p) + 1)], p % 1),
  speed = (note: number, base: number) => 2 ** ((note - base) / 12),
  rnd = Math.random,
  any = (n: number) => floor(rnd() * n);

export type Sound = ReturnType<typeof voice>;

/**
 * The voice of the world. Whoever knows where a sound comes from calls one of the short methods at
 * the end: `strength` is 0..1 with the distance already in it, `x` is the place across the picture,
 * -1 at the left edge and 1 at the right.
 */
export function voice(ctx: AudioContext) {
  const tape: Record<string, AudioBuffer> = {},
    quiet: Record<string, number> = {},
    out = new GainNode(ctx, { gain: 0 }),
    bus = new GainNode(ctx);
  // A limiter, then a soft ceiling below full scale for whatever is faster than the limiter.
  bus
    .connect(new DynamicsCompressorNode(ctx, { threshold: -10, knee: 8, ratio: 12 }))
    .connect(new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 2049 }, (_, i) => 0.86 * Math.tanh((i / 1024 - 1) / 0.86)) }))
    .connect(out)
    .connect(ctx.destination);
  const branch = (type: BiquadFilterType, frequency: number, Q: number, channelCount: number) => {
    const tone = new BiquadFilterNode(ctx, { type, frequency, Q, channelCount, channelCountMode: "explicit" }),
      level = new GainNode(ctx, { gain: 0 });
    // Otherwise the browser works out the filter again for every single sample.
    tone.frequency.automationRate = "k-rate";
    tone.connect(level).connect(bus);
    return { tone, hz: tone.frequency, gain: level.gain };
  };
  const music = branch("lowpass", 2000, 0.4, 2),
    gale = branch("lowpass", 400, 0.5, 2),
    whistle = branch("bandpass", 600, 9, 1),
    hiss = branch("highpass", 4200, 0.6, 1);
  music.gain.value = 1;

  const worker = new TimbreWorker();
  worker.onmessage = ({ data: [name, channels] }: MessageEvent<[string, Float32Array[]]>) => {
    if (!name) return worker.terminate();
    const buffer = (tape[name] = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: RATE }));
    channels.forEach((c, i) => buffer.copyToChannel(c, i));
    if (name === "air") {
      const air = new AudioBufferSourceNode(ctx, { buffer, loop: true });
      for (const part of [gale, whistle, hiss]) air.connect(part.tone);
      air.start();
    }
  };
  worker.postMessage(0);

  // Fades in and out; when all is quiet the audio device goes to sleep.
  let wanted = false,
    awake = false,
    sleep = 0;
  const wake = (): Promise<void> | undefined => {
    const on = wanted && !document.hidden,
      session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    const started = on && ctx.state !== "running" ? ctx.resume() : undefined;
    if (on === awake) return started;
    awake = on;
    // Whoever presses the button wants to hear something even when the iPhone is switched to silent.
    if (session) session.type = on ? "playback" : "auto";
    out.gain.setTargetAtTime(on ? MASTER : 0, ctx.currentTime, on ? 0.7 : wanted ? 0.05 : 0.35);
    clearTimeout(sleep);
    if (!on) sleep = window.setTimeout(() => ctx.suspend(), wanted ? 350 : 2200);
    return started;
  };
  // Calls and locked screens stop the context; it comes back with the page or with the next touch.
  for (const event of ["visibilitychange", "pointerup", "keydown"]) document.addEventListener(event, () => void wake()?.catch(() => {}));

  /** What each player is doing: his note, since when, how loud, and the handles to change it. */
  const choir: { note: number; base: number; at: number; level: number; source: AudioBufferSourceNode; gain: AudioParam }[] = [],
    due = [0, 0, 0, 0, 0];
  let place = -1,
    turn = 0,
    moved = -9,
    nextChord = 0,
    last = -1,
    gust = 0.4,
    aim = 0.6,
    nextGust = 0,
    tune: [note: number, gap: number, loud: number][] = [],
    fresh = true,
    nextNote = 0,
    lastNote = 0,
    nextSong = 0,
    nextDrip = 0,
    busy = 0;

  function exhale(v: (typeof choir)[0], now: number) {
    // Set, then cancel, then ramp: the gain stays continuous whenever the audio thread looks at it.
    v.gain.setValueAtTime(v.level * clamp((now - v.at) / 3), now);
    v.gain.cancelScheduledValues(now + 0.001);
    v.gain.linearRampToValueAtTime(0, now + 3.4);
    v.source.stop(now + 3.5);
    v.level = 0;
  }
  /** Players whose note stays keep playing it; the others change one after another. */
  function harmony(now: number, arrived: boolean) {
    const set = CHORDS[place];
    // By the lake the music converges: once it has arrived, it stays.
    turn = arrived ? 0 : place === LAKE ? 1 : (turn + 1) % (set.length + 1);
    if (!set[turn]) {
      // After a full round everybody rests and leaves the place to itself; then the theme comes back.
      nextChord = now + 9;
      nextNote = now + 10;
      tune = [];
      fresh = true;
      choir.forEach((v, k) => {
        exhale(v, now);
        due[k] = nextChord + 0.2 * k;
      });
      return;
    }
    nextChord = now + 13 + 5 * rnd();
    set[turn].forEach((note, k) => {
      const v = choir[k];
      if (!v || (v.level && v.note === note)) return;
      if (arrived && v.level && abs(note - v.note) < 3) {
        // The note that has to give way does not stop, it sinks into the next one.
        v.source.playbackRate.setTargetAtTime(speed(note, v.base), now + k * 0.12, 0.45);
        v.note = note;
      } else due[k] = now + [0.3, 1.6, 0.9, 2.5, 0][k] * (arrived ? 0.4 : 1);
    });
    if (turn || !+CELLO[place] || now < nextSong) return;
    nextSong = now + 13;
    [2.5, 4.9, 6.1, 7.8].forEach((t, i, all) => strike("cello", 0.024 * +CELLO[place], 0.3, speed(theme(0)[i], 65), 0, music.tone, now + t, now + (all[i + 1] ?? 99)));
    nextNote = max(nextNote, now + 14);
    fresh = false;
  }
  /** One player breathes out, rests, and breathes in on the note the chord gives him. */
  function breathe(k: number, now: number) {
    const old = choir[k],
      note = CHORDS[place][turn][k];
    let at = now;
    if (old?.level) {
      exhale(old, now);
      if (old.note !== note) at += 1.8;
      if (k && rnd() < 0.35) at += 3 * rnd();
    }
    const [name, base] = k > 4 - +GLASS[place] ? (["glass", 86] as const) : k < 2 ? (["basses", 50] as const) : (["strings", 74] as const),
      source = new AudioBufferSourceNode(ctx, { buffer: tape[name], loop: true, playbackRate: speed(note, base) }),
      node = new GainNode(ctx, { gain: 0 }),
      // Each round of chords swells towards home and recedes in the middle.
      level = 0.0155 * +PLAYERS[place][k] * (0.55 + 0.6 * rnd()) * [1, 0.85, 0.7, 0.9][turn];
    source.connect(node).connect(music.tone);
    source.onended = () => node.disconnect();
    source.start(at, rnd() * 5);
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(level, at + 3);
    choir[k] = { note, base, at, level, source, gain: node.gain };
    due[k] = at + [13, 9.7, 11.3, 8.3, 10.1][k] * (0.85 + 0.3 * rnd());
  }
  /** All notes of this place from low to high, and the theme in them, moved up or down by a few steps. */
  const ladder = () => Array.from({ length: 70 }, (_, i) => 36 + i).filter((n) => scale(place).includes(mod(n - 2, 12))),
    theme = (shift: number) => THEME.map((step) => ladder()[ladder().indexOf(START[place]) + shift + step]),
    /** Would this note rub against one that is being held? */
    rubs = (note: number) =>
      choir.some((v) => {
        const d = mod(round(note - v.note), 12);
        return d === 1 || (d === 11 && note < v.note);
      });
  /** Strikes a note on glass or on the harp, with the sample that was made nearest to it. */
  function pluck(note: number, glass: boolean, level: number, x: number, until = 0, fade?: number) {
    const wide = glass ? 14 : 12,
      i = clamp(round((note - 57) / wide), 0, 2);
    strike((glass ? "glass" : "harp") + i, level, x, speed(note, 57 + wide * i), 0, music.tone, ctx.currentTime, until, fade);
  }
  /** Plays the whole theme on arrival, later parts of it from other steps of the scale. */
  function sing(now: number) {
    if (!tune.length) {
      const full = fresh || rnd() < 0.3,
        from = full ? 0 : any(3),
        to = full ? (place === LAKE ? 5 : 4) : from + 1 + any(2),
        notes = theme(fresh || place === LAKE ? 0 : [0, 0, -2, -3, -4, 1][any(6)]);
      for (let i = from; i < to; i++) tune.push([notes[i], i < to - 1 ? RHYTHM[i] * +BEAT[place] * (0.11 + 0.02 * rnd()) : +REST[place] * (0.8 + 0.7 * rnd()), 1 - 0.12 * i]);
      fresh = false;
    }
    const [step, gap, loud] = tune.shift()!,
      // A held note of the same name sets the exact pitch.
      note = choir.find((v) => abs(v.note - step) < 0.5)?.note ?? step;
    // A note that would rub against a held one is left out, and one that would rub against the next is damped in time.
    if (!rubs(note)) pluck(note, rnd() * 9 < +BELL[place], loud * (0.7 + 0.5 * rnd()) * 0.08, rnd() * 0.8 - 0.4, tune[0] && abs(tune[0][0] - note) < 2 ? now + gap : 0);
    lastNote = now;
    nextNote = now + gap;
  }

  /**
   * Plays a sample once. `gap` keeps a crowd of the same small sounds from turning into a rattle;
   * `until` damps the note early, within about three times `fade` seconds.
   */
  function strike(name: string, level: number, x: number, playbackRate = 1, gap = 0, to: AudioNode = bus, at = ctx.currentTime, until = 0, fade = 0.2) {
    if (!tape[name] || !wanted || busy > 20 || level < 0.004 || at < quiet[name]) return;
    if (gap) quiet[name] = at + gap;
    const source = new AudioBufferSourceNode(ctx, { buffer: tape[name], playbackRate }),
      node = new GainNode(ctx, { gain: level }),
      pan = new StereoPannerNode(ctx, { pan: clamp(x, -1, 1) * 0.6 });
    source.connect(node).connect(pan).connect(to);
    busy++;
    source.onended = () => {
      pan.disconnect();
      busy--;
    };
    source.start(at);
    if (until) {
      node.gain.setTargetAtTime(0, until, fade);
      source.stop(until + 6 * fade);
    }
  }

  const drip = (strength: number, x: number) => strike("drop", 0.075 * strength, x, speed([74, 81, 78][any(3)], 79));

  const api = {
    /** On or off. Fails where there is nothing to hear it with. */
    async play(on: boolean) {
      wanted = on;
      try {
        await wake();
      } catch (silent) {
        wanted = false;
        throw silent;
      }
    },
    /** Every frame: where the reader is (0 dawn .. 5 night, 6 the lake) and how fast the camera flies, 0..1. */
    follow(p: number, rush: number) {
      const now = ctx.currentTime,
        dt = min(1, now - last);
      if (dt < 0.09) return;
      last = now;
      // Gusts rise faster than they die away.
      if (now > nextGust) {
        aim = rnd() ** 1.5;
        nextGust = now + 1.2 + 3.6 * rnd();
      }
      gust += (aim - gust) * (1 - exp(-dt * (aim > gust ? 1.2 : 0.5)));
      const ease = (a: AudioParam, v: number, s = 0.15) => a.setTargetAtTime(v, now, s),
        wind = (dial(WIND, p) / 9) * (0.25 + 0.75 * gust) + 0.6 * clamp(rush),
        fire = dial(FIRE, p) / 9;
      ease(gale.hz, 260 + 700 * wind);
      ease(gale.gain, 0.26 * wind + fire * 0.08 * (0.6 + 0.4 * rnd()));
      ease(whistle.hz, 520 + 380 * gust);
      ease(whistle.gain, 0.013 * dial(WHISTLE, p) * wind * gust);
      ease(hiss.gain, 0.0025 * dial(HISS, p) * (0.4 + 0.6 * gust));
      ease(music.hz, 550 * dial(TONE, p) * (0.85 + 0.3 * gust), 1);
      if (rnd() < fire * 0.3) api.crackle(fire * rnd() ** 3, 0.3);
      if (p > 5.6 && now > nextDrip && rnd() < 0.006) drip(0.4 + 0.6 * rnd(), rnd() * 1.6 - 0.8);

      if (abs(p - place) > 0.55 && now > moved + 1.5) {
        moved = now;
        place = round(p);
        tune = [];
        fresh = true;
        nextNote = now + 1.2;
        harmony(now, true);
      } else if (now > nextChord) harmony(now, false);
      if (tape.glass) due.forEach((t, k) => now > t && breathe(k, now));
      if (now > nextNote && tape.harp2) sing(now);
    },
    /** A boot takes weight. While he walks, his steps play the melody. */
    step(ground: "snow" | "gravel" | "sand", strength: number, x: number) {
      strike(ground + any(3), (ground === "sand" ? 0.08 : 0.15) * strength * (0.7 + 0.5 * rnd()), x, 0.9 + 0.2 * rnd());
      const now = ctx.currentTime;
      if (nextNote < now + 2.5 && now > lastNote + 0.55) sing(now);
    },
    /** Letter 0..19 of the name is touched: glass, rising along each row. Five notes to the octave, so a whole sweep may ring together. */
    chime(letter: number, x: number) {
      const goal = 62 + (letter % 10) * 2.4 + (letter < 10 ? 7 : 0),
        free = ladder().filter((n) => [0, 2, 4, 7, 9].includes(mod(n - 2, 12)) && !rubs(n));
      pluck(free.sort((a, b) => abs(a - goal) - abs(b - goal))[0], true, 0.03 + 0.015 * rnd(), x, ctx.currentTime + 0.7, 0.35);
    },
    /** The wind moves the chimes next to work `i`: one tube, often a second one right after it. */
    chimes(i: number, strength: number, x: number) {
      for (let k = 0; k < 1 + any(3); k++)
        setTimeout(() => strike("tube", 0.05 * strength * (0.3 + 0.7 * rnd()), x, speed(CHIMES[(i + k * 3) % 8], 76)), k * (90 + 240 * rnd()));
    },
    /** One ball touches another. */
    knock(strength: number, x: number) {
      const note = choir[1 + any(4)]?.note ?? 62;
      strike("knock", 0.075 * strength * (0.6 + 0.4 * rnd()), x, speed(note + (note < 66 ? 12 : 0), 76), 0.03);
    },
    /** A tile falls into its place. */
    tile: (strength: number, x: number) => strike("tile", 0.08 * strength * (0.4 + 0.6 * rnd()), x, 0.85 + 0.4 * rnd(), 0.045),
    /** Water drips into water. The lake drips by itself until someone calls this for drops one can see. */
    drop(strength: number, x: number) {
      nextDrip = ctx.currentTime + 90;
      drip(strength, x);
    },
    /** A log cracks in the fire. */
    crackle: (strength: number, x: number) => strike("crackle" + any(3), 0.25 * strength, x, 0.7 + 0.7 * rnd()),
  };
  return api;
}
