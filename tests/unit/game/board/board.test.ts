import { describe, expect, it } from 'vitest';
import { walk } from '../../../../src/game/board';

describe('walk', () => {
  it('walks forward tile by tile', () => {
    expect(walk(10, true, 2, 3)).toEqual({ path: [3, 4, 5], to: 5, bounced: false });
  });

  it('walks back and never goes below the start', () => {
    expect(walk(10, true, 2, -5)).toEqual({ path: [1, 0], to: 0, bounced: false });
  });

  it('bounces back from the finish when the finish must be exact', () => {
    expect(walk(10, true, 8, 4)).toEqual({ path: [9, 10, 9, 8], to: 8, bounced: true });
  });

  it('stops on the finish when the finish need not be exact', () => {
    expect(walk(10, false, 8, 4)).toEqual({ path: [9, 10], to: 10, bounced: false });
  });
});
