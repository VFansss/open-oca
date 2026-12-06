// design/gdd/victory.md (GDD 11) AC-01, AC-02, AC-04, AC-06, AC-08 and
// design/gdd/events-cards.md (GDD 9) AC-01, AC-03, AC-04, as the director plays them.
// The other criteria of both GDDs are in director.test.ts (GDD 1 AC-12, AC-15, AC-29,
// AC-32, S2-3, "GDD 11 rule 9") and in match-controller.test.ts (AI choice time).
import { describe, expect, it } from 'vitest';
import type { Director, GameEvent } from '../../../../src/game/director';
import { choiceEvent, die, makePack, scriptedRng, started, textEvent } from '../fixtures';

const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

describe('victory and the end of the match (GDD 11)', () => {
  it('AC-01: with win first, the first pawn on the last tile finishes 1st and the match ends with win', () => {
    const d = started(makePack({ length: 3 }), 2, scriptedRng([die(3)]));
    roll(d);
    expect(of(d, 'finished')).toMatchObject([{ playerId: 'a', rank: 1 }]);
    expect(of(d, 'matchOver')).toMatchObject([{ reason: 'win' }]);
  });

  it('AC-02: with win percent 0.5 and 5 players, two arrivals go on; the third ends it', () => {
    const d = started(makePack({ length: 3, rules: { win: { type: 'percent', value: 0.5 } } }), 5, scriptedRng([die(3), die(3), die(3)]));
    roll(d); roll(d);
    expect(of(d, 'finished')).toHaveLength(2);
    expect(d.phase).not.toBe('over');
    roll(d);
    expect(of(d, 'matchOver')).toMatchObject([{ reason: 'win' }]);
  });

  it('AC-04: an `all` event that brings b and d onto the finish ranks b 1st and d 2nd', () => {
    const pack = makePack({
      length: 5, rules: { win: { type: 'percent', value: 1 } },
      tiles: { 3: [{ type: 'event', group: 'push' }] },
      events: { push: [textEvent('push', [{ type: 'move', by: 1 }], 'all')] },
    });
    const d = started(pack, 4, scriptedRng([die(3), 0]));
    for (const id of ['b', 'd']) d.player(id).pos = 4;
    roll(d);
    while (d.phase === 'await_ack') d.act({ type: 'ack', by: d.actor!.id });
    expect(of(d, 'finished').slice(0, 2)).toMatchObject([{ playerId: 'b', rank: 1 }, { playerId: 'd', rank: 2 }]);
  });

  it('AC-06: a pawn that touches the finish and bounces back has not arrived', () => {
    const d = started(makePack({ length: 10, rules: { exact_finish: true } }), 2, scriptedRng([die(4)]));
    d.player('a').pos = 8;
    roll(d);
    expect(of(d, 'moved')[0]).toMatchObject({ path: [9, 10, 9, 8], bounced: true });
    expect(of(d, 'finished')).toEqual([]);
    expect(d.player('a').finishedRank).toBeNull();
  });

  it('AC-08: after matchOver a roll is refused', () => {
    const d = started(makePack({ length: 3 }), 2, scriptedRng([die(3)]));
    roll(d);
    expect(d.phase).toBe('over');
    const before = d.log.length;
    expect(d.act({ type: 'roll', by: 'b' })).toBe(false);
    expect(d.log.length).toBe(before);
  });
});

describe('events and cards (GDD 9)', () => {
  it('AC-01: from a group of 4 with r = 0.6, the event at index 2 comes out, and eventDrawn says so', () => {
    const group = ['e0', 'e1', 'e2', 'e3'].map(id => textEvent(id));
    const d = started(makePack({ length: 30, tiles: { 1: [{ type: 'event', group: 'g' }] }, events: { g: group } }), 2, scriptedRng([die(1), 0.6]));
    roll(d);
    expect(of(d, 'eventDrawn')).toMatchObject([{ group: 'g', eventId: 'e2', index: 2 }]);
  });

  it('AC-03: an `all` event with money +20 reaches only the players still racing', () => {
    const pack = makePack({
      length: 3, rules: { win: { type: 'percent', value: 1 } },
      tiles: { 1: [{ type: 'event', group: 'gift' }] },
      events: { gift: [textEvent('gift', [{ type: 'attribute', attribute: 'money', delta: 20 }], 'all')] },
    });
    const d = started(pack, 4, scriptedRng([die(1), die(1), 0, 0]));
    d.player('a').pos = 2;
    roll(d); // a arrives
    roll(d); // b → 1: gift for all who race
    while (d.phase === 'await_ack') d.act({ type: 'ack', by: d.actor!.id });
    expect(['a', 'b', 'c', 'd'].map(id => d.player(id).attrs.get('money'))).toEqual([100, 120, 120, 120]);
  });

  it('AC-04: a human who presses 2 logs chose with option 1, and the second option\'s effects apply', () => {
    const pick = choiceEvent('pick', [{ type: 'attribute', attribute: 'money', delta: 5 }], [{ type: 'attribute', attribute: 'money', delta: -30 }]);
    const d = started(makePack({ length: 30, tiles: { 1: [{ type: 'event', group: 'g' }] }, events: { g: [pick] } }), 2, scriptedRng([die(1), 0]));
    roll(d);
    expect(d.phase).toBe('await_choice');
    expect(d.act({ type: 'choose', by: 'a', option: 1 })).toBe(true);
    expect(of(d, 'chose')).toMatchObject([{ playerId: 'a', eventId: 'pick', option: 1 }]);
    expect(d.player('a').attrs.get('money')).toBe(70);
  });
});
