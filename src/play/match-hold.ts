// The pause for everyone in an online room (design/gdd/room-roles.md, GDD 28 rules 3, 6, 7 and
// 10) as one screen lives it: whether it stands still, the countdown when the match goes on, and
// when the host must let the room server hear of the room. The pause itself is the director's
// (GDD 1 rule 12), the same on every replica; here is only what each screen does about it. Pure.
//
//   state        meaning                                     leaves when
//   ───────────  ──────────────────────────────────────────  ───────────────────────────────
//   'running'    the match moves                             the director pauses
//   'held'       everybody waits                             the director resumes
//   'resuming'   3, 2, 1: still, about to go on              the count ends, or a new pause

export type HoldState = 'running' | 'held' | 'resuming';

/** The pace of a pause, from data/config.json's `network` block. */
export interface HoldTiming {
  /** The countdown before the match goes on; 0 goes on at once. */
  readonly resumeSeconds: number;
  /** How often the host lets the server hear of a paused room. */
  readonly pauseAliveSeconds: number;
}

/** What a step of the screen must do. */
export interface HoldStep {
  /** True while the match on this screen does not move. */
  readonly still: boolean;
  /** True when the state has just changed: the screen draws itself again. */
  readonly changed: boolean;
  /** True when the host must send something, or the server would close a silent room. */
  readonly alive: boolean;
}

/** A guest who comes into a paused match draws the table for this long before it stands still too. */
const ARRIVE_SECONDS = 1;
/** Steps of 1/60 do not add up to whole seconds: less than this is no time. */
const NO_TIME = 1e-6;

/** One screen's pause. A new one for every match. */
export class MatchHold {
  private now: HoldState = 'running';
  private left = 0;
  private silent = 0;
  private arriving: number;

  /** @param paused whether the match was already paused when this screen came to it. */
  constructor(private readonly timing: HoldTiming, paused = false) {
    this.arriving = paused ? ARRIVE_SECONDS : 0;
  }

  /** Where this screen is (see the table above). */
  get state(): HoldState { return this.now; }

  /** The number to show while the match is about to go on: 3, 2, 1; null otherwise. */
  get count(): number | null { return this.now === 'resuming' ? Math.ceil(this.left - NO_TIME) : null; }

  /** Advances by `dt` seconds; `paused` is the director's own state now. */
  step(dt: number, paused: boolean): HoldStep {
    const was = this.now;
    if (paused) {
      if (was !== 'held') { this.now = 'held'; this.silent = 0; }
      this.silent += dt;
      const alive = this.silent >= this.timing.pauseAliveSeconds;
      if (alive) this.silent = 0;
      const still = this.arriving <= 0;
      this.arriving -= dt;
      return { still, changed: was !== 'held', alive };
    }
    this.arriving = 0;
    if (was === 'held') { this.now = 'resuming'; this.left = this.timing.resumeSeconds; }
    else if (was === 'resuming') this.left -= dt;
    if (this.now === 'resuming' && this.left <= NO_TIME) this.now = 'running';
    return { still: this.now === 'resuming', changed: this.now !== was, alive: false };
  }
}
