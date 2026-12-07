// The frame-rate display (design/gdd/performance.md, rule 12): how many frames the table drew
// in the last window, and the longest gap between two of them. Pure: the times come in, so
// the tests feed it any frame pattern.

/** What the display reads after a window. */
export interface FpsReading {
  /** Frames drawn per second in the window, rounded. */
  readonly fps: number;
  /** The longest frame in the window, in milliseconds, rounded. */
  readonly worstMs: number;
  /** True when the idle cap held frames back (nothing moved): the low number is on purpose. */
  readonly idle: boolean;
}

/** Counts drawn frames over windows of `windowSeconds`; a reading comes out at the end of each. */
export class FpsMeter {
  private time = 0;
  private drawn = 0;
  private worst = 0;
  private sinceDraw = 0;
  private skipped = false;
  private last: FpsReading | null = null;

  constructor(private readonly windowSeconds: number) {}

  /**
   * One tick of the loop.
   * @param dt seconds since the last tick.
   * @param drew whether the table was drawn on this tick.
   * @returns the new reading when a window closes, else null.
   */
  add(dt: number, drew: boolean): FpsReading | null {
    this.time += dt;
    this.sinceDraw += dt;
    if (drew) {
      this.drawn++;
      this.worst = Math.max(this.worst, this.sinceDraw);
      this.sinceDraw = 0;
    } else {
      this.skipped = true;
    }
    if (this.time < this.windowSeconds - 1e-9) return null; // 30 × 1/60 adds up to 0.4999…
    this.last = { fps: Math.round(this.drawn / this.time), worstMs: Math.round(this.worst * 1000), idle: this.skipped };
    this.time = 0;
    this.drawn = 0;
    this.worst = 0;
    this.skipped = false;
    return this.last;
  }

  /** The last reading, or null before the first window closes. */
  get reading(): FpsReading | null { return this.last; }
}
