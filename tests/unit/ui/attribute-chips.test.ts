// design/gdd/attributes.md, UI Requirements 1–5 and rule 8 (hidden attributes).
import { describe, expect, it } from 'vitest';
import type { AttributeDef } from '../../../src/game/pack';
import { attributeChips } from '../../../src/ui/attribute-chips';

const defs: AttributeDef[] = [
  { id: 'money', label: 'Soldi', initial: 100 },
  { id: 'luck', label: 'Fortuna', initial: 1, icon: 'heart' },
  { id: 'secret', label: 'Segreto', initial: 0, visible: false },
  { id: 'fame', label: 'Fama', initial: 0 },
];
const values = { money: 150, luck: 2, secret: 7, fame: 3 };

describe('attributeChips', () => {
  it('gives the own player the long form on a large screen', () => {
    const r = attributeChips(defs, values, { own: true, compact: false, max: 5 });
    expect(r.chips[0]).toEqual({ id: 'money', label: 'Soldi', value: 150, icon: 'coin' });
    expect(r.more).toBe(0);
  });

  it('gives other players the short form, without label', () => {
    const r = attributeChips(defs, values, { own: false, compact: false, max: 5 });
    expect(r.chips.every(c => c.label === undefined)).toBe(true);
  });

  it('uses the short form for everyone on a phone', () => {
    const r = attributeChips(defs, values, { own: true, compact: true, max: 5 });
    expect(r.chips.every(c => c.label === undefined)).toBe(true);
  });

  it('never shows a hidden attribute', () => {
    const r = attributeChips(defs, values, { own: true, compact: false, max: 5 });
    expect(r.chips.map(c => c.id)).toEqual(['money', 'luck', 'fame']);
  });

  it('shows the first attributes in pack order and a +N for the rest', () => {
    const r = attributeChips(defs, values, { own: false, compact: true, max: 2 });
    expect(r.chips.map(c => c.id)).toEqual(['money', 'luck']);
    expect(r.more).toBe(1);
  });
});
