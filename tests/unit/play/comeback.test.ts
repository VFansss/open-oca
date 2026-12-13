// GDD 6 rule 8d: a browser keeps one secret token per room, so it can sit again on the seat it left.
import { describe, expect, it } from 'vitest';
import { comebackToken } from '../../../src/play/comeback';
import type { KeyValueStore } from '../../../src/play/settings';

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
};
const bytes = (fill: number) => (n: number): Uint8Array => new Uint8Array(n).fill(fill);

describe('comebackToken', () => {
  it('makes a token once per room and gives the same one back', () => {
    const store = memory();
    const first = comebackToken(store, 'ABCDEF', bytes(1));
    expect(first).toHaveLength(32);
    expect(comebackToken(store, 'ABCDEF', bytes(2))).toBe(first);
  });

  it('another room gets another token', () => {
    const store = memory();
    expect(comebackToken(store, 'ABCDEF', bytes(1))).not.toBe(comebackToken(store, 'GHJKLM', bytes(2)));
  });

  it('keeps only the latest rooms', () => {
    const store = memory();
    for (let i = 0; i < 30; i++) comebackToken(store, `ROOM${i}`, bytes(i));
    const kept = JSON.parse([...store.data.values()][0]) as Record<string, string>;
    expect(Object.keys(kept)).toHaveLength(20);
    expect(kept.ROOM29).toBeDefined();
    expect(kept.ROOM0).toBeUndefined();
  });

  it('without storage, or with a broken entry, still gives a token for this visit', () => {
    expect(comebackToken(null, 'ABCDEF', bytes(3))).toHaveLength(32);
    const store = memory();
    store.setItem('open-oca.comeback', '{not json');
    expect(comebackToken(store, 'ABCDEF', bytes(4))).toHaveLength(32);
  });
});
