// design/gdd/pack-format.md, rule 12 and AC-27 (first half): the openoca pack, rewritten
// in the new format, passes the validator with no problems.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../src/game/pack/validate';
import { textIn } from '../../../src/game/pack/text';
import { HOW_TO_PLAY_TEXT_CHARS, HOW_TO_PLAY_TITLE_CHARS } from '../../../src/game/pack/schema';
import { resolveSetup } from '../../../src/game/pack/setup';
import { bundledPackFiles, bundledPackIds } from '../../../src/play/bundled-pack';

describe('bundled packs', () => {
  it('ships the openoca pack as a folder', () => {
    expect(bundledPackIds()).toContain('openoca');
    expect([...bundledPackFiles('openoca').keys()].sort()).toEqual([
      // GDD 14 rule 29: the library, two Modes (classic, and sprint since 2026-12-13) with their Rulesets,
      // the playlists (rule 30), each theme with its events; GDD 2 rule 3b: English in each file, Italian beside it.
      // GDD 34 (2026-12-19): the Mode quiz with its categories and questions; each Mode's content under modes/<mode>/.
      // GDD 32 (2026-12-21): the themes marina, downtown and mountain, with no music yet.
      // GDD 35 (2026-12-22): the Mode coop, its two Rulesets, board, tiles, attribute and events.
      // GDD 36 (2026-12-25): the Mode den with the same set of files, and its two Rulesets.
      'attributes/base.it.json', 'attributes/base.json', 'attributes/coop.it.json', 'attributes/coop.json', 'attributes/den.it.json', 'attributes/den.json', 'attributes/quiz.it.json', 'attributes/quiz.json', 'boards/classic-63.it.json',
      'boards/classic-63.json', 'boards/coop-30.json', 'boards/den-40.json', 'boards/quiz-42.json', 'boards/sprint-40.it.json', 'boards/sprint-40.json', 'categories/quiz.it.json',
      'categories/quiz.json', 'events/classic.it.json', 'events/classic.json', 'events/coop.it.json', 'events/coop.json', 'events/den.it.json', 'events/den.json', 'events/quiz.it.json', 'events/quiz.json', 'modes/classic.it.json',
      'modes/classic.json', 'modes/classic/christmas/events.it.json', 'modes/classic/christmas/events.json', 'modes/classic/cyberpunk/events.it.json',
      'modes/classic/cyberpunk/events.json', 'modes/classic/downtown/events.it.json', 'modes/classic/downtown/events.json',
      'modes/classic/fantasy/events.it.json', 'modes/classic/fantasy/events.json', 'modes/classic/japan/events.it.json',
      'modes/classic/japan/events.json', 'modes/classic/marina/events.it.json', 'modes/classic/marina/events.json',
      'modes/classic/mountain/events.it.json', 'modes/classic/mountain/events.json', 'modes/classic/openoca/events.json', 'modes/classic/sol-y-socarrat/events.json',
      'modes/classic/space/events.it.json', 'modes/classic/space/events.json', 'modes/coop.it.json', 'modes/coop.json', 'modes/coop/sol-y-socarrat/events.json', 'modes/den.it.json', 'modes/den.json', 'modes/den/sol-y-socarrat/events.json', 'modes/quiz.it.json', 'modes/quiz.json',
      'modes/quiz/questions.it.json', 'modes/quiz/questions.json', 'modes/quiz/sol-y-socarrat/events.json', 'modes/sprint.it.json', 'modes/sprint.json', 'pack.it.json', 'pack.json',
      'playlists/coop-bonanza.it.json', 'playlists/coop-bonanza.json', 'playlists/grand-tour.it.json', 'playlists/grand-tour.json', 'playlists/quick-mix.it.json', 'playlists/quick-mix.json', 'playlists/rivals.it.json', 'playlists/rivals.json', 'rules/classic.it.json', 'rules/classic.json',
      'rules/coop.it.json', 'rules/coop.json', 'rules/den.it.json', 'rules/den.json', 'rules/quiz.json', 'rules/sprint.it.json', 'rules/sprint.json', 'rulesets/coop-all.it.json', 'rulesets/coop-all.json', 'rulesets/coop-one.it.json', 'rulesets/coop-one.json', 'rulesets/den-count.it.json', 'rulesets/den-count.json', 'rulesets/den.it.json', 'rulesets/den.json', 'rulesets/director.it.json', 'rulesets/director.json', 'rulesets/night-run.it.json',
      'rulesets/night-run.json', 'rulesets/original.it.json', 'rulesets/original.json', 'rulesets/quiz-challenge.it.json', 'rulesets/quiz-challenge.json', 'rulesets/quiz-risk.it.json', 'rulesets/quiz-risk.json', 'rulesets/quiz.it.json', 'rulesets/quiz.json',
      'rulesets/sprint.it.json', 'rulesets/sprint.json', 'themes/christmas/music/deck-the-halls.ogg', 'themes/christmas/theme.it.json',
      'themes/christmas/theme.json', 'themes/cyberpunk/music/the-rush.mp3', 'themes/cyberpunk/theme.it.json', 'themes/cyberpunk/theme.json',
      'themes/downtown/music/urban-theme.ogg', 'themes/downtown/theme.it.json', 'themes/downtown/theme.json',
      'themes/fantasy/music/dark-forest-theme.mp3', 'themes/fantasy/theme.it.json', 'themes/fantasy/theme.json',
      'themes/japan/music/orient-peace-valley.ogg', 'themes/japan/theme.it.json', 'themes/japan/theme.json',
      'themes/marina/music/market-on-the-sea.ogg', 'themes/marina/theme.it.json', 'themes/marina/theme.json',
      'themes/mountain/music/mountain-peak.ogg', 'themes/mountain/theme.it.json', 'themes/mountain/theme.json',
      'themes/openoca/music/town-theme-rpg.mp3', 'themes/openoca/theme.it.json', 'themes/openoca/theme.json',
      'themes/sol-y-socarrat/goose.glb', 'themes/sol-y-socarrat/music/omw-to-beat-the-big-bad.ogg', 'themes/sol-y-socarrat/theme.json',
      'themes/space/music/weltherrscher-theme-1.ogg', 'themes/space/theme.it.json', 'themes/space/theme.json', 'tiles/classic.it.json',
      'tiles/classic.json', 'tiles/coop.it.json', 'tiles/coop.json', 'tiles/den.it.json', 'tiles/den.json', 'tiles/quiz.it.json', 'tiles/quiz.json',
    ]);
  });

  it('GDD 23 AC-01: ships the ten original soundtracks as bytes from the repository', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    if (!r.ok) throw new Error('openoca does not validate');
    expect(r.pack.themes.size).toBe(10);
    for (const [id, theme] of r.pack.themes) {
      expect(theme.music?.tracks.length, id).toBe(1);
      const t = theme.music!.tracks[0];
      // GDD 34 rule 4: CC0 or CC-BY (Christmas, Marina and Mountain city, credited in CREDITS.md and in the game).
      expect(['CC0 1.0', 'CC-BY 3.0', 'CC-BY 4.0'], id).toContain(t.license);
      const bytes = r.pack.audio(`themes/${id}/${t.file}`) as Uint8Array; // in the tests every track is in the page
      expect(bytes.length, id).toBeGreaterThan(500_000);
      expect(String.fromCharCode(...bytes.subarray(0, 3)), id).toMatch(/^(ID3|Ogg|ÿ)/);
    }
  });

  it('the openoca pack is valid with no warnings, and carries the GDD 10 triggers and the director as an actor (GDD 35 rule 8)', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    expect(r.problems).toEqual([]);
    if (!r.ok) return;
    expect(r.pack.manifest.id).toBe('openoca');
    expect(r.pack.board.length).toBe(63);
    expect(r.pack.rules.triggers.map(t => t.id)).toEqual(['bankruptcy']);
    expect(r.pack.rules.actors).toEqual([{ id: 'director', name: { en: 'The director', it: 'Il regista' }, icon: 'director', presence: { chance: { min: 20, max: 40 }, every: 4 }, group: 'director' }]);
    expect([...r.pack.events.keys()]).toEqual(['events', 'director', 'bankruptcy']);
    expect(r.pack.board.tiles.get(6)!.relief).toBe('bonus');
    expect(r.pack.board.tiles.get(58)!.relief).toBe('malus');
  });

  it('GDD 21 rule 7: every special tile of openoca says what it does, in every theme; one that draws a card leaves it to the card', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'en' });
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    const silent = [...r.pack.rulesets].flatMap(([ruleset, rs]) => rs.themes.flatMap(theme =>
      [...resolveSetup(r.pack, { ruleset, theme, players: 4 }).pack.board.tiles.values()].filter(t => !t.text && !t.effects.some(e => e.type === 'event')).map(t => `${ruleset} ${theme} ${t.type}`)));
    expect([...new Set(silent)]).toEqual([]);
  });

  it('GDD 32 rule 12b: a theme never puts the words of one board on another: only the kind of tile is renamed there', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    if (!r.ok) throw new Error('openoca does not validate');
    const wrong: string[] = [];
    for (const ruleset of r.pack.rulesets.values()) for (const theme of ruleset.themes) {
      const setup = resolveSetup(r.pack, { ruleset: ruleset.id, theme, players: 2 }).pack;
      const plain = resolveSetup(r.pack, { ruleset: ruleset.id, theme: 'openoca', players: 2 }).pack.board;
      const texts = r.pack.themes.get(theme)!.texts;
      for (const [i, tile] of setup.board.tiles) {
        const own = texts?.boards?.[plain.id]?.[String(i)], kind = texts?.tile_types?.[tile.type], was = plain.tiles.get(i)!;
        for (const k of ['name', 'text'] as const) {
          if (![own?.[k], kind?.[k], was[k]].includes(tile[k])) wrong.push(`${ruleset.id} ${theme} ${i}: ${textIn(tile[k]!, 'en', 'en')}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('GDD 14 rule 20b: every openoca Mode has its "How to play", in English and in Italian, paragraph by paragraph', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'en' });
    expect(r.problems).toEqual([]);
    if (!r.ok) return;
    for (const m of r.pack.modes.values()) {
      if (m.id === 'default') continue;
      expect(m.howToPlay.length, m.id).toBeGreaterThan(0);
      for (const h of m.howToPlay) for (const x of [h.title, h.text]) {
        expect(textIn(x, 'en', 'en'), m.id).not.toBe('');
        expect(textIn(x, 'it', 'en'), m.id).not.toBe(textIn(x, 'en', 'en'));
      }
    }
  });

  it('GDD 14 rule 20b: a Ruleset played another way has its own "How to play", with the same checks', () => {
    const files = new Map(bundledPackFiles('openoca'));
    const own = validatePack(files, { gameVersion: '0.1.0', language: 'en' });
    if (!own.ok) throw new Error('openoca is not valid');
    // The others have none of their own: the Mode's is shown.
    expect([...own.pack.rulesets.values()].filter(r => r.howToPlay).map(r => r.id)).toEqual(['quiz-challenge']);
    for (const h of own.pack.rulesets.get('quiz-challenge')!.howToPlay!) for (const x of [h.title, h.text]) expect(textIn(x, 'it', 'en')).not.toBe(textIn(x, 'en', 'en'));

    const doc = JSON.parse(new TextDecoder().decode(files.get('rulesets/quiz-challenge.json')!)) as { how_to_play: { title: string; text: string }[] };
    doc.how_to_play[0].title = 'x'.repeat(HOW_TO_PLAY_TITLE_CHARS + 1);
    files.set('rulesets/quiz-challenge.json', new TextEncoder().encode(JSON.stringify(doc)));
    expect(validatePack(files, { gameVersion: '0.1.0', language: 'en' }).problems.map(p => [p.severity, p.file, p.path, p.code])).toEqual([
      ['warning', 'rulesets/quiz-challenge.json', 'how_to_play[0].title', 'how_to_play_long'],
    ]);
  });

  it('GDD 14 rule 20b: a "How to play" longer than its limits is a warning, in the language it is long in', () => {
    const files = new Map(bundledPackFiles('openoca'));
    const it = JSON.parse(new TextDecoder().decode(files.get('modes/coop.it.json')!)) as { how_to_play: { title: string; text: string }[] };
    it.how_to_play[1].text = 'x'.repeat(HOW_TO_PLAY_TEXT_CHARS + 1);
    files.set('modes/coop.it.json', new TextEncoder().encode(JSON.stringify(it)));
    const r = validatePack(files, { gameVersion: '0.1.0', language: 'en' });
    expect(r.ok).toBe(true);
    expect(r.problems.map(p => [p.severity, p.file, p.path, p.code, p.params])).toEqual([
      ['warning', 'modes/coop.json', 'how_to_play[1].text', 'how_to_play_long', { language: 'it', length: HOW_TO_PLAY_TEXT_CHARS + 1, max: HOW_TO_PLAY_TEXT_CHARS }],
    ]);
  });

  it('GDD 32 AC-07: the openoca pack has ten themes, three of them dark, all passing D2–D6', () => {
    const r = validatePack(bundledPackFiles('openoca'), { gameVersion: '0.1.0', language: 'it' });
    expect(r.problems).toEqual([]);
    if (!r.ok) return;
    expect([...r.pack.themes.keys()].sort()).toEqual(['christmas', 'cyberpunk', 'downtown', 'fantasy', 'japan', 'marina', 'mountain', 'openoca', 'sol-y-socarrat', 'space']);
    expect([...r.pack.themes].filter(([, t]) => t.colors.dark).map(([id]) => id).sort()).toEqual(['cyberpunk', 'fantasy', 'space']);
  });
});
