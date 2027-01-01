// design/gdd/audio.md, rule 2 and AC-01, AC-02: a theme's soundtrack in the pack.
import { describe, expect, it } from 'vitest';
import { validatePack, type ValidationResult } from '../../../../src/game/pack/validate';
import type { PackFile } from '../../../../src/game/pack';
import { files, fixture, type FixtureDocs } from './fixture';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const OPTS = { gameVersion: '0.1.0', language: 'it' };
/** The smallest bytes each format's check accepts: an ID3 tag, an Ogg page. */
const MP3 = (n = 16): Uint8Array => { const b = new Uint8Array(n); b.set([0x49, 0x44, 0x33]); return b; };
const OGG = (n = 16): Uint8Array => { const b = new Uint8Array(n); b.set([0x4f, 0x67, 0x67, 0x53]); return b; };
const TRACK = { file: 'music/town.mp3', title: 'Town Theme RPG', artist: 'cynicmusic', license: 'CC0 1.0', source: 'https://opengameart.org/content/town-theme-rpg' };

/** The fixture pack with a soundtrack on its theme and the given audio files. */
function withMusic(music: Json, audio: Record<string, Uint8Array>): Map<string, Uint8Array> {
  const docs: FixtureDocs = fixture();
  (docs['themes/classic/theme.json'] as Json).music = music;
  const out = files(docs);
  for (const [p, b] of Object.entries(audio)) out.set(p, b);
  return out;
}
const check = (f: Map<string, Uint8Array>): ValidationResult => validatePack(f, OPTS);
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error').map(p => [p.file, p.path, p.code]);

describe('a theme soundtrack (GDD 23 rule 2)', () => {
  it('tracks that name mp3 and ogg files in the theme folder pass, and the pack hands their bytes over', () => {
    const town = MP3(), valley = OGG();
    const r = check(withMusic({ order: 'shuffle', tracks: [TRACK, { ...TRACK, file: 'music/valley.ogg', title: 'Orient Peace Valley' }] },
      { 'themes/classic/music/town.mp3': town, 'themes/classic/music/valley.ogg': valley }));
    expect(errors(r)).toEqual([]);
    if (!r.ok) return;
    expect(r.pack.audio('themes/classic/music/town.mp3')).toBe(town);
    expect(r.pack.audio('themes/classic/theme.json')).toBeUndefined();
  });

  it('a track known by its address and length gives the same pack hash as its bytes; any other file must have its bytes', () => {
    const path = 'themes/classic/music/town.mp3', inside = withMusic({ tracks: [TRACK] }, { [path]: MP3(500) });
    const remote = { url: './town.mp3', length: 500 };
    const outside = validatePack(new Map<string, PackFile>([...inside, [path, remote]]), OPTS), whole = check(inside);
    if (!outside.ok || !whole.ok) throw new Error('the fixture does not validate');
    expect(outside.hash).toBe(whole.hash);
    expect(outside.pack.audio(path)).toBe(remote);
    const other = validatePack(new Map<string, PackFile>([...inside, [path, { ...remote, length: 501 }]]), OPTS);
    expect(other.ok && other.hash).not.toBe(whole.hash);
    const broken = validatePack(new Map<string, PackFile>([...inside, ['themes/classic/theme.json', remote]]), OPTS);
    expect(errors(broken)).toEqual(expect.arrayContaining([['themes/classic/theme.json', '', 'bad_signature']]));
  });

  it('a track whose file is not in the pack, and one that is not audio, are errors on their track', () => {
    const r = check(withMusic({ tracks: [TRACK, { ...TRACK, file: 'music/cover.png' }] }, {}));
    expect(errors(r)).toEqual([
      ['themes/classic/theme.json', 'music.tracks[0].file', 'theme_music_missing'],
      ['themes/classic/theme.json', 'music.tracks[1].file', 'theme_music_format'],
    ]);
  });

  it('an .mp3 whose bytes are not audio is refused like any asset with the wrong signature', () => {
    const r = check(withMusic({ tracks: [TRACK] }, { 'themes/classic/music/town.mp3': new TextEncoder().encode('<html>not a track</html>') }));
    expect(errors(r)).toEqual(expect.arrayContaining([['themes/classic/music/town.mp3', '', 'bad_signature']]));
  });

  it('an empty playlist and an unknown order are schema errors', () => {
    const r = check(withMusic({ order: 'loud', tracks: [] }, {}));
    expect(r.ok).toBe(false);
    expect(errors(r).every(([file]) => file === 'themes/classic/theme.json')).toBe(true);
  });
});

describe('the pack hash counts an audio file by its path and length (GDD 23 rule 2, ADR-0001)', () => {
  const hash = (audio: Uint8Array): string => {
    const r = check(withMusic({ tracks: [TRACK] }, { 'themes/classic/music/town.mp3': audio }));
    if (!r.ok) throw new Error(JSON.stringify(errors(r)));
    return r.hash;
  };

  it('other bytes of the same length give the same hash; another length gives another', () => {
    const a = MP3(64), b = MP3(64);
    b[40] = 7;
    expect(hash(b)).toBe(hash(a));
    expect(hash(MP3(65))).not.toBe(hash(a));
  });
});
