// design/gdd/pack-format.md, rule 12 and AC-27 (first half): the openoca pack, rewritten
// in the new format, passes the validator with no problems.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../src/game/pack/validate';
import { bundledPackFiles, bundledPackIds } from '../../../src/play/bundled-pack';

describe('bundled packs', () => {
  it('ships the openoca pack as a folder', () => {
    expect(bundledPackIds()).toContain('openoca');
    expect([...bundledPackFiles('openoca').keys()].sort()).toEqual([
      'attributes.json', 'board.json', 'events.json', 'pack.json', 'rules.json',
      'themes/cyberpunk/theme.json', 'themes/fantasy/theme.json', 'themes/giappone/theme.json', 'themes/openoca/theme.json', 'themes/spazio/theme.json',
      'tile_types.json',
    ]);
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

  it('GDD 32 AC-07: the openoca pack has five themes, three of them dark, all passing D2–D6', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    expect(r.problems).toEqual([]);
    if (!r.ok) return;
    expect([...r.pack.themes.keys()].sort()).toEqual(['cyberpunk', 'fantasy', 'giappone', 'openoca', 'spazio']);
    expect([...r.pack.themes].filter(([, t]) => t.colors.dark).map(([id]) => id).sort()).toEqual(['cyberpunk', 'fantasy', 'spazio']);
  });
});
