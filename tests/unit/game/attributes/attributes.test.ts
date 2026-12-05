import { describe, expect, it } from 'vitest';
import { Attributes } from '../../../../src/game/attributes';

describe('Attributes', () => {
  it('reads a missing attribute as zero', () => {
    const a = new Attributes();
    expect(a.get('luck')).toBe(0);
    expect(a.has('luck')).toBe(false);
  });

  it('starts from the initial values', () => {
    const a = new Attributes({ money: 100 });
    expect(a.get('money')).toBe(100);
  });

  it('adds negative and positive deltas and returns the new value', () => {
    const a = new Attributes({ money: 100 });
    expect(a.add('money', -150)).toBe(-50);
    expect(a.add('money', 70)).toBe(20);
  });

  it('copies its values to a plain object', () => {
    const a = new Attributes({ money: 1 });
    a.set('luck', 3);
    expect(a.toJSON()).toEqual({ money: 1, luck: 3 });
  });
});
