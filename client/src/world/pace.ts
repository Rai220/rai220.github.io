/**
 * Keeps the picture as sharp as this machine can draw it in time. It watches frame times, never the name
 * of the device. A slow stretch lowers the sharpness within a second or two, a long calm one probes for
 * more. A level that turned out too much is remembered and tried again later, less and less often. When
 * fewer pixels do not help, something else sets the rhythm: a phone that saves power shows thirty pictures
 * a second however little there is to draw. Then sharpness comes back and that rhythm counts as in time.
 */
export class Pace {
  /** Picture elements per CSS pixel. */
  sharp: number;
  /** The least that was too much. */
  private ceiling: number;
  /** The last level that was drawn in time for a while. */
  private good = 0;
  /** Seconds a frame may take. */
  private beat = 1 / 60;
  private times: number[] = [];
  private spent = 0;
  /** Slow stretches in a row. */
  private late = 0;
  /** Stretches in a row in which a few pictures were missing. */
  private loose = 0;
  /** Seconds without either. */
  private calm = 0;
  /** Seconds of calm at the ceiling, and how many it takes to doubt it. */
  private rest = 0;
  private wait = 15;
  /** Where the current way down began: how sharp, and how slow. */
  private from: { sharp: number; time: number } | null = null;

  constructor(
    private cap: number,
    private start: number,
    private floor: number,
  ) {
    this.sharp = Math.min(cap, start);
    this.ceiling = cap;
  }
  /** Frame times from before there was anything to draw show how fast this screen is at best. */
  idle(times: number[]) {
    if (times.length > 7) this.beat = Math.min(1 / 20, Math.max(this.beat, times.sort((a, b) => a - b)[times.length >> 2]));
  }
  /** The window has moved to another screen or was zoomed: `finer` tells how many old CSS pixels a new one covers. */
  screen(cap: number, finer: number) {
    this.sharp = Math.min(cap, Math.max(this.start, this.sharp * finer));
    this.cap = this.ceiling = cap;
    this.wait = 15;
    this.good = this.late = this.loose = this.calm = this.rest = this.spent = 0;
    this.times = [];
    this.from = null;
  }

  /** Takes the time of one frame and tells whether the sharpness has changed. */
  frame(seconds: number): boolean {
    const { times, sharp } = this;
    this.spent += seconds;
    // On a struggling GPU twelve frames may take several seconds. Six are
    // enough to distinguish sustained overload from a single compilation stall.
    if (times.push(seconds) < 24 && (times.length < 12 || this.spent < 0.6) && (times.length < 6 || this.spent < 1)) return false;
    // The average, because a machine that misses every third picture is late although most of them are in time.
    // The two longest do not count: single hiccups come from elsewhere.
    times.sort((a, b) => a - b);
    const n = times.length - 2,
      time = times.slice(0, n).reduce((a, b) => a + b) / n,
      spent = this.spent,
      mean = spent / times.length;
    this.times = [];
    this.spent = 0;
    if (time > this.beat * 1.09) {
      this.calm = this.rest = 0;
      this.late++;
      // A little late may be an accident, twice in a row is not.
      if (this.late > 1 || time > this.beat * 1.5) this.lower(time, mean);
    } else if (times[n] > this.beat * 1.15) {
      // Nearly in time, with a picture missing now and then. If that goes on, a small step ends it.
      this.calm = this.rest = this.late = 0;
      this.loose = mean > this.beat * 1.05 ? this.loose + 1 : 0;
      if (this.loose > 2) this.lower(time, mean);
    } else {
      this.late = this.loose = 0;
      // The rhythm may quicken again, but nobody needs more than sixty.
      if (time < this.beat * 0.8) this.beat = Math.max(1 / 60, time);
      this.raise(spent);
    }
    return Math.abs(this.sharp - sharp) > 0.005;
  }

  private lower(time: number, mean: number) {
    const { sharp, floor, beat } = this;
    this.loose = 0;
    this.from ??= { sharp, time };
    const { from } = this;
    if (time < 1 / 18 && from.sharp > floor && sharp < Math.max(floor * 1.01, from.sharp * 0.7) && time > from.time * 0.92) {
      // Half the pixels and not a bit faster: it is not the pixels.
      this.beat = mean;
      this.sharp = from.sharp;
      this.ceiling = this.cap;
      this.from = null;
      this.late = 0;
      return;
    }
    // A probe that failed: back to where it was calm. It takes longer until the next one.
    if (sharp > this.ceiling) this.wait = Math.min(240, this.wait * 2);
    this.ceiling = Math.min(this.ceiling, sharp * 0.96);
    const step = this.good && this.good < sharp && this.late < 3 ? this.good / sharp : Math.min(0.94, Math.sqrt(beat / time)) * (this.late > 2 ? 0.85 : 1);
    this.sharp = Math.max(floor, sharp * Math.max(0.72, step));
    if (this.sharp < this.good) this.good = 0;
  }
  private raise(spent: number) {
    this.calm += spent;
    this.rest += spent;
    if (this.calm > 1.5) {
      this.from = null;
      this.good = this.sharp;
    }
    if (this.calm < 4) return;
    // Held: whatever was too much before may have been somebody else's fault.
    if (this.sharp > this.ceiling) {
      this.ceiling = this.sharp;
      this.wait = 4;
    }
    const goal = this.rest > this.wait ? this.cap : this.ceiling;
    if (this.sharp >= goal) return;
    this.sharp = Math.min(goal, this.sharp * 1.12);
    this.calm = this.rest = 0;
  }
}
