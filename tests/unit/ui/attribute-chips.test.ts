// design/gdd/attributes.md, UI Requirements 1–5 and rule 8 (hidden attributes).
import { describe, expect, it } from 'vitest';
import type { Attribute, Text } from '../../../src/game/pack';
import { attributeChips, tokenSlots } from '../../../src/ui/attribute-chips';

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

describe('the quiz tokens strip (GDD 34 rule 7)', () => {
  const cats = [
    { id: 'history', name: 'Storia', color: '#c8553d', attribute: 'money' },
    { id: 'science', name: { it: 'Scienza', en: 'Science' }, color: '#4f6fd8', attribute: 'fame' },
  ];
  const read = (t: Text): string => (typeof t === 'string' ? t : t.it);

  it('gives one slot per category, in order, held when its attribute is 1', () => {
    expect(tokenSlots(cats, { money: 1, fame: 0 }, read)).toEqual([
      { id: 'history', name: 'Storia', color: '#c8553d', held: true },
      { id: 'science', name: 'Scienza', color: '#4f6fd8', held: false },
    ]);
  });

  it('leaves the token attributes out of the chips: the strip shows them', () => {
    const { chips } = attributeChips(defs, {}, { own: false, compact: false, max: 9 }, read, cats);
    expect(chips.map(c => c.id)).toEqual(['luck']);
  });

  it('GDD 4 rule 12: an attribute to show as notches or as a bar says how, and up to what', () => {
    const drawn: Attribute[] = [
      { id: 'rage', label: 'Rage', initial: 0, min: 0, max: 3, icon: 'flame', show: 'steps' },
      { id: 'life', label: 'Life', initial: 50, min: 0, max: 50, icon: 'heart', show: 'bar' },
      { id: 'money', label: 'Money', initial: 5, max: 9, icon: 'coin', show: 'number' },
      { id: 'fame', label: 'Fame', initial: 5, icon: 'star', show: 'bar' }, // no max: nothing to fill
    ];
    const r = attributeChips(drawn, { rage: 2 }, { own: false, compact: false, max: 5 }, read);
    expect(r.chips.map(c => c.gauge)).toEqual([{ as: 'steps', max: 3 }, { as: 'bar', max: 50 }, undefined, undefined]);
    expect(r.chips[0].value).toBe(2);
  });
});
