// design/gdd/attributes.md, Formulas F1–F4 and AC-03, 04, 07, 08, 09, 10, 11, 12.
import { describe, expect, it } from 'vitest';
import { ATTRIBUTE_LIMIT, ThresholdWatch, applyDelta, applySet, randomDelta } from '../../../../src/game/attributes';

describe('F1 applyDelta', () => {
  it('clamps at min and reports the applied change, not the requested one (AC-03)', () => {
    expect(applyDelta(30, -50, { min: 0 })).toEqual({ requested: -50, applied: -30, value: 0 });
  });

  it('caps an attribute without bounds at plus and minus 9999 (AC-07)', () => {
    expect(ATTRIBUTE_LIMIT).toBe(9999);
    expect(applyDelta(9990, 50, {})).toEqual({ requested: 50, applied: 9, value: 9999 });
    expect(applyDelta(-9990, -50, {})).toEqual({ requested: -50, applied: -9, value: -9999 });
  });

  it('applies zero for a zero delta or a value already at max (AC-09)', () => {
    expect(applyDelta(40, 0, {}).applied).toBe(0);
    expect(applyDelta(10, 5, { max: 10 })).toEqual({ requested: 5, applied: 0, value: 10 });
  });

  it('cannot widen the engine limit with a looser pack bound', () => {
    expect(applyDelta(0, 20000, { max: 50000 }).value).toBe(9999);
  });
});

describe('F2 randomDelta', () => {
  it('maps r to every value between min and max inclusive (AC-08)', () => {
    expect([0, 0.6, 0.999].map(r => randomDelta(-4, -1, r))).toEqual([-4, -2, -1]);
  });
});

describe('F3 applySet', () => {
  it('sets the value and reports the applied change (AC-04)', () => {
    expect(applySet(0, 100, { min: 0 })).toEqual({ requested: 100, applied: 100, value: 100 });
  });

  it('clamps a set value into the bounds', () => {
    expect(applySet(5, -20, { min: 0 })).toEqual({ requested: -25, applied: -5, value: 0 });
  });
});

describe('F4 ThresholdWatch', () => {
  it('fires once on crossing, not again on the wrong side, and again after re-arming (AC-10)', () => {
    const w = new ThresholdWatch({ at_most: 0 }, 20);
    expect(w.evaluate(0)).toBe(true);
    expect(w.evaluate(-10)).toBe(false);
    expect(w.evaluate(5)).toBe(false);
    expect(w.evaluate(0)).toBe(true);
  });

  it('does not fire when the initial value is already past the threshold (AC-11)', () => {
    const w = new ThresholdWatch({ at_most: 0 }, 0);
    expect(w.evaluate(0)).toBe(false);
  });

  it('keeps separate state for two thresholds on the same attribute (AC-12)', () => {
    const watches = [new ThresholdWatch({ at_most: 10 }, 20), new ThresholdWatch({ at_most: 0 }, 20)];
    expect(watches.map(w => w.evaluate(0))).toEqual([true, true]);
  });

  it('fires at_least when the value rises to the threshold', () => {
    const w = new ThresholdWatch({ at_least: 100 }, 50);
    expect(w.evaluate(99)).toBe(false);
    expect(w.evaluate(100)).toBe(true);
  });
});
