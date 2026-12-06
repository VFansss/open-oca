// The frame loop: three.js's Timer, a fixed simulation step, frame time clamped.
// Not renderer.setAnimationLoop: each match makes a new renderer, and the loop
// must outlive it.

import { Timer } from 'three';

/** A clock in seconds (the page's own, or one a check injected). */
export interface LoopClock {
  now(): number;
}

/** Runs `step` at a fixed rate and `draw` once per frame, with the frame's length in seconds. */
export class Loop {
  private readonly timer = new Timer(); // r179+: Timer is in core; Clock is deprecated (r183)
  private last: number;
  private acc = 0;

  /**
   * @param clock where the time comes from
   * @param stepSeconds the fixed simulation step
   * @param step one step of the game
   * @param draw draws the current state
   */
  constructor(
    private readonly clock: LoopClock,
    private readonly stepSeconds: number,
    private readonly step: () => void,
    private readonly draw: (dt: number) => void,
  ) {
    this.timer.connect(document);
    this.last = clock.now();
  }

  /** Runs the steps the elapsed time owes (at most 0.25 s of them), then draws. */
  tick(): void {
    this.last = this.clock.now();
    this.timer.update(this.last * 1000);
    const dt = this.timer.getDelta();
    this.acc += Math.min(dt, 0.25);
    while (this.acc >= this.stepSeconds) { this.step(); this.acc -= this.stepSeconds; }
    this.draw(dt);
  }

  /** Starts ticking on every animation frame, with a 50 ms fallback while frames stall on a visible page. */
  start(): void {
    this.timer.update(this.clock.now() * 1000);
    const frame = (): void => { this.tick(); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    setInterval(() => this.fallback(), 50);
  }

  private fallback(): void {
    if (document.visibilityState === 'visible' && this.clock.now() - this.last > 0.1) this.tick();
  }
}
