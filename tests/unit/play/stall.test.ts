// The host's nudge (GDD 6 rule 8c): a seat on another device that keeps the match waiting
// `seconds` lets the host move it on.
import { describe, expect, it } from 'vitest';
import { StallWatch } from '../../../src/play/stall';

describe('StallWatch', () => {
  it('says stalled once the same wait has lasted the seconds, not before', () => {
    const w = new StallWatch(10);
    for (let i = 0; i < 9; i++) expect(w.step(1, 'p1@40')).toBe(false);
    expect(w.step(1, 'p1@40')).toBe(true);
    expect(w.step(1, 'p1@40')).toBe(true);
  });

  it('starts again when the wait changes or stops', () => {
    const w = new StallWatch(10);
    for (let i = 0; i < 9; i++) w.step(1, 'p1@40');
    expect(w.step(1, 'p1@41')).toBe(false); // the seat acted: a new wait
    for (let i = 0; i < 8; i++) w.step(1, 'p1@41');
    expect(w.step(1, null)).toBe(false); // nobody on another device waits
    expect(w.step(1, 'p1@41')).toBe(false);
  });
});
