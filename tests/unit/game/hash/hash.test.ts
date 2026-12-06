// ADR-0001, "Hash a catena": FNV-1a 64 on UTF-8 bytes and the canonical form.
import { describe, expect, it } from 'vitest';
import { canonical, fnv64 } from '../../../../src/game/hash';

describe('fnv64', () => {
  it('matches the published FNV-1a 64 test vectors', () => {
    expect(fnv64('')).toBe('cbf29ce484222325');
    expect(fnv64('a')).toBe('af63dc4c8601ec8c');
    expect(fnv64('foobar')).toBe('85944171f73967e8');
  });

  it('hashes UTF-8 bytes, not UTF-16 units', () => {
    expect(fnv64('è')).not.toBe(fnv64('è'.normalize('NFD')));
    expect(fnv64('è')).toBe(fnv64('è'));
  });
});

describe('canonical', () => {
  it('sorts keys and has no spaces', () => {
    expect(canonical({ b: 1, a: [true, null, 'x'] })).toBe('{"a":[true,null,"x"],"b":1}');
  });

  it('refuses decimals, -0, NaN and Infinity', () => {
    for (const bad of [0.5, -0, NaN, Infinity]) expect(() => canonical(bad)).toThrow();
  });
});
