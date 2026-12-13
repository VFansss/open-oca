// The host's nudge (GDD 6 rule 8c): when a seat played on another device keeps the match
// waiting for `seconds`, the host may move it on. This only times the wait; main.ts says who
// waits and what the host does. Pure: no DOM, no clock of its own.

/** Times how long the same wait has lasted. */
export class StallWatch {
  private key: string | null = null;
  private waited = 0;

  /** `seconds`: how long a wait lasts before it counts as stalled (data/config.json). */
  constructor(private readonly seconds: number) {}

  /**
   * Advances by `dt` seconds. `wait` names what the match waits for (a seat and where in the
   * match), or null when it waits for nobody on another device. True once that same wait has
   * lasted `seconds`.
   */
  step(dt: number, wait: string | null): boolean {
    if (wait !== this.key) { this.key = wait; this.waited = 0; }
    if (wait === null) return false;
    this.waited += dt;
    return this.waited >= this.seconds - 1e-9;
  }
}
