// design/gdd/camera.md, rule 8: the player's zoom (wheel and pinch), kept as a logarithm.
import { describe, expect, it } from 'vitest';
import { pinchZoom, wheelZoom, zoomBy } from '../../../src/world/components/zoom';

const RANGE = { min: 0.5, max: 2 };

describe('zoomBy', () => {
  it('adds the step to the zoom', () => {
    expect(zoomBy(0, 0.2, RANGE)).toBeCloseTo(0.2);
  });

  it('stops at the nearest the camera may come (min)', () => {
    expect(Math.exp(zoomBy(0, -5, RANGE))).toBeCloseTo(0.5);
  });

  it('stops at the farthest the camera may go (max)', () => {
    expect(Math.exp(zoomBy(0, 5, RANGE))).toBeCloseTo(2);
  });

  it('in and out by the same step come back to where they started', () => {
    expect(zoomBy(zoomBy(0, 0.3, RANGE), -0.3, RANGE)).toBeCloseTo(0);
  });
});

describe('wheelZoom', () => {
  it('wheel down moves away, wheel up comes closer', () => {
    expect(wheelZoom(100, 0, 0.001)).toBeCloseTo(0.1);
    expect(wheelZoom(-100, 0, 0.001)).toBeCloseTo(-0.1);
  });

  it('a wheel counting lines counts 16 pixels a line', () => {
    expect(wheelZoom(3, 1, 0.001)).toBeCloseTo(0.048);
  });
});

describe('pinchZoom', () => {
  it('fingers moving apart come closer', () => {
    expect(pinchZoom(100, 200)).toBeLessThan(0);
  });

  it('fingers moving together move away', () => {
    expect(pinchZoom(200, 100)).toBeGreaterThan(0);
  });

  it('a distance too small to measure gives no step', () => {
    expect(pinchZoom(0, 100)).toBe(0);
  });
});
