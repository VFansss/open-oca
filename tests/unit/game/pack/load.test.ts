// design/gdd/pack-loading.md, rules 4–8: derived packs over their base.
import { describe, expect, it } from 'vitest';
import { loadPack, type PackFiles } from '../../../../src/game/pack';
import { fixture, files, type FixtureDocs } from './fixture';
import { Director, replay } from '../../../../src/game/director';
import { seats } from '../fixtures';

const OPTS = { gameVersion: '0.1.0', language: 'it' } as const;

/** A derived pack of `fixture` 1.0.0 with the given extra files. */
function derived(extra: FixtureDocs, base: { id: string; min_version: string } = { id: 'fixture', min_version: '1.0.0' }, id = 'derivato'): Map<string, Uint8Array> {
  return files({ 'pack.json': { game_version: '0.1.0', id, version: '1.0.0', name: 'Derivato', license: 'CC-BY-4.0', default_language: 'it', base }, ...extra });
}

const available = (...packs: Map<string, Uint8Array>[]) => (id: string): PackFiles | undefined =>
  packs.find(p => JSON.parse(new TextDecoder().decode(p.get('pack.json'))).id === id);

const base = files(fixture());
const codes = (r: { problems: readonly { code: string; severity: string }[] }) => r.problems.filter(p => p.severity === 'error').map(p => p.code);

describe('loadPack: derived packs', () => {
  it('a full pack loads as before, with no bases', () => {
    const r = loadPack(base, OPTS);
    expect(r.ok && r.bases).toEqual([]);
  });

  it('AC-04: a derived event with only an English title adds English; the rest comes from the base', () => {
    const r = loadPack(derived({ 'events.json': { director: [{ id: 'storm', title: { en: 'Storm' } }] } }), { ...OPTS, bases: available(base) });
    expect(codes(r)).toEqual([]);
    if (!r.ok) return;
    const storm = r.pack.events.get('director')!.find(e => e.id === 'storm')!;
    expect(storm.title).toEqual({ it: 'Temporale', en: 'Storm' });
    expect(storm.target).toBe('all');
    expect(storm.effects).toEqual([{ type: 'move', by: -2 }]);
    expect(r.pack.manifest.id).toBe('derivato');
    expect(r.bases).toEqual([{ id: 'fixture', version: '1.0.0' }]);
  });

  it("a derived pack without default_language is written in its master's language", () => {
    const pack = files({ 'pack.json': { game_version: '0.1.0', id: 'derivato', version: '1.0.0', name: 'Derivato', license: 'CC-BY-4.0', base: { id: 'fixture', min_version: '1.0.0' } } });
    const r = loadPack(pack, { ...OPTS, bases: available(base) });
    expect(codes(r)).toEqual([]);
    if (r.ok) expect(r.pack.manifest.default_language).toBe('it');
  });

  it("a derived pack that names another language than its master's is refused (decision of 2026-12-20)", () => {
    const pack = files({ 'pack.json': { game_version: '0.1.0', id: 'derivato', version: '1.0.0', name: 'Derived', license: 'CC-BY-4.0', default_language: 'en', base: { id: 'fixture', min_version: '1.0.0' } } });
    const r = loadPack(pack, { ...OPTS, bases: available(base) });
    expect(codes(r)).toEqual(['derived_language']);
  });

  it('AC-05: an event with remove: true is gone, the others stay', () => {
    const extra = fixture();
    (extra['events.json'] as { events: unknown[] }).events.push({ id: 'peddler', title: 'Ambulante', text: 'Vende.', target: 'current', effects: [{ type: 'attribute', attribute: 'money', delta: -5 }] });
    const withPeddler = files(extra);
    const r = loadPack(derived({ 'events.json': { events: [{ id: 'peddler', remove: true }] } }), { ...OPTS, bases: available(withPeddler) });
    expect(codes(r)).toEqual([]);
    if (r.ok) expect(r.pack.events.get('events')!.map(e => e.id)).toEqual(['gift']);
  });

  it('AC-06: a base too old or of another major is refused with both versions', () => {
    for (const min of ['1.1.0', '2.0.0']) {
      const r = loadPack(derived({}, { id: 'fixture', min_version: min }), { ...OPTS, bases: available(base) });
      expect(codes(r)).toEqual(['base_incompatible']);
      expect(r.problems[0].message).toContain(min);
      expect(r.problems[0].message).toContain('1.0.0');
    }
  });

  it('a missing base is base_missing', () => {
    expect(codes(loadPack(derived({}, { id: 'altro', min_version: '1.0.0' }), { ...OPTS, bases: available(base) }))).toEqual(['base_missing']);
  });

  it('AC-07: A over B over A is base_chain; so is a chain longer than 3', () => {
    const a = derived({}, { id: 'bbb', min_version: '1.0.0' }, 'aaa');
    const b = derived({}, { id: 'aaa', min_version: '1.0.0' }, 'bbb');
    expect(codes(loadPack(a, { ...OPTS, bases: available(a, b) }))).toEqual(['base_chain']);
    const d1 = derived({}, { id: 'fixture', min_version: '1.0.0' }, 'd01');
    const d2 = derived({}, { id: 'd01', min_version: '1.0.0' }, 'd02');
    const d3 = derived({}, { id: 'd02', min_version: '1.0.0' }, 'd03');
    const d4 = derived({}, { id: 'd03', min_version: '1.0.0' }, 'd04');
    const all = { ...OPTS, bases: available(base, d1, d2, d3, d4) };
    expect(loadPack(d3, all).ok).toBe(true);
    expect(codes(loadPack(d4, all))).toEqual(['base_chain']);
  });

  it('AC-08: remove in a full pack is an error', () => {
    const docs = fixture();
    (docs['events.json'] as { events: unknown[] }).events.push({ id: 'gift', remove: true });
    expect(codes(loadPack(files(docs), OPTS))).toContain('remove_in_full_pack');
  });

  it('rules merge key by key, triggers by id; a board tile is replaced whole; tile types keep fields but replace effects', () => {
    const r = loadPack(derived({
      'rules.json': { max_chain: 6, triggers: [{ id: 'director_surprise', chance: 0.5 }, { id: 'bankruptcy', remove: true }] },
      'board.json': { tiles: { '6': { type: 'goose' }, '9': { remove: true } } },
      'tile_types.json': { goose: { name: { en: 'Goose' }, effects: [{ type: 'reroll' }] } },
    }), { ...OPTS, bases: available(base) });
    expect(codes(r)).toEqual([]);
    if (!r.ok) return;
    expect(r.pack.rules.max_chain).toBe(6);
    expect(r.pack.rules.dice).toEqual({ count: 1, faces: 6 });
    expect(r.pack.rules.triggers.map(t => [t.id, t.chance])).toEqual([['director_surprise', 0.5]]);
    expect(r.pack.board.tiles.get(6)!.type).toBe('goose');
    expect(r.pack.board.tiles.has(9)).toBe(false);
    expect(r.pack.tileTypes.get('goose')).toMatchObject({ name: { it: 'Oca', en: 'Goose' }, look: 'goose', effects: [{ type: 'reroll' }] });
  });

  it('the same derived pack and base give the same hash; a different base gives another', () => {
    const d = derived({ 'events.json': { director: [{ id: 'storm', title: { en: 'Storm' } }] } });
    const one = loadPack(d, { ...OPTS, bases: available(base) }), two = loadPack(d, { ...OPTS, bases: available(base) });
    const other = fixture();
    (other['board.json'] as { length: number }).length = 40;
    const three = loadPack(d, { ...OPTS, bases: available(files(other)) });
    expect(one.ok && two.ok && three.ok).toBe(true);
    if (one.ok && two.ok && three.ok) {
      expect(two.hash).toBe(one.hash);
      expect(three.hash).not.toBe(one.hash);
    }
  });
});

describe('the match record names the derived pack and its bases (rule 9)', () => {
  it('AC-10: a match on a derived pack replays on it, and the base alone is refused naming the derived pack and its version', () => {
    const top = loadPack(derived({}), { ...OPTS, bases: available(base) });
    const full = loadPack(base, OPTS);
    if (!top.ok || !full.ok) throw new Error('fixture packs must load');
    const d = new Director({ pack: top.pack, players: seats(2), seed: 7, matchId: 'm7' });
    d.start();
    const rec = d.record('0.1.0', top.bases);
    expect(rec.pack).toEqual({ id: 'derivato', version: '1.0.0', hash: top.pack.hash, bases: [{ id: 'fixture', version: '1.0.0' }] });
    expect(replay(top.pack, rec).hash).toBe(d.hash);
    expect(() => replay(full.pack, rec)).toThrow(/derivato 1\.0\.0 \(over fixture 1\.0\.0\).*fixture 1\.0\.0/);
  });
});
