import { describe, expect, it } from 'vitest';
import { walk } from '../../../../src/game/board';

describe('walk', () => {
  it('walks forward tile by tile', () => {
    expect(walk(10, true, 2, 3)).toEqual({ path: [3, 4, 5], to: 5, bounced: false, laps: 0 });
  });

  it('walks back and never goes below the start', () => {
    expect(walk(10, true, 2, -5)).toEqual({ path: [1, 0], to: 0, bounced: false, laps: 0 });
  });

  it('bounces back from the finish when the finish must be exact', () => {
    expect(walk(10, true, 8, 4)).toEqual({ path: [9, 10, 9, 8], to: 8, bounced: true, laps: 0 });
  });

  it('stops on the finish when the finish need not be exact', () => {
    expect(walk(10, false, 8, 4)).toEqual({ path: [9, 10], to: 10, bounced: false, laps: 0 });
  });
});

describe('walk on a board that wraps (GDD 34, rules 1-3)', () => {
  it('goes from the last tile to tile 1 and counts the lap', () => {
    expect(walk(42, true, 40, 5, true)).toEqual({ path: [41, 42, 1, 2, 3], to: 3, bounced: false, laps: 1 });
  });

  it('leaves the start on tile 1 like any walk', () => {
    expect(walk(42, true, 0, 3, true)).toEqual({ path: [1, 2, 3], to: 3, bounced: false, laps: 0 });
  });

  it('goes back from tile 1 to the last tile without taking a lap away', () => {
    expect(walk(42, true, 2, -4, true)).toEqual({ path: [1, 42, 41, 40], to: 40, bounced: false, laps: 0 });
  });

  it('counts every lap of a long walk', () => {
    expect(walk(3, true, 2, 7, true).laps).toBe(2);
    expect(walk(3, true, 2, 7, true).to).toBe(3);
  });

  it('a board that does not wrap has no laps', () => {
    expect(walk(10, true, 2, 3).laps).toBe(0);
  });
});
