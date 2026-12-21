// The editor schemas `npm run schema` writes (pack-format story 005; ADR-0002, Decision 7).
// They are read as written on disk, with no JSON Schema validator (Ajv is not used): one
// file per pack file, each object closed, and every field the pack needs listed as required.

import { describe, expect, it } from 'vitest';
import { FILE_SCHEMAS } from '../../../../src/game/pack';

const RAW = import.meta.glob('../../../../assets/openoca/schema/*.schema.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const files = new Map(Object.entries(RAW).map(([path, text]) => [path.split('/').pop()!.replace('.schema.json', ''), JSON.parse(text) as Json]));

type Json = { [key: string]: unknown };
type ZodLike = { def: { type: string; shape?: Record<string, ZodLike>; element?: ZodLike; options?: ZodLike[]; valueType?: ZodLike } };

/** The keys a strict Zod object needs: every one that is not optional. */
const requiredOf = (s: ZodLike): string[] => Object.entries(s.def.shape ?? {}).filter(([, v]) => v.def.type !== 'optional').map(([k]) => k).sort();

/** The object schemas a file's items are, for files whose root is a list or a map. */
function itemObjects(name: string, json: Json): { zod: ZodLike; json: Json }[] {
  const zod = FILE_SCHEMAS[name as keyof typeof FILE_SCHEMAS] as unknown as ZodLike;
  if (zod.def.type === 'object') return [{ zod, json }];
  if (zod.def.type === 'array' && zod.def.element!.def.type === 'object') return [{ zod: zod.def.element!, json: json.items as Json }];
  if (zod.def.type === 'array') {
    const options = zod.def.element!.def.options!;
    const any = (json.items as Json).anyOf as Json[];
    return options.map((o, i) => ({ zod: o, json: any[i] }));
  }
  // A record: its values are one object (tile_types) or a list of objects (events).
  const value = zod.def.valueType!;
  const add = json.additionalProperties as Json;
  return value.def.type === 'array' ? [{ zod: value.def.element!, json: add.items as Json }] : [{ zod: value, json: add }];
}

describe('npm run schema output', () => {
  it('has one schema per pack file, and no other', () => {
    expect([...files.keys()].sort()).toEqual(Object.keys(FILE_SCHEMAS).sort());
  });

  for (const name of Object.keys(FILE_SCHEMAS)) {
    it(`${name}: every object is closed and lists its required fields`, () => {
      const json = files.get(name)!;
      expect(json.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
      expect(json.title).toBe(`${name}.json`);
      for (const item of itemObjects(name, json)) {
        expect(item.json.type).toBe('object');
        expect(item.json.additionalProperties).toBe(false);
        expect([...((item.json.required as string[] | undefined) ?? [])].sort()).toEqual(requiredOf(item.zod));
      }
    });
  }

  it('writes Texts as a string or a language map, as the validator reads them', () => {
    const name = (files.get('pack')!.properties as Json).name as Json;
    expect((name.anyOf as Json[]).map(o => o.type)).toEqual(['string', 'object']);
  });
});
