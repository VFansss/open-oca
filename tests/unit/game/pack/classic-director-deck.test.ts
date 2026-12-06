// Post-prototype request 5 (design/gdd/systems-index.md): in the openoca pack the
// director never singles one player out; its events hit or help everyone.
import { describe, expect, it } from 'vitest';
import { classicPack } from '../fixtures';

describe('the classic pack director deck', () => {
  it('targets every player with every event', () => {
    const pack = classicPack();
    const lone = pack.cards[pack.director_deck].filter(c => c.target !== 'all').map(c => c.id);
    expect(lone).toEqual([]);
  });
});
