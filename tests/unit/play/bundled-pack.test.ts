// design/gdd/pack-format.md, rule 12 and AC-27 (first half): the openoca pack, rewritten
// in the new format, passes the validator with no problems.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../src/game/pack/validate';
import { bundledPackFiles, bundledPackIds } from '../../../src/play/bundled-pack';

describe('bundled packs', () => {
  it('ships the openoca pack as a folder', () => {
    expect(bundledPackIds()).toContain('openoca');
    expect([...bundledPackFiles('openoca').keys()].sort()).toEqual([
      // GDD 14 rule 29: the library, one Mode and two Rulesets, each theme with its events.
      'attributes/base.json', 'boards/classic-63.json', 'events/classic.json', 'modes/classica.json', 'pack.json', 'rules/classic.json',
      'rulesets/originale.json', 'rulesets/regista.json',
      'themes/cyberpunk/events.json', 'themes/cyberpunk/music/the-rush.mp3', 'themes/cyberpunk/theme.json',
      'themes/fantasy/events.json', 'themes/fantasy/music/dark-forest-theme.mp3', 'themes/fantasy/theme.json',
      'themes/giappone/events.json', 'themes/giappone/music/orient-peace-valley.ogg', 'themes/giappone/theme.json',
      'themes/natale/events.json', 'themes/natale/music/deck-the-halls.ogg', 'themes/natale/theme.json',
      'themes/openoca/events.json', 'themes/openoca/music/town-theme-rpg.mp3', 'themes/openoca/theme.json',
      'themes/spazio/events.json', 'themes/spazio/music/weltherrscher-theme-1.ogg', 'themes/spazio/theme.json',
      'tiles/classic.json',
    ]);
  });

  it('GDD 23 AC-01: each openoca theme has its soundtrack, the bytes of the file in the repository', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    if (!r.ok) throw new Error('openoca does not validate');
    for (const [id, theme] of r.pack.themes) {
      expect(theme.music?.tracks.length, id).toBe(1);
      const t = theme.music!.tracks[0];
      // GDD 34 rule 4: CC0 or CC-BY (the Christmas track, credited in CREDITS.md and in the game).
      expect(['CC0 1.0', 'CC-BY 4.0'], id).toContain(t.license);
      const bytes = r.pack.audio(`themes/${id}/${t.file}`)!;
      expect(bytes.length, id).toBeGreaterThan(500_000);
      expect(String.fromCharCode(...bytes.subarray(0, 3)), id).toMatch(/^(ID3|Ogg|ÿ)/);
    }
  });

  it('the openoca pack is valid with no warnings, and carries the GDD 10 triggers and director presence', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    expect(r.problems).toEqual([]);
    if (!r.ok) return;
    expect(r.pack.manifest.id).toBe('openoca');
    expect(r.pack.board.length).toBe(63);
    expect(r.pack.rules.triggers.map(t => t.id)).toEqual(['bankruptcy']);
    expect(r.pack.rules.director).toEqual({ presence: { min: 20, max: 40 }, every_loops: 4, group: 'director' });
    expect([...r.pack.events.keys()]).toEqual(['events', 'director', 'bankruptcy']);
    expect(r.pack.board.tiles.get(6)!.relief).toBe('bonus');
    expect(r.pack.board.tiles.get(58)!.relief).toBe('malus');
  });

  it('GDD 32 AC-07: the openoca pack has six themes, three of them dark, all passing D2–D6', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    expect(r.problems).toEqual([]);
    if (!r.ok) return;
    expect([...r.pack.themes.keys()].sort()).toEqual(['cyberpunk', 'fantasy', 'giappone', 'natale', 'openoca', 'spazio']);
    expect([...r.pack.themes].filter(([, t]) => t.colors.dark).map(([id]) => id).sort()).toEqual(['cyberpunk', 'fantasy', 'spazio']);
  });
});
