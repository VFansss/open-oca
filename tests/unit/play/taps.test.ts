// design/gdd/screens.md rule 5d: tapping the game version many times in a row turns the
// hidden debug mode on or off. The counter is pure: the times come from the caller.
import { describe, expect, it } from 'vitest';
import { TapCounter } from '../../../src/play/taps';

const COUNT = 7, WINDOW = 3;

describe('the version tap counter', () => {
  it('fires on the seventh tap inside the window, not before', () => {
    const c = new TapCounter(COUNT, WINDOW);
    const fired = Array.from({ length: COUNT }, (_, i) => c.tap(i * 200));
    expect(fired).toEqual([false, false, false, false, false, false, true]);
  });

  it('starts over after firing', () => {
    const c = new TapCounter(COUNT, WINDOW);
    for (let i = 0; i < COUNT; i++) c.tap(i * 100);
    expect(c.tap(COUNT * 100)).toBe(false);
  });

  it('forgets taps older than the window', () => {
    const c = new TapCounter(COUNT, WINDOW);
    for (let i = 0; i < COUNT - 1; i++) c.tap(i * 100);
    // A long pause: the earlier taps no longer count.
    expect(c.tap(10_000)).toBe(false);
    for (let i = 1; i < COUNT - 1; i++) expect(c.tap(10_000 + i * 100)).toBe(false);
    expect(c.tap(10_000 + (COUNT - 1) * 100)).toBe(true);
  });
});
