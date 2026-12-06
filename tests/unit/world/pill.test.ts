// design/gdd/attributes.md: the feedback pill shows the applied change, sign first (rule 4, Game Feel).
import { describe, expect, it } from 'vitest';
import { pillLook } from '../../../src/world/components/pill';

describe('pillLook', () => {
  it('shows a gain with a plus sign and marks it good', () => {
    expect(pillLook(50)).toEqual({ text: '+50', good: true });
  });

  it('shows a loss with a true minus sign and marks it bad', () => {
    expect(pillLook(-30)).toEqual({ text: '−30', good: false });
  });

  it('shows no pill for a change of zero (AC-09)', () => {
    expect(pillLook(0)).toBeNull();
  });
});

describe('pillLook: long and short form (GDD 4, UI rules 1–4, AC-14)', () => {
  it('the long form carries the label before the value', () => {
    expect(pillLook(50, 'Soldi', true)).toEqual({ text: '+50', good: true, label: 'Soldi' });
  });

  it('the short form has value and icon only, even with a label at hand', () => {
    expect(pillLook(50, 'Soldi', false)).toEqual({ text: '+50', good: true });
  });

  it('a change of zero shows no pill in either form', () => {
    expect(pillLook(0, 'Soldi', true)).toBeNull();
  });
});
