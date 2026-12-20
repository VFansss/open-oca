// design/gdd/camera.md, rule 8: the player's zoom. Kept as a logarithm, so zooming in and out
// by the same amount are symmetric, and the way back to the focus shrinks it like the turn.

/** The zoom's bounds, as camera-distance factors (1 = the configured distance). */
export interface ZoomRange { min: number; max: number }

/**
 * Adds `delta` (a logarithm: positive moves away, negative comes closer) to the zoom `log`,
 * kept between `ln(min)` and `ln(max)`.
 */
export function zoomBy(log: number, delta: number, range: ZoomRange): number {
  return Math.min(Math.log(range.max), Math.max(Math.log(range.min), log + delta));
}

/**
 * The zoom step of a wheel event: `deltaY` scaled by `speed` per pixel. A wheel that counts
 * lines (`deltaMode` 1) counts 16 pixels a line, one that counts pages (2) 800 pixels a page.
 * Wheel down (positive) moves away.
 */
export function wheelZoom(deltaY: number, deltaMode: number, speed: number): number {
  const px = deltaMode === 1 ? 16 : deltaMode === 2 ? 800 : 1;
  return deltaY * px * speed;
}

/**
 * The zoom step of a pinch: two fingers that move apart come closer, together move away.
 * Zero while either distance is too small to measure.
 */
export function pinchZoom(before: number, after: number): number {
  return before < 1 || after < 1 ? 0 : Math.log(before / after);
}
