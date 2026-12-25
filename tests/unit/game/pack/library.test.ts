// design/gdd/modes-rulesets.md (GDD 14), Acceptance Criteria AC-04..AC-07, AC-11, AC-12, and
// the Edge Cases of the library; ADR-0004, Validation Criteria.
import { describe, expect, it } from 'vitest';
import { validatePack, type Pack, type ValidationResult } from '../../../../src/game/pack/validate';
import { eventCount, resolveSetup } from '../../../../src/game/pack/setup';
import { files, fixture, type FixtureDocs } from './fixture';

const OPTS = { gameVersion: '0.1.0', language: 'it' };
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const check = (docs: FixtureDocs): ValidationResult => validatePack(files(docs), OPTS);
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error');
const codes = (r: ValidationResult) => errors(r).map(p => p.code);
function valid(docs: FixtureDocs): Pack {
  const r = check(docs);
  if (!r.ok) throw new Error(JSON.stringify(r.problems, null, 2));
  return r.pack;
}

/** The fixture pack as a library: one Mode, the Rulesets "director" (default) and "original" (no director). */
function library(): Json {
  const d = fixture() as Json;
  const rules = { ...d['rules.json'], triggers: [d['rules.json'].triggers[0]], actors: [{ id: 'director', name: 'The director', icon: 'director', presence: { chance: { min: 20, max: 40 }, every: 4 }, group: 'director' }] };
  return {
    'pack.json': { ...d['pack.json'], play: { ruleset: 'director' } },
    'boards/main.json': d['board.json'],
    'tiles/main.json': d['tile_types.json'],
    'attributes/main.json': d['attributes.json'],
    'rules/main.json': rules,
    'events/main.json': d['events.json'],
    'themes/classic/theme.json': d['themes/classic/theme.json'],
    'modes/classic.json': { id: 'classic', name: 'Classic', board: 'boards/main.json', tiles: 'tiles/', attributes: 'attributes/', rules: 'rules/main.json', events: 'events/', themes: 'themes/' },
    'rulesets/director.json': { id: 'director', name: 'With the director', mode: 'classic' },
    'rulesets/original.json': { id: 'original', name: 'Original', mode: 'classic', actors: null },
  };
}

/** A second theme, `notte`, with an events.json of its own. */
function withThemeEvents(docs: Json, events: Json): Json {
  docs['themes/notte/theme.json'] = { ...docs['themes/classic/theme.json'], name: 'Notte' };
  docs['themes/notte/events.json'] = events;
  return docs;
}

/** An events.json for `notte` that calls every common event, with its own words for `gift`. */
const ALL_REFS = (): Json => ({
  events: [{ id: 'gift', title: 'Dono della luna' }],
  director: [{ id: 'storm' }],
  bankruptcy: [{ id: 'broke' }],
});

describe('a pack as a library (GDD 14 rules 19–23)', () => {
  it('is valid, with its Modes, Rulesets and default Ruleset, and no problems', () => {
    const r = check(library());
    expect(r.problems).toEqual([]);
    const pack = valid(library());
    expect([...pack.modes.keys()]).toEqual(['classic']);
    expect([...pack.rulesets.keys()].sort()).toEqual(['director', 'original']);
    expect(pack.defaultRuleset).toBe('director');
    expect(pack.rules.actors?.[0]?.group).toBe('director'); // the pack's fields are the default Ruleset's
  });

  it('a Ruleset with director null has no director and does not draw from its group (F1)', () => {
    const pack = valid(library());
    expect(pack.rulesets.get('original')!.rules.director).toBeUndefined();
    expect(pack.rulesets.get('original')!.groups).toEqual(['bankruptcy', 'events']);
    expect(pack.rulesets.get('director')!.groups).toEqual(['bankruptcy', 'director', 'events']);
    expect(eventCount(pack, 'director', 'classic')).toBe(3);
    expect(eventCount(pack, 'original', 'classic')).toBe(2);
  });

  it('without play.ruleset the first Ruleset by id is the default; an unknown one is an error', () => {
    const docs = library();
    delete docs['pack.json'].play;
    expect(valid(docs).defaultRuleset).toBe('director');
    docs['pack.json'].play = { ruleset: 'nessuno' };
    expect(codes(check(docs))).toEqual(['unknown_ruleset']);
  });

  it('root files next to modes/ enter no Mode: a warning', () => {
    const docs = library();
    docs['board.json'] = docs['boards/main.json'];
    const r = check(docs);
    expect(r.ok).toBe(true);
    expect(r.problems.map(p => [p.severity, p.code, p.file])).toEqual([['warning', 'root_file_unused', 'board.json']]);
  });

  it('a reference outside its folder, or to nothing, is an error', () => {
    const docs = library();
    docs['modes/classic.json'].board = 'tiles/main.json';
    docs['modes/classic.json'].events = ['events/main.json', 'events/altri/'];
    expect(errors(check(docs)).map(p => [p.code, p.path])).toEqual([['resource_wrong_folder', 'board'], ['missing_resource', 'events[1]']]);
  });

  it('a folder reference takes every file inside, in path order; two files with one event id are an error (decision 6)', () => {
    const docs = library();
    docs['events/zz.json'] = { events: [{ id: 'gift', title: 'Ancora', text: '', target: 'current', effects: [] }] };
    expect(errors(check(docs)).map(p => [p.code, p.file])).toEqual([['duplicate_id', 'events/zz.json']]);
  });

  it('a Mode extends another and edits its list of references with add and remove (rule 22)', () => {
    const docs = library();
    docs['events/extra.json'] = { extra: [{ id: 'bonus', title: 'Bonus', text: '', target: 'current', effects: [] }] };
    docs['modes/classic.json'].events = 'events/main.json';
    docs['modes/lunga.json'] = { id: 'lunga', name: 'Lunga', extends: 'classic', events: { add: ['events/extra.json'] } };
    const pack = valid(docs);
    expect([...pack.modes.get('lunga')!.events.keys()]).toEqual(['events', 'director', 'bankruptcy', 'extra']);
    expect([...pack.modes.get('classic')!.events.keys()]).toEqual(['events', 'director', 'bankruptcy']);
  });

  it('a Mode whose id is not its file name is an error', () => {
    const docs = library();
    docs['modes/classic.json'].id = 'altra';
    expect(codes(check(docs))).toContain('id_not_file_name');
  });
});

describe('Rulesets (GDD 14 rule 21)', () => {
  it('AC-06: a Ruleset with triggers is an error, named as a key a Ruleset cannot change', () => {
    const docs = library();
    docs['rulesets/original.json'].triggers = [];
    expect(errors(check(docs)).map(p => [p.code, p.file, p.path])).toEqual([['ruleset_key_not_allowed', 'rulesets/original.json', 'triggers']]);
  });

  it('AC-07: Rulesets extending each other give extends_cycle with the chain; four levels give extends_too_deep', () => {
    const cycle = library();
    cycle['rulesets/a.json'] = { id: 'a', name: 'A', extends: 'b' };
    cycle['rulesets/b.json'] = { id: 'b', name: 'B', extends: 'a' };
    const found = errors(check(cycle)).filter(p => p.code === 'extends_cycle').map(p => p.params.chain);
    expect(found).toEqual(['a → b → a', 'b → a → b']);

    const deep = library();
    deep['rulesets/a.json'] = { id: 'a', name: 'A', extends: 'b' };
    deep['rulesets/b.json'] = { id: 'b', name: 'B', extends: 'c' };
    deep['rulesets/c.json'] = { id: 'c', name: 'C', extends: 'director' };
    expect(errors(check(deep)).map(p => [p.code, p.file])).toEqual([['extends_too_deep', 'rulesets/a.json']]);
  });

  it('a child Ruleset takes its parent\'s Mode and keys, and overrides some', () => {
    const docs = library();
    docs['rulesets/corta.json'] = { id: 'corta', name: 'Corta', extends: 'original', max_rounds: 10 };
    const rs = valid(docs).rulesets.get('corta')!;
    expect(rs.mode).toBe('classic');
    expect(rs.rules.max_rounds).toBe(10);
    expect(rs.rules.director).toBeUndefined();
  });

  it('mode and extends together, or neither, is an error; an unknown Mode is an error', () => {
    const both = library();
    both['rulesets/original.json'].extends = 'director';
    expect(codes(check(both))).toContain('ruleset_needs_one_parent');
    const none = library();
    delete none['rulesets/original.json'].mode;
    expect(codes(check(none))).toContain('ruleset_needs_one_parent');
    const unknown = library();
    unknown['rulesets/original.json'].mode = 'gdr';
    expect(errors(check(unknown)).map(p => [p.code, p.path])).toEqual([['unknown_mode', 'mode']]);
  });

  it('players out of range and a theme the Mode does not have are errors', () => {
    const docs = library();
    docs['rulesets/original.json'].players = { total: [4, 2] };
    docs['rulesets/original.json'].theme = { default: 'space' };
    expect(codes(check(docs)).sort()).toEqual(['players_out_of_range', 'theme_not_in_mode']);
  });

  it('a Ruleset narrows the players and the themes', () => {
    const docs = withThemeEvents(library(), ALL_REFS());
    docs['rulesets/duello.json'] = { id: 'duello', name: '1 contro 1', mode: 'classic', players: { total: [2, 2] }, theme: { allowed: ['notte'], default: 'notte' } };
    const rs = valid(docs).rulesets.get('duello')!;
    expect(rs.players.total).toEqual([2, 2]);
    expect(rs.themes).toEqual(['notte']);
    expect(rs.defaultTheme).toBe('notte');
  });
});

describe('a theme declares its events (GDD 14 rules 12–14, 25)', () => {
  it('calls common events with its own words and adds events of its own, in its order', () => {
    const refs = ALL_REFS();
    refs.events.push({ id: 'lanterna', title: 'Lanterna', text: '', target: 'current', effects: [{ type: 'move', by: 1 }] });
    const pack = valid(withThemeEvents(library(), refs));
    const events = resolveSetup(pack, { ruleset: 'director', theme: 'notte', players: 2 }).pack.events;
    expect(events.get('events')!.map(e => [e.id, e.title])).toEqual([['gift', 'Dono della luna'], ['lanterna', 'Lanterna']]);
    expect(events.get('events')![0].effects).toEqual([{ type: 'attribute', attribute: 'money', delta: 20 }]); // the common effects
    expect(eventCount(pack, 'director', 'notte')).toBe(4);
  });

  it('AC-04: a call that carries effects is theme_event_changes_common, with file and path', () => {
    const refs = ALL_REFS();
    refs.events[0] = { id: 'gift', title: 'Dono', text: '', target: 'current', effects: [] };
    expect(errors(check(withThemeEvents(library(), refs))).map(p => [p.code, p.file, p.path])).toEqual([['theme_event_changes_common', 'themes/notte/events.json', 'events[0]']]);
  });

  it('a call to an unknown id, in the wrong group, or with another number of labels is an error', () => {
    const refs = ALL_REFS();
    refs.events.push({ id: 'nessuno' });
    expect(codes(check(withThemeEvents(library(), refs)))).toEqual(['unknown_common_event']);
    const wrong = ALL_REFS();
    wrong.director = [{ id: 'storm' }, { id: 'broke' }]; // broke is a bankruptcy event, called here too
    expect(codes(check(withThemeEvents(library(), wrong)))).toEqual(['common_event_wrong_group', 'duplicate_id']);
    const labels = ALL_REFS();
    labels.events[0].options = ['Uno'];
    expect(codes(check(withThemeEvents(library(), labels)))).toEqual(['option_count_mismatch']);
  });

  it('AC-05: a group no Ruleset uses can be missing; a used group without events in a theme is empty_group', () => {
    const noBankruptcy = library();
    noBankruptcy['rules/main.json'].triggers = [];
    delete noBankruptcy['events/main.json'].bankruptcy;
    const refs = ALL_REFS();
    delete refs.bankruptcy;
    expect(check(withThemeEvents(noBankruptcy, refs)).ok).toBe(true);

    // Both Rulesets use bankruptcy (its trigger is the Mode's): each names the gap.
    expect(errors(check(withThemeEvents(library(), refs))).map(p => [p.code, p.params.theme, p.params.group, p.params.ruleset])).toEqual([
      ['empty_group', 'notte', 'bankruptcy', 'director'],
      ['empty_group', 'notte', 'bankruptcy', 'original'],
    ]);
  });

  it('a group only the Ruleset with the director uses is required by that Ruleset alone', () => {
    const refs = ALL_REFS();
    delete refs.director;
    const docs = withThemeEvents(library(), refs);
    expect(errors(check(docs)).map(p => [p.code, p.params.ruleset])).toEqual([['empty_group', 'director']]);
    docs['rulesets/original.json'].theme = { allowed: ['notte'] };
    docs['rulesets/director.json'].theme = { allowed: ['classic'] };
    expect(check(docs).ok).toBe(true);
  });

  it('AC-12: a theme without events.json has every common event with the common words', () => {
    const pack = valid(library());
    const events = resolveSetup(pack, { ruleset: 'director', theme: 'classic', players: 2 }).pack.events;
    expect([...events].map(([g, list]) => [g, list.map(e => e.title)])).toEqual([['events', ['Regalo']], ['director', ['Temporale']], ['bankruptcy', ['Bancarotta']]]);
  });

  it('texts.events and events.json in one theme is an error', () => {
    const docs = withThemeEvents(library(), ALL_REFS());
    docs['themes/notte/theme.json'].texts = { events: { gift: { title: 'Doppio' } } };
    expect(codes(check(docs))).toEqual(['theme_events_twice']);
  });
});

describe('the order of the Modes (GDD 14 rule 23)', () => {
  /** A library with two more Modes, `lunga` and `alba`, copies of the first. */
  const three = (): Json => {
    const docs = library() as Json;
    for (const id of ['lunga', 'alba']) docs[`modes/${id}.json`] = { ...(docs['modes/classic.json'] as Json), id };
    return docs;
  };

  it('is the one `play.modes` gives, then the Modes it does not name, by id', () => {
    const docs = three();
    expect([...valid(docs).modes.keys()]).toEqual(['alba', 'classic', 'lunga']);
    docs['pack.json'] = { ...(docs['pack.json'] as Json), play: { ruleset: 'director', modes: ['lunga'] } };
    expect([...valid(docs).modes.keys()]).toEqual(['lunga', 'alba', 'classic']);
  });

  it('a Mode the pack does not have is an error on its place in the list', () => {
    const docs = three();
    docs['pack.json'] = { ...(docs['pack.json'] as Json), play: { ruleset: 'director', modes: ['classic', 'nessuna'] } };
    expect(errors(check(docs)).map(p => [p.code, p.path])).toEqual([['unknown_mode', 'play.modes[1]']]);
  });
});

describe('a pack without modes/ (GDD 14 rule 24, AC-11)', () => {
  it('has the Mode and the Ruleset "default", made of its root files', () => {
    const pack = valid(fixture());
    expect([...pack.modes.keys()]).toEqual(['default']);
    expect([...pack.rulesets.keys()]).toEqual(['default']);
    expect(pack.defaultRuleset).toBe('default');
    expect(pack.modes.get('default')!.files).toEqual(['board.json', 'rules.json', 'tile_types.json', 'attributes.json', 'events.json']);
  });

  it('can add Rulesets over the Mode "default"', () => {
    const docs = fixture() as Json;
    docs['rulesets/corta.json'] = { id: 'corta', name: 'Corta', mode: 'default', max_rounds: 12 };
    const pack = valid(docs);
    expect([...pack.rulesets.keys()]).toEqual(['corta']);
    expect(pack.rules.max_rounds).toBe(12);
  });
});
