import { describe as suite, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/game/director';
import { describe as describeEvent, effectText, signed } from '../../../src/ui/describe';
import { i18n } from '../../../src/game/i18n';
import { resolveSetup, textIn, type Pack, type Text } from '../../../src/game/pack';
import { cardPack, classicPack, makePack } from '../game/fixtures';
import en from '../../../data/ui_strings_en.json';
import it_ from '../../../data/ui_strings_it.json';

const pack = makePack();
const read = (t: Text): string => textIn(t, 'it', 'it');
const name = (id: string): string => ({ a: 'Anna', b: 'Bruno' })[id] ?? id;
const ev = (e: object): GameEvent => ({ seq: 0, round: 1, loopId: 0, ...e }) as GameEvent;

suite('describe', () => {
  it('names the roll', () => {
    expect(describeEvent(ev({ type: 'rolled', playerId: 'a', dice: [4], total: 4 }), name, pack, i18n, read)).toBe('Anna rolls 4');
  });

  it('shows an attribute change with its sign and the pack label', () => {
    expect(describeEvent(ev({ type: 'attribute', entity: 'b', attribute: 'money', requested: -30, applied: -30, value: 70, cause: 'tile' }), name, pack, i18n, read)).toBe('Bruno: -30 soldi');
  });

  it('says nothing for a plain move or a reset with no change', () => {
    expect(describeEvent(ev({ type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' }), name, pack, i18n, read)).toBeNull();
    expect(describeEvent(ev({ type: 'attribute', entity: 'a', attribute: 'money', requested: 0, applied: 0, value: 100, cause: 'tile' }), name, pack, i18n, read)).toBeNull();
  });

  it('says when a reduction could not apply because the attribute is already at its minimum', () => {
    const coop = resolveSetup(classicPack(), { ruleset: 'coop-all', theme: 'openoca', players: 2 }).pack;
    expect(describeEvent(ev({ type: 'attribute', entity: 'actor:flood', attribute: 'level', requested: -1, applied: 0, value: 1, cause: 'event' }), name, coop, i18n, read))
      .toBe('La piena: acqua already at minimum (1)');
  });

  it('tells a bounce and a release by name', () => {
    expect(describeEvent(ev({ type: 'moved', playerId: 'a', from: 60, to: 61, path: [61, 62, 63, 62, 61], bounced: true, cause: 'roll' }), name, pack, i18n, read))
      .toContain('bounces back to tile 61');
    expect(describeEvent(ev({ type: 'released', playerId: 'a', by: 'b' }), name, pack, i18n, read)).toBe('Bruno frees Anna!');
  });

  it('tells a lone trapped player is released and a kicked player is gone', () => {
    expect(describeEvent(ev({ type: 'trapReleased', playerId: 'a', reason: 'unreachable' }), name, pack, i18n, read)).toContain('Anna');
    expect(describeEvent(ev({ type: 'kicked', playerId: 'b' }), name, pack, i18n, read)).toContain('Bruno');
  });

  it('announces the winner', () => {
    expect(describeEvent(ev({ type: 'matchOver', reason: 'win', ranking: ['b', 'a'], dropped: [] }), name, pack, i18n, read)).toBe('Match over: Bruno wins!');
  });
});

// Feedback request (2026-12-06): a tile's move says why, so the goose jump is understood.
suite('describe: why a pawn moves', () => {
  const goose = makePack({
    tileTypes: { goose: { name: 'Oca', text: 'Avanzi di nuovo dello stesso numero.', effects: [{ type: 'move_again' }], look: 'goose', relief: 'bonus' } },
    tiles: { 5: 'goose', 7: [{ type: 'move', by: -3 }] },
    events: { q: [{ id: 'storm', title: 'Tempesta', text: 't', target: 'all', effects: [{ type: 'move', by: -2 }] }] },
  });
  const at = (e: object): string | null => describeEvent(ev(e), name, goose, i18n, read);

  it('landing on the goose names the player, the tile and what it does', () => {
    expect(at({ type: 'landed', playerId: 'a', index: 5, tileType: 'goose' })).toBe('Anna — Oca: Avanzi di nuovo dello stesso numero.');
  });

  it('the short line leaves the tile\'s text out, and effectText gives it for the line underneath', () => {
    const goosed = ev({ type: 'landed', playerId: 'a', index: 5, tileType: 'goose' });
    expect(describeEvent(goosed, name, goose, i18n, read, true)).toBe('Anna · Oca');
    expect(effectText(goosed, goose, read)).toBe('Avanzi di nuovo dello stesso numero.');
  });

  it('effectText has nothing for a tile without text, a plain tile or another event', () => {
    expect(effectText(ev({ type: 'landed', playerId: 'b', index: 7, tileType: 'fx' }), goose, read)).toBeNull();
    expect(effectText(ev({ type: 'landed', playerId: 'b', index: 2, tileType: 'plain' }), goose, read)).toBeNull();
    expect(effectText(ev({ type: 'rolled', playerId: 'a', dice: [4], total: 4 }), goose, read)).toBeNull();
  });

  it('a tile without text still names the player and the tile', () => {
    expect(at({ type: 'landed', playerId: 'b', index: 7, tileType: 'fx' })).toBe('Bruno — Effetto (tile 7)');
  });

  it('the goose jump says why, how far and where to', () => {
    expect(at({ type: 'moved', playerId: 'a', from: 5, to: 10, path: [6, 7, 8, 9, 10], bounced: false, cause: 'tile:5' }))
      .toBe('Oca: Anna moves forward 5, to tile 10');
  });

  it('a move back from a tile or an event names its cause', () => {
    expect(at({ type: 'moved', playerId: 'b', from: 7, to: 4, path: [6, 5, 4], bounced: false, cause: 'tile:7' }))
      .toBe('Effetto: Bruno moves back 3, to tile 4');
    expect(at({ type: 'moved', playerId: 'b', from: 7, to: 5, path: [6, 5], bounced: false, cause: 'event:storm' }))
      .toBe('Tempesta: Bruno moves back 2, to tile 5');
  });

  it('a plain roll move says nothing more', () => {
    expect(at({ type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' })).toBeNull();
  });
});

// Playtest of 2026-12-15: the short lines, made by the game for every pack. Each line has
// its short form; nothing is merged, the pack's prose is left out.
suite('describe: short lines', () => {
  const goose = makePack({
    tileTypes: { goose: { name: 'Oca', text: 'Avanzi di nuovo dello stesso numero.', effects: [{ type: 'move_again' }], look: 'goose', relief: 'bonus' } },
    tiles: { 5: 'goose', 7: [{ type: 'move', by: -3 }] },
    events: { q: [{ id: 'storm', title: 'Tempesta', text: 't', target: 'all', effects: [{ type: 'move', by: -2 }] }] },
  });
  const short = (e: object): string | null => describeEvent(ev(e), name, goose, i18n, read, true);

  it('a tile with text names the player and the tile only, without its text', () => {
    expect(short({ type: 'landed', playerId: 'a', index: 5, tileType: 'goose' })).toBe('Anna · Oca');
    expect(short({ type: 'landed', playerId: 'b', index: 7, tileType: 'fx' })).toBe('Bruno · Effetto · 7');
  });

  it('a move gives the player, its cause, where to and how far', () => {
    expect(short({ type: 'moved', playerId: 'a', from: 5, to: 10, path: [6, 7, 8, 9, 10], bounced: false, cause: 'tile:5' })).toBe('Anna · Oca · → 10 (+5)');
    expect(short({ type: 'moved', playerId: 'b', from: 7, to: 5, path: [6, 5], bounced: false, cause: 'event:storm' })).toBe('Bruno · Tempesta · → 5 (-2)');
  });

  it('a roll, a change and the end read in a few signs', () => {
    expect(short({ type: 'rolled', playerId: 'a', dice: [4], total: 4 })).toBe('Anna · 🎲 4');
    expect(short({ type: 'attribute', entity: 'b', attribute: 'money', requested: -30, applied: -30, value: 70, cause: 'tile' })).toBe('Bruno · -30 soldi');
    expect(short({ type: 'finished', playerId: 'a', rank: 1 })).toBe('Anna · 🏁 #1');
    expect(short({ type: 'matchOver', reason: 'win', ranking: ['b', 'a'], dropped: [] })).toBe('🏆 Bruno');
  });

  it('a line with no short form keeps its full one', () => {
    expect(short({ type: 'roundStarted', round: 3 })).toBe('Round 3');
    expect(short({ type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' })).toBeNull();
  });

  it('every event line in the strings has a short form in English and Italian', () => {
    for (const lang of ['en', 'it'] as const) {
      const table = lang === 'en' ? en : it_;
      const keys = Object.keys(table).filter(k => k.startsWith('event_') && !k.endsWith('_short') && !['event_round', 'event_actor_plans', 'event_chose'].includes(k));
      for (const k of keys) expect(table, `${lang}: ${k}_short`).toHaveProperty(`${k}_short`);
    }
  });
});

suite('describe: the cooperative mode (GDD 35)', () => {
  const team = resolveSetup(classicPack(), { ruleset: 'coop-all', theme: 'openoca', players: 2 }).pack;

  it('says the fox is held and misses; against an enemy of the cards only that it misses, its bar says the rest (rule 6b)', () => {
    const den = resolveSetup(classicPack(), { ruleset: 'den-count', theme: 'openoca', players: 2 }).pack;
    const said = (p: Pack, type: string): string | null => describeEvent(ev({ type, actor: 'fox', left: 1 }), name, p, i18n, read);
    expect(said(team, 'actorHeld')).toBe('La volpe will miss the next attack.');
    expect(said(team, 'actorMissed')).toBe('La volpe misses the attack.');
    expect(said(den, 'actorHeld')).toBeNull();
    expect(said(den, 'actorMissed')).toBe('La volpe misses the attack.');
  });
  const say = (e: object, p: Pack = team, short = false): string | null => describeEvent(ev(e), name, p, i18n, read, short);

  it('tells a tile at risk, gone and safe again by its number, in a few signs too', () => {
    expect(say({ type: 'tileState', tile: 12, state: 'at_risk' })).toBe('Tile 12 is at risk');
    expect(say({ type: 'tileState', tile: 12, state: 'gone' })).toBe('Tile 12 is gone');
    expect(say({ type: 'tileState', tile: 12, state: 'ok' })).toBe('Tile 12 is safe again');
    expect(say({ type: 'tileState', tile: 12, state: 'gone' }, team, true)).toBe('✕ 12');
  });

  it('gives the team its result, and no winner of its own', () => {
    expect(say({ type: 'teamResult', won: true })).toBe('You made it, together!');
    expect(say({ type: 'teamResult', won: false })).toBe('Defeat: everyone loses together');
    expect(say({ type: 'matchOver', ranking: ['a', 'b'], reason: 'win' })).toBeNull();
    expect(say({ type: 'finished', playerId: 'a', rank: 1 })).toBe('Anna is safe at the finish!');
  });

  it("tells an actor's attribute under the actor's name (the pack's texts read in Italian here)", () => {
    expect(say({ type: 'attribute', entity: 'actor:flood', attribute: 'level', requested: 1, applied: 1, value: 2, cause: 'event:storm' })).toBe('La piena: +1 acqua');
  });
});

suite('signed', () => {
  it('puts a plus on positive numbers only', () => {
    expect([signed(5), signed(-5), signed(0)]).toEqual(['+5', '-5', '0']);
  });
});

// design/gdd/card-mode.md, GDD 36 rule 10: a turn with cards in the log.
suite('describe: a card and its blow', () => {
  const cards = cardPack();
  const at = (e: object): string | null => describeEvent(ev(e), name, cards, i18n, read);

  it('names the card played; the choice on any other card has no line', () => {
    expect(at({ type: 'chose', playerId: 'a', eventId: 'hand', option: 2, auto: false })).toBe('Anna chooses: charge');
    expect(at({ type: 'chose', playerId: 'a', eventId: 'growl', option: 0, auto: false })).toBeNull();
  });

  it('tells the blow in damage and steps, in the singular too', () => {
    const strike = { type: 'strike', playerId: 'a', option: 1, total: 4, damage: 4, steps: 4, fury: false };
    expect(at(strike)).toBe('Anna: 4 damage, 4 steps');
    expect(at({ ...strike, damage: 1, steps: 1 })).toBe('Anna: 1 damage, 1 step');
    expect(at({ ...strike, steps: 0 })).toBe('Anna: 4 damage, stays put');
    expect(at({ ...strike, fury: true })).toContain('rage');
  });

  it('the life and the fury of a blow are not told twice', () => {
    for (const cause of ['strike', 'fury']) expect(at({ type: 'attribute', entity: 'a', attribute: 'rage', requested: -3, applied: -3, value: 0, cause })).toBeNull();
    expect(at({ type: 'attribute', entity: 'a', attribute: 'rage', requested: 1, applied: 1, value: 1, cause: 'tile' })).toBe('Anna: +1 rage');
  });

  it('whoever arrives is not the winner', () => {
    expect(at({ type: 'finished', playerId: 'a', rank: 1 })).toBe('Anna has reached the last tile!');
    expect(at({ type: 'matchOver', reason: 'win', ranking: ['a'], dropped: [] })).toBeNull();
    expect(at({ type: 'dealt', playerId: 'a' })).toContain('Anna');
  });
});
