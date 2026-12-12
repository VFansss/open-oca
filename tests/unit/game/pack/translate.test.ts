// design/gdd/pack-format.md, rule 3b: translation files `<file>.<lang>.json` beside a pack file
// carry its texts in another language, merged into it before the structure is checked.
import { describe, expect, it } from 'vitest';
import { validatePack, type Pack, type ValidationResult } from '../../../../src/game/pack/validate';
import { applyTranslation, translationOf } from '../../../../src/game/pack/translate';
import { resolveSetup, setupFingerprint } from '../../../../src/game/pack/setup';
import { textIn } from '../../../../src/game/pack/text';
import { bundledPackFiles } from '../../../../src/play/bundled-pack';
import { files, fixture, type FixtureDocs } from './fixture';

const OPTS = { gameVersion: '0.1.0', language: 'en' };
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const check = (docs: FixtureDocs): ValidationResult => validatePack(files(docs), OPTS);
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error').map(p => [p.code, p.file, p.path]);
function valid(docs: FixtureDocs): Pack {
  const r = check(docs);
  if (!r.ok) throw new Error(JSON.stringify(r.problems, null, 2));
  return r.pack;
}

/** The fixture (default language `it`) with an English translation of its events and tiles. */
function translated(): Json {
  const d = fixture() as Json;
  d['events.en.json'] = { events: [{ id: 'gift', title: 'Gift', text: 'You find some coins.' }] };
  d['tile_types.en.json'] = { goose: { name: 'Goose' } };
  return d;
}

describe('translationOf', () => {
  it('names the base file and the language of a translation path, and nothing else', () => {
    expect(translationOf('themes/japan/theme.it.json')).toEqual({ base: 'themes/japan/theme.json', lang: 'it' });
    expect(translationOf('pack.json')).toBeNull();
    expect(translationOf('events/classic.json')).toBeNull();
  });
});

describe('applyTranslation', () => {
  it('turns each translated string into a text with both languages, and leaves the rest alone', () => {
    const base = { name: 'Oca', look: 'goose', options: [{ label: 'Sì', effects: [] }, { label: 'No', effects: [] }] };
    const r = applyTranslation(base, { name: 'Goose', options: [null, { label: 'No way' }] }, 'en', 'it');
    expect(r.problems).toEqual([]);
    expect(r.value).toEqual({ name: { it: 'Oca', en: 'Goose' }, look: 'goose', options: [{ label: 'Sì', effects: [] }, { label: { it: 'No', en: 'No way' }, effects: [] }] });
  });

  it('adds a language to a text that already has others, never the same one twice', () => {
    expect(applyTranslation({ name: { it: 'Oca', fr: 'Oie' } }, { name: 'Goose' }, 'en', 'it').value).toEqual({ name: { it: 'Oca', fr: 'Oie', en: 'Goose' } });
    expect(applyTranslation({ name: { it: 'Oca', en: 'Goose' } }, { name: 'Gander' }, 'en', 'it').problems.map(p => p.code)).toEqual(['translation_twice']);
  });

  it('refuses a key the base lacks, a non-text, a longer list and an entry with another id', () => {
    const base = { events: [{ id: 'gift', title: 'Regalo', effects: [] }], length: 63 };
    const r = applyTranslation(base, { colour: 'red', length: 'sixty-three', events: [{ id: 'storm', title: 'Storm' }, { title: 'Extra' }] }, 'en', 'it');
    expect(r.problems.map(p => [p.code, p.path])).toEqual([
      ['translation_unknown_key', 'colour'],
      ['translation_not_text', 'length'],
      ['translation_not_text', 'events'],
    ]);
    expect(applyTranslation(base, { events: [{ id: 'storm', title: 'Storm' }] }, 'en', 'it').problems.map(p => [p.code, p.path]))
      .toEqual([['translation_id_mismatch', 'events[0].id']]);
  });
});

describe('a pack with translation files (GDD 2 rule 3b)', () => {
  it('is valid, shows each text in the language asked for, and lists its languages', () => {
    const pack = valid(translated());
    expect(pack.languages).toEqual(['en']);
    const gift = pack.events.get('events')![0];
    expect(textIn(gift.title, 'en', 'it')).toBe('Gift');
    expect(textIn(gift.title, 'it', 'it')).toBe('Regalo');
    expect(textIn(gift.title, 'de', 'it')).toBe('Regalo'); // no German: the default language
    expect(textIn(pack.tileTypes.get('goose')!.name, 'en', 'it')).toBe('Goose');
  });

  it('a translation without its base file, or in the default language, is an error', () => {
    const lonely = translated();
    lonely['rulesets/hard.en.json'] = { name: 'Hard' }; // a library path, but no rulesets/hard.json
    lonely['tile_types.it.json'] = { goose: { name: 'Oca' } };
    expect(errors(check(lonely))).toEqual([
      ['translation_without_file', 'rulesets/hard.en.json', ''],
      ['translation_default_language', 'tile_types.it.json', ''],
    ]);
  });

  it('a translation whose base file is not a pack file is an unused file, like any other', () => {
    const d = translated();
    d['notes.en.json'] = { text: 'x' };
    const r = check(d);
    expect(r.ok).toBe(true);
    expect(r.problems.map(p => [p.code, p.file])).toEqual([['unused_asset', 'notes.en.json']]);
  });

  it('a wrong translation names the file and the path, and the pack does not load', () => {
    const d = translated();
    d['events.en.json'] = { events: [{ id: 'gift', titel: 'Gift' }] };
    expect(errors(check(d))).toEqual([['translation_unknown_key', 'events.en.json', 'events[0].titel']]);
  });

  it('a folder reference takes the resources, not their translations', () => {
    const pack = valid(translated());
    expect([...pack.modes.values()][0].files.some(f => f.includes('.en.'))).toBe(false);
  });
});

describe('openoca: English in its files, Italian beside them', () => {
  const openoca = (edit?: (f: Map<string, Uint8Array>) => void): Pack => {
    const f = bundledPackFiles('openoca');
    edit?.(f);
    const r = validatePack(f, OPTS);
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    return r.pack;
  };

  it('is English by default and Italian in Italian', () => {
    const pack = openoca();
    expect(pack.manifest.default_language).toBe('en');
    expect(pack.languages).toEqual(['it']);
    expect(textIn(pack.manifest.name, 'en', 'en')).toBe('The classic game of the goose');
    expect(textIn(pack.manifest.name, 'it', 'en')).toBe("Il gioco dell'oca classico");
    const japan = resolveSetup(pack, { ruleset: 'director', theme: 'japan', players: 4 }).pack;
    expect(textIn(japan.tileTypes.get('goose')!.name, 'it', 'en')).toBe('Gru');
    expect(textIn(japan.tileTypes.get('goose')!.name, 'en', 'en')).toBe('Crane');
  });

  it('a changed Italian word changes the fingerprint of the Setups that use that file only (GDD 14, F2)', () => {
    const before = openoca();
    const after = openoca(f => {
      const path = 'themes/space/theme.it.json';
      const j = JSON.parse(new TextDecoder().decode(f.get(path)!)) as { name: string };
      j.name = 'Spazio profondissimo';
      f.set(path, new TextEncoder().encode(JSON.stringify(j)));
    });
    expect(setupFingerprint(after, 'director', 'space')).not.toBe(setupFingerprint(before, 'director', 'space'));
    expect(setupFingerprint(after, 'director', 'japan')).toBe(setupFingerprint(before, 'director', 'japan'));
  });
});
