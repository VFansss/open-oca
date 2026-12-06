// design/gdd/attributes.md, UI Requirements 1–5 and rule 8 (hidden attributes).
import { describe, expect, it } from 'vitest';
import type { Attribute, Text } from '../../../src/game/pack';
import { attributeChips } from '../../../src/ui/attribute-chips';

const defs: Attribute[] = [
  { id: 'money', label: 'Soldi', initial: 100, icon: 'coin' },
  { id: 'luck', label: { it: 'Fortuna', en: 'Luck' }, initial: 1, icon: 'heart' },
  { id: 'secret', label: 'Segreto', initial: 0, icon: 'eye', visible: false },
  { id: 'mood', label: 'Umore', initial: 0, icon: 'star', entities: ['director'] },
  { id: 'fame', label: 'Fama', initial: 0, icon: 'star' },
];
const values = { money: 150, luck: 2, secret: 7, mood: 4, fame: 3 };
/** Reads a pack text in English, falling back to the plain string. */
const read = (t: Text): string => typeof t === 'string' ? t : t.en ?? Object.values(t)[0];

describe('attributeChips', () => {
  it('gives the own player the long form on a large screen', () => {
    const r = attributeChips(defs, values, { own: true, compact: false, max: 5 }, read);
    expect(r.chips[0]).toEqual({ id: 'money', label: 'Soldi', value: 150, icon: 'coin' });
    expect(r.chips[1].label).toBe('Luck');
    expect(r.more).toBe(0);
  });

  it('gives other players the short form, without label', () => {
    const r = attributeChips(defs, values, { own: false, compact: false, max: 5 }, read);
    expect(r.chips.every(c => c.label === undefined)).toBe(true);
  });

  it('uses the short form for everyone on a phone', () => {
    const r = attributeChips(defs, values, { own: true, compact: true, max: 5 }, read);
    expect(r.chips.every(c => c.label === undefined)).toBe(true);
  });

  it('never shows a hidden attribute nor one only the director has', () => {
    const r = attributeChips(defs, values, { own: true, compact: false, max: 5 }, read);
    expect(r.chips.map(c => c.id)).toEqual(['money', 'luck', 'fame']);
  });

  it('shows the first attributes in pack order and a +N for the rest', () => {
    const r = attributeChips(defs, values, { own: false, compact: true, max: 2 }, read);
    expect(r.chips.map(c => c.id)).toEqual(['money', 'luck']);
    expect(r.more).toBe(1);
  });
});
