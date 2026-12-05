import { describe, expect, it } from 'vitest';
import { makeRng, pick, randInt } from '../../../../src/game/rng';

describe('makeRng', () => {
  it('repeats the same numbers for the same seed', () => {
    // Arrange
    const a = makeRng(7), b = makeRng(7);
    // Act
    const first = [a(), a(), a()];
    // Assert
    expect([b(), b(), b()]).toEqual(first);
    expect(first.every(n => n >= 0 && n < 1)).toBe(true);
  });
});

describe('randInt', () => {
  it('stays within both bounds over many draws', () => {
    const rng = makeRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 600; i++) seen.add(randInt(rng, 1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('handles negative ranges', () => {
    const rng = makeRng(5);
    for (let i = 0; i < 100; i++) {
      const v = randInt(rng, -4, -1);
      expect(v).toBeGreaterThanOrEqual(-4);
      expect(v).toBeLessThanOrEqual(-1);
    }
  });
});

describe('pick', () => {
  it('throws on an empty list', () => {
    expect(() => pick(makeRng(1), [])).toThrow();
  });
});
