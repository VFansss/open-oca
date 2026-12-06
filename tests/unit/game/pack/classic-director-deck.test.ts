// Post-prototype request 5 (design/gdd/systems-index.md): in the openoca pack the
// director never singles one player out; its events hit or help everyone.
import { describe, expect, it } from 'vitest';
import { classicPack } from '../fixtures';

describe('the openoca director group', () => {
  it('targets every player with every event', () => {
    const director = classicPack().events.get('director')!;
    expect(director.length).toBeGreaterThan(0);
    expect(director.filter(e => e.target !== 'all').map(e => e.id)).toEqual([]);
  });
});
