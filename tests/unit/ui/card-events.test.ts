import { describe, expect, it } from 'vitest';
import { closesCard } from '../../../src/ui/card-events';

describe('closesCard (GDD 30 rule 6b)', () => {
  it.each(['timeOfDay', 'joined'] as const)('%s comes from outside the turn and leaves the card open', type => {
    expect(closesCard(type)).toBe(false);
  });

  it.each(['eventShown', 'chose', 'answered', 'action'] as const)('%s belongs to the card and leaves it open', type => {
    expect(closesCard(type)).toBe(false);
  });

  it.each(['moved', 'rolled', 'attribute', 'loopStarted', 'skipNext', 'kicked'] as const)('%s closes the card', type => {
    expect(closesCard(type)).toBe(true);
  });
});
