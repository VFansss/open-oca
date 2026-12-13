// design/gdd/modes-rulesets.md (GDD 14) rule 30: the validator's side of playlists.
import { describe, expect, it } from 'vitest';
import { validatePack, type ValidationResult } from '../../../../src/game/pack/validate';
import { files, fixture, type FixtureDocs } from './fixture';

const OPTS = { gameVersion: '0.1.0', language: 'it' };
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function library(): Json {
  const d = fixture() as Json;
  return {
    'pack.json': { ...d['pack.json'], play: { ruleset: 'plain' } },
    'boards/main.json': d['board.json'],
    'tiles/main.json': d['tile_types.json'],
    'attributes/main.json': d['attributes.json'],
    'rules/main.json': d['rules.json'],
    'events/main.json': d['events.json'],
    'themes/classic/theme.json': d['themes/classic/theme.json'],
    'themes/night/theme.json': { ...d['themes/classic/theme.json'], name: 'Night' },
    'modes/classic.json': { id: 'classic', name: 'Classic', board: 'boards/main.json', tiles: 'tiles/', attributes: 'attributes/', rules: 'rules/main.json', events: 'events/', themes: 'themes/' },
    'rulesets/plain.json': { id: 'plain', name: 'Plain', mode: 'classic' },
    'rulesets/duel.json': { id: 'duel', name: 'Duel', mode: 'classic', players: { total: [2, 2] }, theme: { allowed: ['classic'] } },
    'rulesets/crowd.json': { id: 'crowd', name: 'Crowd', mode: 'classic', players: { total: [4, 6] } },
  };
}
const check = (docs: FixtureDocs): ValidationResult => validatePack(files(docs), OPTS);
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error').map(p => [p.code, p.file, p.path]);

describe('playlists (GDD 14 rule 30)', () => {
  it('a pack without playlists has none', () => {
    const r = check(library());
    expect(r.ok && [...r.pack.playlists.keys()]).toEqual([]);
  });

  it('a playlist resolves its entries, its order (sequence by default) and the players every entry allows', () => {
    const docs = library();
    docs['playlists/mix.json'] = { id: 'mix', name: 'Mix', entries: [{ ruleset: 'plain', theme: 'night' }, { ruleset: 'duel' }] };
    const r = check(docs);
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    expect(r.pack.playlists.get('mix')).toMatchObject({
      order: 'sequence', entries: [{ ruleset: 'plain', theme: 'night' }, { ruleset: 'duel', theme: null }], players: { total: [2, 2], humans: null },
    });
  });

  it('an unknown Ruleset, a theme the Ruleset does not allow, players no entry shares, a wrong id: each an error at its path', () => {
    const docs = library();
    docs['playlists/a.json'] = { id: 'a', name: 'A', entries: [{ ruleset: 'ghost' }] };
    docs['playlists/b.json'] = { id: 'b', name: 'B', entries: [{ ruleset: 'duel', theme: 'night' }] };
    docs['playlists/c.json'] = { id: 'c', name: 'C', entries: [{ ruleset: 'duel' }, { ruleset: 'crowd' }] };
    docs['playlists/d.json'] = { id: 'x', name: 'D', entries: [{ ruleset: 'plain' }] };
    docs['playlists/e.json'] = { id: 'e', name: 'E', entries: [] };
    expect(errors(check(docs))).toEqual([
      ['unknown_ruleset', 'playlists/a.json', 'entries[0].ruleset'],
      ['playlist_theme_not_allowed', 'playlists/b.json', 'entries[0].theme'],
      ['playlist_players_disjoint', 'playlists/c.json', 'entries'],
      ['id_not_file_name', 'playlists/d.json', 'id'],
      [expect.any(String), 'playlists/e.json', 'entries'],
    ]);
  });

  it('a playlist translation (.it.json) gives its Italian name', () => {
    const docs = library();
    docs['pack.json'] = { ...docs['pack.json'], default_language: 'en' };
    docs['playlists/mix.json'] = { id: 'mix', name: 'Mix', entries: [{ ruleset: 'plain' }] };
    docs['playlists/mix.it.json'] = { name: 'Miscela' };
    const r = check(docs);
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    expect(r.pack.playlists.get('mix')!.name).toEqual({ en: 'Mix', it: 'Miscela' });
  });
});
