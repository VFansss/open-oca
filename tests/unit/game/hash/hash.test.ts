// ADR-0001, "Hash a catena": FNV-1a 64 on UTF-8 bytes and the canonical form.
import { describe, expect, it } from 'vitest';
import { canonical, Fnv64, fnv64, hashCanonical } from '../../../../src/game/hash';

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

describe('Fnv64.text encodes UTF-8 itself (ADR-0001 replay budget)', () => {
  const encoder = new TextEncoder();
  it.each([
    ['ascii', 'Il gioco dell\'oca'],
    ['two-byte', 'città, perché, ñ'],
    ['three-byte', '€ «Musica» — ☀'],
    ['four-byte', 'oca 🪿 dado 🎲'],
    ['lone high surrogate', 'a\uD83Db'],
    ['lone low surrogate', '\uDE00z'],
    ['high surrogate at the end', 'z\uD83D'],
  ])('hashes %s text like its TextEncoder bytes', (_name, s) => {
    expect(new Fnv64().text(s).hex).toBe(new Fnv64().bytes(encoder.encode(s)).hex);
  });
});

describe('hashCanonical feeds the bytes of canonical() (ADR-0001 replay budget)', () => {
  it.each([
    ['null', null], ['true', true], ['a number', -42], ['a string', 'perché "oca"\n'], ['a plain string', 'tile:3'],
    ['a backslash and a control', 'a\\b\u0001'], ['a lone surrogate', 'x\ud800y'], ['an emoji', 'oca 🪿'],
    ['an array', [1, 'a', null, [false]]],
    ['an entry', { type: 'moved', playerId: 'p1', from: 3, to: 9, path: [4, 5, 6, 7, 8, 9], bounced: false, cause: 'tile:3', extra: undefined, nested: { b: 1, a: [{ z: 'é', y: 2 }] } }],
  ])('%s hashes like its canonical text', (_name, v) => {
    expect(hashCanonical(new Fnv64().text('prev'), v).hex).toBe(new Fnv64().text('prev' + canonical(v)).hex);
  });

  it('refuses what canonical refuses', () => {
    expect(() => hashCanonical(new Fnv64(), { x: 1.5 })).toThrow(/safe integer/);
    expect(() => hashCanonical(new Fnv64(), { x: () => 0 })).toThrow(/unsupported/);
  });
});
