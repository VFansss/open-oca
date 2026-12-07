// design/gdd/pack-format.md, Edge Cases "Se un asset esiste ma nessuno lo usa", and
// design/gdd/event-triggers.md, Validazione "`time_of_day` sconosciuto".
import { describe, expect, it } from 'vitest';
import { validatePack, type ValidationResult } from '../../../../src/game/pack/validate';
import { files, fixture } from './fixture';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const OPTS = { gameVersion: '0.1.0', language: 'it' };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0, 0, 0, 0, 0, 0, 0]);
const TRACK = { file: 'music/town.mp3', title: 'Town', artist: 'cynicmusic', license: 'CC0 1.0' };

const problems = (r: ValidationResult, code: string) => r.problems.filter(p => p.code === code).map(p => [p.severity, p.file, p.path]);

describe('an asset nobody uses (GDD 2, Edge Cases)', () => {
  it('a file no data names is a warning on that file, and the pack still loads', () => {
    const f = files(fixture());
    f.set('themes/classic/textures/old.png', PNG);
    const r = validatePack(f, OPTS);
    expect(r.ok).toBe(true);
    expect(problems(r, 'unused_asset')).toEqual([['warning', 'themes/classic/textures/old.png', '']]);
  });

  it('the preview and a track a theme plays are used: no warning', () => {
    const docs = fixture();
    (docs['themes/classic/theme.json'] as Json).music = { tracks: [TRACK] };
    const f = files(docs);
    f.set('preview.png', PNG);
    f.set('themes/classic/music/town.mp3', MP3);
    expect(problems(validatePack(f, OPTS), 'unused_asset')).toEqual([]);
  });

  it('a track listed by another theme only is still unused in this one', () => {
    const f = files(fixture());
    f.set('themes/classic/music/town.mp3', MP3);
    expect(problems(validatePack(f, OPTS), 'unused_asset')).toEqual([['warning', 'themes/classic/music/town.mp3', '']]);
  });
});

describe('time_of_day in a trigger (GDD 10, Validazione)', () => {
  const withTime = (time: string[]): ValidationResult => {
    const docs = fixture();
    (docs['rules.json'] as Json).triggers[1].time_of_day = time;
    return validatePack(files(docs), OPTS);
  };

  it('day and night, the hours the game knows, pass', () => {
    expect(problems(withTime(['day', 'night']), 'trigger_time_of_day')).toEqual([]);
  });

  it('an hour the game does not know is an error on that trigger', () => {
    const r = withTime(['night', 'tramonto']);
    expect(r.ok).toBe(false);
    expect(problems(r, 'trigger_time_of_day')).toEqual([['error', 'rules.json', 'triggers[1].time_of_day']]);
  });
});
