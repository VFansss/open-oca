// The pack's hand of cards and the enemy to bring down (GDD 36 rule 13): what the validator refuses.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../../src/game/pack';
import { files, fixture } from './fixture';

type Json = Record<string, unknown>;

/** The codes of a small pack with a hand of cards, after `change` had its way with it. */
function codes(change: (docs: { rules: Json; events: Json; tiles: Json; attributes: Json[] }) => void): string[] {
  const docs = fixture();
  const attributes = [
    { id: 'position', label: 'Casella', icon: 'pawn' },
    { id: 'money', label: 'Soldi', initial: 100, icon: 'coin' },
    { id: 'rage', label: 'Rabbia', initial: 0, min: 0, max: 3, icon: 'flame', show: 'steps' },
    { id: 'life', label: 'Vita', initial: 9, min: 0, max: 9, icon: 'heart', show: 'bar', by_players: [9, 18], entities: ['actor:fox'] },
  ] as Json[];
  const rules = docs['rules.json'] as Json;
  Object.assign(rules, {
    win: { type: 'defeat', actor: 'fox', attribute: 'life', at_most: 0 },
    actors: [{ id: 'fox', name: 'Volpe', icon: 'star', group: 'events' }],
    cards: { target: { actor: 'fox', attribute: 'life' }, rest: 1, fury: { attribute: 'rage', at_least: 3, times: 2, set: 0 } },
    triggers: [{ id: 'hand', at: 'loop_start', group: 'hand', launch: 'now' }],
  });
  const strike = { type: 'strike', hit: 0.5, steps: 0 };
  const events = {
    events: [{ id: 'e', title: 'e', text: 'e', target: 'current', effects: [] }],
    hand: [{ id: 'hand', title: 'h', text: 'h', target: 'current', cards: true, options: [{ label: 'a', art: 'feet', effects: [strike] }, { label: 'b', effects: [strike] }] }],
  } as Json;
  const tiles = { fx: { name: 'x', effects: [{ type: 'deal' }], look: 'fx', relief: 'neutral' } } as Json;
  change({ rules, events, tiles, attributes });
  Object.assign(docs, { 'attributes.json': attributes, 'events.json': events, 'tile_types.json': tiles, 'board.json': { length: 10, tiles: { 2: { type: 'fx' } } } });
  return validatePack(files(docs), { gameVersion: '0.1.0', language: 'it' }).problems.filter(p => p.severity === 'error').map(p => p.code);
}

describe('a pack with a hand of cards (GDD 36 rule 13)', () => {
  it('is valid as written', () => expect(codes(() => undefined)).toEqual([]));
  it('needs the rules\' cards block', () => expect(codes(d => { delete d.rules.cards; })).toContain('cards_without_rules'));
  it('has a strike only in an option', () => expect(codes(d => { (d.tiles.fx as Json).effects = [{ type: 'strike', hit: 1, steps: 1 }]; })).toContain('strike_outside_option'));
  it('shows as cards only an event with options', () => expect(codes(d => { ((d.events.events as Json[])[0]).cards = true; })).toContain('cards_without_options'));
  it('has an enemy that exists', () => {
    expect(codes(d => { (d.rules.win as Json).actor = 'wolf'; })).toContain('unknown_actor');
    expect(codes(d => { (d.rules.win as Json).attribute = 'rage'; })).toContain('attribute_entity');
  });
  it('has a fury of the players', () => expect(codes(d => { ((d.rules.cards as Json).fury as Json).attribute = 'life'; })).toContain('attribute_entity'));
  it('counts hits in halves', () => expect(codes(d => { const o = ((d.events.hand as Json[])[0].options as Json[])[0]; o.effects = [{ type: 'strike', hit: 0.3, steps: 0 }]; })).toContain('bad_format'));
});
