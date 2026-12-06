// ADR-0002, Decision 2; design/gdd/pack-format.md rule 3 and AC-09.
import { describe, expect, it } from 'vitest';
import { readJson } from '../../../../src/game/pack/json';

const bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
const codes = (s: string): string[] => readJson(bytes(s)).problems.map(p => `${p.code} ${p.path}`);

describe('readJson', () => {
  it('reads a plain document into prototype-free objects', () => {
    const { value, problems } = readJson(bytes('{ "a": [1, 2.5, "x", true, null], "b": { "c": "\\u00e8" } }'));
    expect(problems).toEqual([]);
    expect(Object.getPrototypeOf(value)).toBeNull();
    expect(JSON.stringify(value)).toBe('{"a":[1,2.5,"x",true,null],"b":{"c":"è"}}');
  });

  it('reports a duplicate key with its exact path (AC-09)', () => {
    expect(codes('{ "tiles": { "3": {}, "3": {} } }')).toEqual(['duplicate_key tiles.3']);
  });

  it('refuses __proto__, even written with escapes (AC-09)', () => {
    expect(codes('{ "a": [ { "\\u005f_proto__": 1 } ] }')).toEqual(['forbidden_key a[0].__proto__']);
    expect(codes('{ "constructor": 1, "prototype": 2 }')).toEqual(['forbidden_key constructor', 'forbidden_key prototype']);
  });

  it('refuses -0 and integers beyond the safe range', () => {
    expect(codes('[-0, 9007199254740993, 1.5]')).toEqual(['bad_number [0]', 'bad_number [1]']);
  });

  it('stops at a syntax error with its line and column', () => {
    const { value, problems } = readJson(bytes('{\n  "a": 1,\n  "b" 2\n}'));
    expect(value).toBeUndefined();
    expect(problems[0]).toMatchObject({ code: 'json_syntax', params: { line: 3, column: 7 } });
  });

  it('rejects invalid UTF-8 and tolerates a leading BOM', () => {
    expect(codes('')).toEqual(['json_syntax ']);
    expect(readJson(new Uint8Array([0x22, 0xff, 0x22])).problems[0].code).toBe('json_encoding');
    expect(readJson(new Uint8Array([0xef, 0xbb, 0xbf, 0x31])).value).toBe(1);
  });

  it('reports nesting deeper than 64', () => {
    expect(codes('['.repeat(70) + ']'.repeat(70))[0]).toBe('too_deep ' + '[0]'.repeat(65));
  });
});

describe('syntax messages', () => {
  it('are Italian, never the parser\'s English (GDD 5, AC-09)', () => {
    for (const bad of ['{ x: 1 }', '{"a" 1}', '{"a": 1', '[1 2]', '"abc', '{"a": tru}', '{"a": 01}', '1 2']) {
      const { problems } = readJson(new TextEncoder().encode(bad));
      const what = String(problems[0].params.what);
      expect(what, bad).not.toMatch(/expected|unexpected|bad |string|number|file\b/i);
    }
  });
});
