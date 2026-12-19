// design/gdd/pack-format.md, rule 12 and AC-27 (first half): the openoca pack, rewritten
// in the new format, passes the validator with no problems.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../src/game/pack/validate';
import { bundledPackFiles, bundledPackIds } from '../../../src/play/bundled-pack';

describe('bundled packs', () => {
  it('ships the openoca pack as a folder', () => {
    expect(bundledPackIds()).toContain('openoca');
    expect([...bundledPackFiles('openoca').keys()].sort()).toEqual([
      // GDD 14 rule 29: the library, two Modes (classic, and sprint since 2026-12-13) with their Rulesets,
      // the playlists (rule 30), each theme with its events; GDD 2 rule 3b: English in each file, Italian beside it.
      // GDD 34 (2026-12-19): the Mode quiz with its categories and questions; each Mode's content under modes/<mode>/.
      'attributes/base.it.json', 'attributes/base.json', 'attributes/quiz.it.json', 'attributes/quiz.json', 'boards/classic-63.it.json',
      'boards/classic-63.json', 'boards/quiz-42.json', 'boards/sprint-40.it.json', 'boards/sprint-40.json', 'categories/quiz.it.json',
      'categories/quiz.json', 'events/classic.it.json', 'events/classic.json', 'events/quiz.it.json', 'events/quiz.json', 'modes/classic.it.json',
      'modes/classic.json', 'modes/classic/christmas/events.it.json', 'modes/classic/christmas/events.json', 'modes/classic/cyberpunk/events.it.json',
      'modes/classic/cyberpunk/events.json', 'modes/classic/fantasy/events.it.json', 'modes/classic/fantasy/events.json',
      'modes/classic/japan/events.it.json', 'modes/classic/japan/events.json', 'modes/classic/openoca/events.json',
      'modes/classic/space/events.it.json', 'modes/classic/space/events.json', 'modes/quiz.it.json', 'modes/quiz.json',
      'modes/quiz/questions.it.json', 'modes/quiz/questions.json', 'modes/sprint.it.json', 'modes/sprint.json', 'pack.it.json', 'pack.json',
      'playlists/grand-tour.it.json', 'playlists/grand-tour.json', 'playlists/quick-mix.it.json', 'playlists/quick-mix.json', 'rules/classic.json',
      'rules/quiz.json', 'rules/sprint.json', 'rulesets/director.it.json', 'rulesets/director.json', 'rulesets/night-run.it.json',
      'rulesets/night-run.json', 'rulesets/original.it.json', 'rulesets/original.json', 'rulesets/quiz.it.json', 'rulesets/quiz.json',
      'rulesets/sprint.it.json', 'rulesets/sprint.json', 'themes/christmas/music/deck-the-halls.ogg', 'themes/christmas/theme.it.json',
      'themes/christmas/theme.json', 'themes/cyberpunk/music/the-rush.mp3', 'themes/cyberpunk/theme.it.json', 'themes/cyberpunk/theme.json',
      'themes/fantasy/music/dark-forest-theme.mp3', 'themes/fantasy/theme.it.json', 'themes/fantasy/theme.json',
      'themes/japan/music/orient-peace-valley.ogg', 'themes/japan/theme.it.json', 'themes/japan/theme.json',
      'themes/openoca/music/town-theme-rpg.mp3', 'themes/openoca/theme.it.json', 'themes/openoca/theme.json',
      'themes/space/music/weltherrscher-theme-1.ogg', 'themes/space/theme.it.json', 'themes/space/theme.json', 'tiles/classic.it.json',
      'tiles/classic.json', 'tiles/quiz.it.json', 'tiles/quiz.json',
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
    expect([...r.pack.themes.keys()].sort()).toEqual(['christmas', 'cyberpunk', 'fantasy', 'japan', 'openoca', 'space']);
    expect([...r.pack.themes].filter(([, t]) => t.colors.dark).map(([id]) => id).sort()).toEqual(['cyberpunk', 'fantasy', 'space']);
  });
});

describe('validation time (GDD 14 AC-13, GDD 2 budget)', () => {
  // GDD 2: pack_validation_budget_ms is 100 ms on the phone; here it is the PC, the first and
  // coldest validation of the test run included. The phone measure is GDD 2 AC-28.
  const BUDGET_MS = 100;
  it('the openoca library validates in under 100 ms, cold, and on average over ten runs', () => {
    const files = bundledPackFiles('openoca');
    const time = (): number => { const t = performance.now(); expect(validatePack(files, { gameVersion: '0.1.0', language: 'en' }).ok).toBe(true); return performance.now() - t; };
    const cold = time();
    let warm = 0;
    for (let i = 0; i < 10; i++) warm += time();
    expect(cold).toBeLessThan(BUDGET_MS);
    expect(warm / 10).toBeLessThan(BUDGET_MS);
  });
});
