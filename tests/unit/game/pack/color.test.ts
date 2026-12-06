// design/gdd/pack-format.md, Formulas D1–D6; AC-21, AC-22, AC-23.
import { describe, expect, it } from 'vitest';
import { contrast, darkVariant, deltaE, lab, luminance } from '../../../../src/game/pack/color';

describe('colour measures', () => {
  it('D1: cream #f3e7cf has luminance 0.807', () => {
    expect(luminance('#f3e7cf')).toBeCloseTo(0.807, 3);
  });

  it('D2: contrast is 21 for white on black, 1 for equal colours, 13.3 for table frame on cream (AC-21)', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 2);
    expect(contrast('#e06070', '#e06070')).toBe(1);
    expect(Math.abs(contrast('#2d1c12', '#f3e7cf') - 13.3)).toBeLessThanOrEqual(0.1);
  });

  it('D3: mustard #b0a010 has L* 65.3 and C* 66.6; a grey has no chroma (AC-22)', () => {
    const m = lab('#b0a010');
    expect(Math.abs(m.L - 65.3)).toBeLessThanOrEqual(0.2);
    expect(Math.abs(m.C - 66.6)).toBeLessThanOrEqual(0.2);
    expect(lab('#808080').C).toBeLessThan(0.5);
  });

  it('D4: coral #e06070 with ink #2b2433 darkens to #a14b5b (AC-23)', () => {
    expect(darkVariant('#e06070', '#2b2433')).toBe('#a14b5b');
  });

  it('D5: identical colours are 0 apart', () => {
    expect(deltaE('#5a8ad8', '#5a8ad8')).toBe(0);
  });

  it('D6: the forced-dark noon sky #90a0a9 has luminance 0.339', () => {
    expect(luminance('#90a0a9')).toBeCloseTo(0.339, 3);
  });
});
