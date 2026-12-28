// design/gdd/pack-format.md, Acceptance Criteria AC-01, AC-05..AC-19, AC-24..AC-26, AC-29, AC-30;
// design/gdd/event-triggers.md, Validazione.
import { describe, expect, it } from 'vitest';
import { textIn } from '../../../../src/game/pack/text';
import { validatePack, type ValidationResult } from '../../../../src/game/pack/validate';
import { files, fixture, OPENOCA_PLAYERS, type FixtureDocs } from './fixture';
import { deltaE } from '../../../../src/game/pack/color';
import { EFFECT_TYPES, Effect as EffectSchema } from '../../../../src/game/pack/schema';

const OPTS = { gameVersion: '0.1.0', language: 'it' };

function check(docs: FixtureDocs, opts = OPTS): ValidationResult {
  return validatePack(files(docs), opts);
}
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error');
const warnings = (r: ValidationResult) => r.problems.filter(p => p.severity === 'warning');
const codes = (list: ReturnType<typeof errors>) => list.map(p => p.code);

/** Edits a document of the fixture in place. */
function edit<T>(docs: FixtureDocs, path: string, f: (d: T) => void): FixtureDocs {
  f(docs[path] as T);
  return docs;
}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('the fixture', () => {
  it('is valid, with no problems at all', () => {
    const r = check(fixture());
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('AC-01: as a folder and inside one zip folder it gives the same (empty) list', () => {
    expect(validatePack(files(fixture(), 'mio_pack/'), OPTS).problems).toEqual(check(fixture()).problems);
  });
});

describe('manifest and versions', () => {
  it('AC-05: with the game at 0.2.1, packs for 0.2.5 and 0.1.0 load, 0.3.0 and 1.0.0 get one error', () => {
    const at = (v: string) => check(edit<Json>(fixture(), 'pack.json', m => { m.game_version = v; }), { gameVersion: '0.2.1', language: 'it' });
    expect(at('0.2.5').ok).toBe(true);
    expect(at('0.1.0').ok).toBe(true);
    for (const v of ['0.3.0', '1.0.0']) {
      const r = at(v);
      expect(r.problems).toHaveLength(1);
      expect(r.problems[0].message).toContain('0.2.1');
      expect(r.problems[0].message).toContain(v);
    }
  });

  it('AC-06: a non-semver version gives an error with a semver example', () => {
    for (const [key, value] of [['version', '1.0'], ['game_version', 'v1']]) {
      const r = check(edit<Json>(fixture(), 'pack.json', m => { m[key] = value; }));
      expect(errors(r).map(p => [p.path, p.code])).toEqual([[key, 'bad_semver']]);
      expect(errors(r)[0].message).toContain('1.2.0');
    }
  });

  it('AC-07: a complete pack without events.json fails; a derived pack with only a theme passes structure', () => {
    const missing = fixture();
    delete missing['events.json'];
    expect(errors(check(missing)).map(p => [p.file, p.code])).toEqual([['events.json', 'file_missing']]);

    const full = fixture();
    const derived: FixtureDocs = {
      'pack.json': { ...(full['pack.json'] as Json), id: 'fixture_en', base: { id: 'fixture', min_version: '1.0.0' } },
      'themes/classic/theme.json': full['themes/classic/theme.json'],
    };
    expect(codes(errors(check(derived)))).toEqual(['derived_not_supported']);
  });

  it('AC-08: a base equal to the pack itself is an error', () => {
    const r = check(edit<Json>(fixture(), 'pack.json', m => { m.base = { id: 'fixture', min_version: '1.0.0' }; }));
    expect(codes(errors(r))).toContain('base_same_id');
  });
});

describe('JSON and texts', () => {
  it('AC-09: an unknown key, a duplicate key and __proto__ each give an error at their exact path', () => {
    const docs = fixture();
    edit<Json>(docs, 'tile_types.json', t => { t.goose.nmae = 'x'; });
    docs['board.json'] = '{ "length": 30, "length": 31, "tiles": {} }';
    docs['rules.json'] = JSON.stringify(docs['rules.json']).replace('"dice":', '"__proto__": 1, "dice":');
    const found = errors(check(docs)).map(p => [p.file, p.path, p.code]);
    expect(found).toEqual(expect.arrayContaining([
      ['tile_types.json', 'goose.nmae', 'unknown_key'],
      ['board.json', 'length', 'duplicate_key'],
      ['rules.json', '__proto__', 'forbidden_key'],
    ]));
  });

  it('AC-10: a title without the default language is an error; a missing language falls back to it', () => {
    const r = check(edit<Json>(fixture(), 'events.json', e => { e.director[0].title = { en: 'Storm' }; }));
    expect(errors(r).map(p => [p.path, p.code])).toEqual([['director[0].title', 'missing_text']]);
    expect(textIn({ it: 'Temporale', en: 'Storm' }, 'de', 'it')).toBe('Temporale');
  });

  it('a blank required text is an error', () => {
    const r = check(edit<Json>(fixture(), 'tile_types.json', t => { t.goose.name = '   '; }));
    expect(codes(errors(r))).toEqual(['blank_text']);
  });
});

describe('effects, tiles, board, events, attributes', () => {
  it('AC-12: an unknown effect type lists all fifteen known effects (GDD 35 adds flood, drain and hold, GDD 36 strike and deal)', () => {
    const r = check(edit<Json>(fixture(), 'tile_types.json', t => { t.goose.effects = [{ type: 'teleport' }]; }));
    expect(codes(errors(r))).toEqual(['bad_effect_type']);
    expect(EFFECT_TYPES).toHaveLength(15);
    const listed = String(errors(r)[0].params.allowed).split(', ');
    expect(listed).toEqual([...EFFECT_TYPES]);
    for (const e of EFFECT_TYPES) expect(errors(r)[0].message).toContain(e);
  });

  it('the schema has one branch per effect of EFFECT_TYPES, and none for a type outside it', () => {
    const samples: Record<string, object> = {
      attribute: { type: 'attribute', attribute: 'money', delta: 1 }, move: { type: 'move', by: 2 }, move_to: { type: 'move_to', to: 3 },
      move_again: { type: 'move_again' }, skip: { type: 'skip', turns: 1 }, trap: { type: 'trap' }, release: { type: 'release' },
      reroll: { type: 'reroll' }, event: { type: 'event', group: 'events' }, question: { type: 'question', category: 'history' },
      flood: { type: 'flood', count: 'level' }, drain: { type: 'drain', count: 2, where: 'near_subject' },
      strike: { type: 'strike', hit: 0.5, steps: 0 }, deal: { type: 'deal' }, hold: { type: 'hold', actor: 'fox', times: 1 },
    };
    expect(Object.keys(samples).sort()).toEqual([...EFFECT_TYPES].sort());
    for (const [type, sample] of Object.entries(samples)) expect(EffectSchema.safeParse(sample).success, type).toBe(true);
    for (const type of ['teleport', 'swap', '']) expect(EffectSchema.safeParse({ type }).success, type).toBe(false);
  });

  it('a hold on an actor the rules do not declare is an error', () => {
    const r = check(edit<Json>(fixture(), 'tile_types.json', t => { t.goose.effects = [{ type: 'hold', actor: 'nobody', times: 1 }]; }));
    expect(codes(errors(r))).toEqual(['unknown_actor']);
  });

  it('AC-13: move by 0 and min 3 max 1 are errors, min 2 max 2 a warning', () => {
    const r = check(edit<Json>(fixture(), 'tile_types.json', t => {
      t.a = { name: 'A', effects: [{ type: 'move', by: 0 }], look: 'a', relief: 'neutral' };
      t.b = { name: 'B', effects: [{ type: 'move', min: 3, max: 1 }], look: 'b', relief: 'neutral' };
      t.c = { name: 'C', effects: [{ type: 'move', min: 2, max: 2 }], look: 'c', relief: 'neutral' };
    }));
    expect(codes(errors(r))).toEqual(['move_zero', 'range_inverted']);
    expect(codes(warnings(r))).toEqual(['range_single']);
  });

  it('AC-14: a tile at 0, one at length and a move_to past length give three errors', () => {
    const r = check(edit<Json>(fixture(), 'board.json', b => {
      b.tiles['0'] = { type: 'goose' };
      b.tiles['30'] = { type: 'goose' };
      b.tiles['7'] = { type: 'bridge', effects: [{ type: 'move_to', to: 31 }] };
    }));
    expect(codes(errors(r))).toEqual(['tile_out_of_board', 'move_to_out_of_board', 'tile_out_of_board']);
  });

  it('AC-15: by_destination to 12 is a bonus on tile 6 and a malus on tile 20; without move_to it is an error', () => {
    const r = check(edit<Json>(fixture(), 'board.json', b => { b.tiles['20'] = { type: 'bridge' }; }));
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    expect(r.pack.board.tiles.get(6)!.relief).toBe('bonus');
    expect(r.pack.board.tiles.get(20)!.relief).toBe('malus');
    const bad = check(edit<Json>(fixture(), 'tile_types.json', t => { t.bridge.effects = []; }));
    expect(codes(errors(bad))).toContain('by_destination_no_move_to');
  });

  it('GDD 4 AC-02: an event that changes fame, never declared, is an error naming it; so is a trigger that reads it', () => {
    const docs = edit<Json>(fixture(), 'events.json', e => { e.events[0].effects = [{ type: 'attribute', attribute: 'fame', delta: 5 }]; });
    edit<Json>(docs, 'rules.json', r => { r.triggers.push({ id: 'famous', at: 'attribute_threshold', attribute: 'fame', at_least: 10, group: 'director' }); });
    const bad = errors(check(docs)).filter(p => p.code === 'unknown_attribute');
    expect(bad.map(p => [p.file, p.params.id])).toEqual([['events.json', 'fame'], ['rules.json', 'fame']]);
  });

  it('AC-16: options with target all, no effects nor options, a duplicate id and default 2 give four errors', () => {
    const r = check(edit<Json>(fixture(), 'events.json', e => {
      const opts = [{ label: 'Sì', effects: [] }, { label: 'No', effects: [] }];
      e.events.push(
        { id: 'a', title: 'A', text: '', target: 'all', options: opts },
        { id: 'b', title: 'B', text: '', target: 'current' },
        { id: 'gift', title: 'C', text: '', target: 'current', effects: [] },
        { id: 'd', title: 'D', text: '', target: 'current', options: opts, default: 2 },
      );
    }));
    expect(codes(errors(r))).toEqual(['event_options_all', 'event_effects_and_options', 'duplicate_id', 'event_default']);
  });

  it('AC-17: an attribute effect on position, initial 150 with max 100 and delta 2.5 give three errors', () => {
    const docs = fixture();
    edit<Json>(docs, 'tile_types.json', t => {
      t.a = { name: 'A', effects: [{ type: 'attribute', attribute: 'position', delta: 1 }], look: 'a', relief: 'neutral' };
      t.b = { name: 'B', effects: [{ type: 'attribute', attribute: 'money', delta: 2.5 }], look: 'b', relief: 'neutral' };
    });
    edit<Json[]>(docs, 'attributes.json', a => { a.push({ id: 'life', label: 'Vita', initial: 150, max: 100, icon: 'heart' }); });
    expect(codes(errors(check(docs))).sort()).toEqual(['attribute_initial_out_of_bounds', 'attribute_position', 'wrong_type']);
  });

  it('position may only have label and icon', () => {
    const r = check(edit<Json[]>(fixture(), 'attributes.json', a => { a[0].initial = 3; }));
    expect(codes(errors(r))).toEqual(['reserved_attribute']);
  });
});

describe('result and read-only pack', () => {
  it('AC-18: errors from two files plus one read error for an unreadable third', () => {
    const docs = fixture();
    edit<Json>(docs, 'tile_types.json', t => { t.goose.relief = 'huge'; t.bridge.look = 'Bad Look'; });
    edit<Json>(docs, 'board.json', b => { b.length = 1; b.extra = true; });
    docs['events.json'] = '{ "events": [ }';
    const r = check(docs);
    expect(errors(r).map(p => [p.file, p.code])).toEqual([
      ['events.json', 'json_syntax'],
      ['tile_types.json', 'bad_value'],
      ['tile_types.json', 'bad_format'],
      ['board.json', 'too_small'],
      ['board.json', 'unknown_key'],
    ].sort(([a], [b]) => (a === 'events.json' ? -1 : b === 'events.json' ? 1 : 0)));
  });

  it('AC-19: a valid pack cannot be changed and carries its id and version', () => {
    const r = check(fixture());
    if (!r.ok) throw new Error('fixture should be valid');
    expect(() => { (r.pack.rules as Json).max_chain = 1; }).toThrow();
    expect(() => (r.pack.events as Map<string, unknown>).set('x', [])).toThrow();
    expect(r.pack.rules.max_chain).toBe(8);
    expect([r.pack.manifest.id, r.pack.manifest.version]).toEqual(['fixture', '1.0.0']);
    expect(r.hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('the hash ignores CRLF line ends and changes with the content', () => {
    const lf = check(fixture());
    const crlfFiles = new Map([...files(fixture())].map(([p, b]) => [p, new TextEncoder().encode(new TextDecoder().decode(b).replace(/\n/g, '\r\n'))]));
    const crlf = validatePack(crlfFiles, OPTS);
    const other = check(edit<Json>(fixture(), 'pack.json', m => { m.version = '1.0.1'; }));
    if (!lf.ok || !crlf.ok || !other.ok) throw new Error('all three should be valid');
    expect(crlf.hash).toBe(lf.hash);
    expect(other.hash).not.toBe(lf.hash);
  });

  it('a pack id like "constructor" never finds a function', () => {
    const r = check(edit<Json>(fixture(), 'board.json', b => { b.tiles['3'] = { type: 'constructor' }; }));
    expect(codes(errors(r))).toEqual(['unknown_tile_type']);
  });
});

describe('theme colours', () => {
  const theme = (f: (c: Json) => void): FixtureDocs => edit<Json>(fixture(), 'themes/classic/theme.json', t => f(t.colors));

  it('AC-24: the openoca palette passes; blue at ΔE < 20 from violet names the pair', () => {
    expect(check(fixture()).ok).toBe(true);
    const players = OPENOCA_PLAYERS.map(p => p.color);
    const distances = players.flatMap((a, i) => players.slice(i + 1).map(b => deltaE(a, b)));
    expect(Math.abs(Math.min(...distances) - 20.9)).toBeLessThanOrEqual(0.1);
    const r = check(theme(c => { c.players[1] = { color: '#9a78d0' }; }));
    const close = errors(r).filter(p => p.code === 'color_too_close');
    expect(close).toHaveLength(1);
    expect(close[0].params).toMatchObject({ a: '#9a78d0', b: '#9470d4' });
  });

  it('AC-25: a player at L* 40, the director at C* 12 and a sky at Y 0.40 give three errors with value and limit', () => {
    const r = check(theme(c => {
      c.players[0] = { color: '#b0303f' };
      c.director = '#5c6080';
      c.forced_dark_sky = '#a0acb4';
    }));
    const found = errors(r).filter(p => ['color_lightness', 'color_chroma_high', 'color_sky_too_bright'].includes(p.code));
    expect(found.map(p => p.code).sort()).toEqual(['color_chroma_high', 'color_lightness', 'color_sky_too_bright']);
    for (const p of found) expect(Object.keys(p.params)).toEqual(expect.arrayContaining(['value']));
    const missing = check(theme(c => { delete c.table_frame; }));
    expect(errors(missing).map(p => [p.path, p.code])).toEqual([['colors.table_frame', 'missing_key']]);
  });

  it('GDD 32 rule 2b: an event group look with a known icon, a readable colour and a label passes', () => {
    const r = check(edit<Json>(fixture(), 'themes/classic/theme.json', t => {
      t.event_groups = { events: { icon: 'chance', color: '#7a55c8', label: 'Imprevisto' }, director: { label: { it: 'Regista' } } };
    }));
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([]);
  });

  it('GDD 32 rule 2b: an unknown icon and a pale colour are errors, an unknown group a warning', () => {
    const r = check(edit<Json>(fixture(), 'themes/classic/theme.json', t => {
      t.event_groups = { events: { icon: 'dragon' }, director: { color: '#f4efe6' }, ghosts: { icon: 'star' } };
    }));
    expect(errors(r).map(p => [p.path, p.code])).toEqual([
      ['event_groups.events.icon', 'event_group_icon_unknown'],
      ['event_groups.director.color', 'color_contrast'],
    ]);
    expect(warnings(r).map(p => [p.path, p.code])).toEqual([['event_groups.ghosts', 'event_group_unknown']]);
  });

  it('AC-26: 11 colours, a symbol (removed 2026-12-19) and #abc each give an error', () => {
    expect(codes(errors(check(theme(c => { c.players.pop(); }))))).toEqual(['theme_players_count']);
    expect(codes(errors(check(theme(c => { (c.players[1] as Record<string, string>).symbol = 'heart'; }))))).toEqual(['unknown_key']);
    expect(codes(errors(check(theme(c => { c.background = '#abc'; }))))).toEqual(['bad_format']);
  });
});

describe('rules and triggers', () => {
  it('AC-29: max_chain 25, min_lead_loops 6, skip 0 turns and an unknown event group give four errors; max_chain 2 warns', () => {
    const docs = fixture();
    edit<Json>(docs, 'rules.json', r => { r.max_chain = 25; r.min_lead_loops = 6; });
    edit<Json>(docs, 'tile_types.json', t => {
      t.goose.effects = [{ type: 'skip', turns: 0 }];
      t.chance.effects = [{ type: 'event', group: 'nope' }];
    });
    expect(codes(errors(check(docs))).sort()).toEqual(['too_big', 'too_big', 'too_small', 'unknown_group']);
    const low = check(edit<Json>(fixture(), 'rules.json', r => { r.max_chain = 2; }));
    expect(low.ok).toBe(true);
    expect(codes(warnings(low))).toEqual(['max_chain_low']);
  });

  it('AC-30: min > max on an attribute and an effect, delta 12000 and at_most -10000 give four errors and no threshold warning', () => {
    const docs = fixture();
    edit<Json[]>(docs, 'attributes.json', a => { a.push({ id: 'life', label: 'Vita', initial: 7, min: 10, max: 5, icon: 'heart' }, { id: 'luck', label: 'Fortuna', initial: 0, icon: 'clover' }); });
    edit<Json>(docs, 'tile_types.json', t => {
      t.a = { name: 'A', effects: [{ type: 'attribute', attribute: 'money', min: 8, max: 3 }], look: 'a', relief: 'neutral' };
      t.b = { name: 'B', effects: [{ type: 'attribute', attribute: 'money', delta: 12000 }], look: 'b', relief: 'neutral' };
    });
    edit<Json>(docs, 'rules.json', r => { r.triggers.push({ id: 'low_luck', at: 'attribute_threshold', attribute: 'luck', at_most: -10000, group: 'events' }); });
    const r = check(docs);
    expect(codes(errors(r)).sort()).toEqual(['attribute_bounds', 'range_inverted', 'too_big', 'too_small']);
    expect(codes(warnings(r))).not.toContain('threshold_unreachable');
  });

  it('AC-30: cooldown_rounds 1 warns on round_start, not on tile_landed', () => {
    const at = (point: string) => check(edit<Json>(fixture(), 'rules.json', r => {
      r.triggers[1] = { id: 'x', at: point, group: 'director', cooldown_rounds: 1 };
    }));
    expect(codes(warnings(at('round_start')))).toEqual(['trigger_cooldown_useless']);
    expect(warnings(at('tile_landed'))).toEqual([]);
  });

  it('GDD 10: a duplicate id, a condition the point does not admit and a threshold without a bound are errors', () => {
    const r = check(edit<Json>(fixture(), 'rules.json', r => {
      r.triggers.push(
        { id: 'bankruptcy', at: 'round_start', group: 'director' },
        { id: 'y', at: 'match_start', round: { from: 1 }, group: 'director' },
        { id: 'z', at: 'attribute_threshold', attribute: 'money', group: 'bankruptcy' },
      );
    }));
    expect(codes(errors(r))).toEqual(['duplicate_id', 'trigger_fields', 'trigger_threshold']);
  });

  it('GDD 10: chance 0, to < from and a subjectless rule on current events are warnings', () => {
    const r = check(edit<Json>(fixture(), 'rules.json', r => {
      r.triggers.push(
        { id: 'a', at: 'round_start', group: 'director', chance: 0 },
        { id: 'b', at: 'round_end', group: 'director', round: { from: 5, to: 3 } },
        { id: 'c', at: 'round_start', group: 'events' },
      );
    }));
    expect(r.ok).toBe(true);
    expect(codes(warnings(r))).toEqual(['trigger_never', 'trigger_round_range', 'trigger_no_subject']);
  });

  it('actors: a window with min above max, an unknown group and a repeated id are errors, a window of 0 a warning', () => {
    const a = (id: string, group: string, min: number, max: number) => ({ id, name: id, icon: 'director', presence: { chance: { min, max }, every: 4 }, group });
    const bad = check(edit<Json>(fixture(), 'rules.json', r => { r.actors = [a('x', 'nope', 80, 50), a('x', 'director', 10, 20)]; }));
    expect(codes(errors(bad)).sort()).toEqual(['actor_presence_range', 'duplicate_actor', 'unknown_group']);
    const never = check(edit<Json>(fixture(), 'rules.json', r => { r.actors = [a('x', 'director', 0, 0)]; }));
    expect(never.ok).toBe(true);
    expect(codes(warnings(never))).toEqual(['actor_never']);
  });

  it('the statue of an actor: a fox from 2 to 20 tall loads; another figure or a height out of range is an error (GDD 35 rule 27g)', () => {
    const withStatue = (statue: Json) => check(edit<Json>(fixture(), 'rules.json', r => { r.actors = [{ id: 'fox', name: 'Fox', icon: 'director', group: 'director', statue }]; }));
    const ok = withStatue({ figure: 'fox', height: 9 });
    expect(ok.ok).toBe(true);
    if (!ok.ok) throw new Error('not valid');
    expect(ok.pack.rules.actors?.[0].statue).toEqual({ figure: 'fox', height: 9 });
    expect(withStatue({ figure: 'dragon', height: 9 }).ok).toBe(false);
    expect(codes(errors(withStatue({ figure: 'fox', height: 1 })))).toEqual(['too_small']);
    expect(withStatue({ figure: 'fox', height: 21 }).ok).toBe(false);
  });

  it('an older director block loads as the actor "director" with a warning; with actors too it is an error (GDD 35 rule 9)', () => {
    const old = check(edit<Json>(fixture(), 'rules.json', r => { r.director = { presence: { min: 20, max: 40 }, every_loops: 4, group: 'director' }; }));
    expect(old.ok).toBe(true);
    expect(codes(warnings(old))).toEqual(['director_renamed']);
    if (!old.ok) throw new Error('not valid');
    expect(old.pack.rules.actors).toEqual([{ id: 'director', name: '', icon: 'director', presence: { chance: { min: 20, max: 40 }, every: 4 }, group: 'director' }]);
    expect(old.pack.rules.director).toBeUndefined();
    const both = check(edit<Json>(fixture(), 'rules.json', r => {
      r.director = { presence: { min: 20, max: 40 }, every_loops: 4, group: 'director' };
      r.actors = [{ id: 'x', name: 'x', icon: 'director', group: 'director' }];
    }));
    expect(codes(errors(both))).toEqual(['director_and_actors']);
  });

  it('a group nobody uses is a warning', () => {
    const r = check(edit<Json>(fixture(), 'events.json', e => { e.spare = [{ id: 'x', title: 'X', text: '', target: 'all', effects: [] }]; }));
    expect(codes(warnings(r))).toEqual(['unused_group']);
  });
});

describe('text_braces (GDD 5, rule 6 and AC-08)', () => {
  it('an event text with {name} is a warning with file and path; the pack still plays', () => {
    const docs = fixture();
    (docs['events.json'] as { events: { text: string }[] }).events[0].text = 'Ciao {name}, trovi delle monete.';
    const r = validatePack(files(docs), { gameVersion: '0.1.0', language: 'it' });
    expect(r.ok).toBe(true);
    const w = r.problems.filter(p => p.code === 'text_braces');
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ severity: 'warning', file: 'events.json' });
    expect(w[0].path).toContain('text');
  });
});
