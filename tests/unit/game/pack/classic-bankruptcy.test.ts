// Cross-review S-1 (user decision 2026-12-06): going bankrupt in the well takes the
// pawn out and back to the start, written as pack data, not as an engine rule.
import { describe, expect, it } from 'vitest';
import { classicPack } from '../fixtures';

describe('the openoca bankruptcy event', () => {
  it('frees the pawn from its trap before sending it to the start', () => {
    const bankrupt = classicPack().events.get('bankruptcy')!.find(e => e.id === 'bankrupt')!;
    const types = (bankrupt.effects ?? []).map(e => e.type);
    expect(types).toContain('release');
    expect(types.indexOf('release')).toBeLessThan(types.indexOf('move_to'));
  });
});
