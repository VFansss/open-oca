// design/gdd/localization.md, AC-02: every key the code asks for is in the base table (English);
// each translation has the same keys and placeholders.
import { describe, expect, it, test } from 'vitest';
import english from '../../../../data/ui_strings_en.json';
import italian from '../../../../data/ui_strings_it.json';
import problemsEn from '../../../../data/pack_problems_en.json';
import problemsIt from '../../../../data/pack_problems_it.json';

const SOURCES = import.meta.glob('../../../../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Keys written literally in t('…'), plus the families built from a prefix (t(`seat_${…}`)). */
function usedKeys(): { exact: Set<string>; prefixes: Set<string> } {
  const exact = new Set<string>(), prefixes = new Set<string>();
  for (const src of Object.values(SOURCES)) {
    for (const m of src.matchAll(/\bt\(\s*'([a-z0-9_]+)'/g)) exact.add(m[1]);
    for (const m of src.matchAll(/\bt\(\s*`([a-z0-9_]+)\$\{/g)) prefixes.add(m[1]);
  }
  return { exact, prefixes };
}

describe('the base strings table (English)', () => {
  it('has every key the code uses', () => {
    const { exact, prefixes } = usedKeys();
    expect(exact.size).toBeGreaterThan(30);
    const table = english as Record<string, string>;
    expect([...exact].filter(k => !(k in table))).toEqual([]);
    for (const p of prefixes) expect(Object.keys(table).some(k => k.startsWith(p)), p).toBe(true);
  });

  it('a key taken out of the table is found missing', () => {
    const { exact } = usedKeys();
    const table = { ...(english as Record<string, string>) };
    delete table.roll;
    expect([...exact].filter(k => !(k in table))).toEqual(['roll']);
  });
});

/** The {placeholders} of a text, sorted. */
const holes = (t: string): string[] => [...t.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe.each([
  ['ui_strings', english, italian],
  ['pack_problems', problemsEn, problemsIt],
] as const)('the Italian %s translates every English key', (_name, en, it) => {
  test('with the same keys', () => {
    expect(Object.keys(it).sort()).toEqual(Object.keys(en).sort());
  });
  test('keeping every placeholder', () => {
    const e = en as Record<string, string>, i = it as Record<string, string>;
    expect(Object.keys(e).filter(k => k in i && holes(e[k]).join() !== holes(i[k]).join())).toEqual([]);
  });
});
