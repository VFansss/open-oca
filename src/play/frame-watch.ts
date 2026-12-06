// Frame timing on screen (design/gdd/performance.md): the hint that suggests the
// performance mode when a match stutters (rule 10), and the idle frame cap (rule 8).
// Plain functions of frame times, so the tests run without a page.

/** When the hint is asked for: the 95th percentile of the first `windowSeconds` of a match above `p95Ms`. */
export interface FrameWatchTuning {
  readonly windowSeconds: number;
  readonly p95Ms: number;
}

/** Watches the first seconds of each match and asks for the hint once per visit. */
export class FrameWatch {
  private frames: number[] = [];
  private elapsed = 0;
  private decided = false;
  private shown = false;

  constructor(private readonly tuning: FrameWatchTuning) {}

  /** Starts measuring again, for a new match. A hint already shown is never shown again. */
  restart(): void {
    this.frames = [];
    this.elapsed = 0;
    this.decided = false;
  }

  /** Adds a frame of `dt` seconds; true exactly once, when the hint should show. */
  add(dt: number): boolean {
    if (this.decided || this.shown) return false;
    this.frames.push(dt);
    this.elapsed += dt;
    if (this.elapsed < this.tuning.windowSeconds) return false;
    this.decided = true;
    const sorted = [...this.frames].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    this.shown = p95 * 1000 > this.tuning.p95Ms;
    return this.shown;
  }
}

/** True when a frame should be drawn: always while something moves, at most `idleFps` a second while idle. */
export function drawDue(idle: boolean, sinceLastDraw: number, idleFps: number): boolean {
  return !idle || sinceLastDraw >= 1 / idleFps - 1e-4;
}
