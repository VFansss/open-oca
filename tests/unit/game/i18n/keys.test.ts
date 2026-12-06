// design/gdd/localization.md, AC-02: every key the code asks for is in the base table.
import { describe, expect, it } from 'vitest';
import italian from '../../../../data/ui_strings_it.json';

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

describe('the base strings table', () => {
  it('has every key the code uses', () => {
    const { exact, prefixes } = usedKeys();
    expect(exact.size).toBeGreaterThan(30);
    const table = italian as Record<string, string>;
    expect([...exact].filter(k => !(k in table))).toEqual([]);
    for (const p of prefixes) expect(Object.keys(table).some(k => k.startsWith(p)), p).toBe(true);
  });

  it('a key taken out of the table is found missing', () => {
    const { exact } = usedKeys();
    const table = { ...(italian as Record<string, string>) };
    delete table.roll;
    expect([...exact].filter(k => !(k in table))).toEqual(['roll']);
  });
});
