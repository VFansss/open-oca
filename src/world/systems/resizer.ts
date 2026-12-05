// Keeps the 3D view the size of the window.

/** Calls `apply` with the window's size now and on every resize. */
export class Resizer {
  /** @param apply resizes whatever draws (and redraws it) */
  constructor(private readonly apply: (width: number, height: number) => void) {
    addEventListener('resize', () => this.fit());
  }

  /** Applies the current window size. */
  fit(): void {
    this.apply(innerWidth, innerHeight);
  }
}
