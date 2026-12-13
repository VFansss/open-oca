// The hidden switch of the debug mode (design/gdd/screens.md rule 5d): the game version in the
// main menu tapped `count` times within `windowSeconds`. Pure: the caller gives the times.

/** Counts taps in a sliding window; fires once on the last tap and starts over. */
export class TapCounter {
  private taps: number[] = [];

  /**
   * @param count the taps needed in a row (data/config.json `debug.taps`)
   * @param windowSeconds the longest they may take, first to last (`debug.tap_window_seconds`)
   */
  constructor(private readonly count: number, private readonly windowSeconds: number) {}

  /** One tap at `nowMs`; true when it is the one that completes the count. */
  tap(nowMs: number): boolean {
    const from = nowMs - this.windowSeconds * 1000;
    this.taps = this.taps.filter(t => t > from);
    this.taps.push(nowMs);
    if (this.taps.length < this.count) return false;
    this.taps = [];
    return true;
  }
}
