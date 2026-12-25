// The cooperative mode (design/gdd/coop-mode.md, GDD 35): tiles at risk and gone, the players an
// effect reaches (`who`, `among`), the team's win and loss. AC-04 to AC-09.
import { describe, expect, it } from 'vitest';
import { Director, type GameEvent } from '../../../../src/game/director';
import type { EventDef, Pack, Rules } from '../../../../src/game/pack';
import type { Rng } from '../../../../src/game/rng';
import { die, makePack, scriptedRng, seats } from '../fixtures';

type Effects = NonNullable<EventDef['effects']>;

/** A team's rules: the flood an actor with a level, a sunk tile a trap. */
function teamRules(need: 'all' | 'one', loseAt = 4): Partial<Rules> {
  return {
    win: { type: 'team', need, lose: { actor: 'flood', attribute: 'level', at_least: loseAt } },
    exact_finish: false,
    actors: [{ id: 'flood', name: 'Flood', icon: 'star', group: 'wet' }],
    flood: { level: { actor: 'flood', attribute: 'level' }, per_level: [1, 2, 3, 4, 5], ahead_span: 4, gone_effects: [{ type: 'trap' }] },
  } as Partial<Rules>;
}

const LEVEL = { id: 'level', label: 'Water', initial: 1, min: 1, max: 6, icon: 'drop', entities: ['actor:flood'] };

function coopPack(o: { need?: 'all' | 'one'; loseAt?: number; length?: number; tiles?: Record<number, Effects>; events?: Record<string, EventDef[]> } = {}): Pack {
  return makePack({
    length: o.length ?? 12, rules: teamRules(o.need ?? 'all', o.loseAt), tiles: o.tiles,
    attributes: [LEVEL], events: { wet: [{ id: 'drop', title: 'drop', text: 'drop', target: 'all', effects: [] }], ...(o.events ?? {}) },
  });
}

function play(pack: Pack, n: number, rng: Rng, setup?: (d: Director) => void): Director {
  const d = new Director({ pack, players: seats(n), seed: 7, rng, matchId: 'c1' });
  setup?.(d);
  d.start();
  return d;
}
const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const ack = (d: Director): void => { while (d.phase === 'await_ack') d.act({ type: 'ack', by: d.actor!.id }); };

describe('tiles at risk and gone (GDD 35 rules 14–19, AC-04)', () => {
  it('a flood takes the nearest tiles one step down, forward first; a second flood sinks them', () => {
    const pack = coopPack({ tiles: { 3: [{ type: 'flood', count: 2, where: 'near_subject' }] } });
    const d = play(pack, 2, scriptedRng([die(3), die(3)]));
    roll(d);
    expect(d.tileState(3)).toBe('at_risk');
    expect(d.tileState(4)).toBe('at_risk');
    expect(d.tileState(2)).toBe('ok');
    roll(d); // b lands on 3 too: the same two tiles sink
    expect(d.tileState(3)).toBe('gone');
    expect(d.tileState(4)).toBe('gone');
    expect(of(d, 'tileState').map(e => `${e.tile}:${e.state}`)).toEqual(['3:at_risk', '4:at_risk', '3:gone', '4:gone']);
  });

  it('a drain brings the nearest unhealthy tiles back one step', () => {
    const pack = coopPack({ tiles: { 3: [{ type: 'flood', count: 1, where: 'near_subject' }], 5: [{ type: 'drain', count: 1, where: 'near_subject' }] } });
    const d = play(pack, 2, scriptedRng([die(3), die(5)]));
    roll(d);
    expect(d.tileState(3)).toBe('at_risk');
    roll(d); // b lands on 5: the nearest unhealthy tile is 3
    expect(d.tileState(3)).toBe('ok');
    expect(of(d, 'tileState').at(-1)).toMatchObject({ tile: 3, state: 'ok' });
  });

  it('the start and the finish never change', () => {
    const pack = coopPack({ length: 6, tiles: { 1: [{ type: 'flood', count: 10, where: 'near_subject' }] } });
    const d = play(pack, 2, scriptedRng([die(1)]));
    roll(d);
    expect(d.tileState(0)).toBe('ok');
    expect(d.tileState(6)).toBe('ok');
    expect(d.unhealthyTiles.map(([i]) => i)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('a gone tile is a trap (GDD 35 rule 18, AC-05)', () => {
  // Tile 2 floods twice when a pawn lands on it: gone at once.
  const sink = { 2: [{ type: 'flood', count: 1, where: 'near_subject' }, { type: 'flood', count: 1, where: 'near_subject' }] } as Record<number, Effects>;

  it('whoever stops on a gone tile is trapped; whoever was on it when it sank is not', () => {
    const d = play(coopPack({ tiles: sink }), 3, scriptedRng([die(2), die(2)]));
    roll(d); // a sinks 2 by landing on it
    expect(d.tileState(2)).toBe('gone');
    expect(d.player('a').trapped).toBeNull();
    roll(d); // b stops on 2, gone: the trap
    expect(d.player('b').trapped).toBe(2);
  });

  it('whoever passes over a gone tile goes on', () => {
    const d = play(coopPack({ tiles: sink }), 2, scriptedRng([die(2), die(4)]));
    roll(d);
    roll(d); // b from 0 to 4, over 2
    expect(d.player('b').pos).toBe(4);
    expect(d.player('b').trapped).toBeNull();
  });
});

describe('water slows and at-risk tiles give way (GDD 35 rules 18b–18c, AC-05b)', () => {
  const sink = { 2: [{ type: 'flood', count: 1, where: 'near_subject' }, { type: 'flood', count: 1, where: 'near_subject' }] } as Record<number, Effects>;
  const wet = (o: { cross?: number; collapse?: boolean; tiles?: Record<number, Effects> }): Pack => {
    const pack = coopPack({ tiles: o.tiles ?? sink });
    const flood = { ...pack.rules.flood!, ...(o.cross ? { cross_cost: o.cross } : {}), ...(o.collapse ? { collapse_on_landing: true } : {}) };
    return { ...pack, rules: { ...pack.rules, flood } };
  };

  it('crossing a gone tile takes two steps of the roll', () => {
    const d = play(wet({ cross: 2 }), 2, scriptedRng([die(2), die(4)]));
    roll(d); // a sinks 2
    roll(d); // b rolls 4 from 0: 1, then 2 in the water (two steps), then 3
    expect(d.player('b').pos).toBe(3);
    expect(of(d, 'moved').at(-1)!.path).toEqual([1, 2, 3]);
    expect(d.player('b').trapped).toBeNull();
  });

  it('a roll that runs out in the water stops there: trapped', () => {
    const d = play(wet({ cross: 2 }), 2, scriptedRng([die(2), die(3)]));
    roll(d);
    roll(d); // b rolls 3: 1, then 2 takes the last two steps
    expect(d.player('b').pos).toBe(2);
    expect(d.player('b').trapped).toBe(2);
  });

  it('whoever stops on a tile at risk sinks it and falls in', () => {
    const d = play(wet({ collapse: true, tiles: { 2: [{ type: 'flood', count: 1, where: 'near_subject' }] } }), 2, scriptedRng([die(2), die(2)]));
    roll(d); // a lands on 2: healthy, then the flood puts it at risk
    expect(d.tileState(2)).toBe('at_risk');
    expect(d.player('a').trapped).toBeNull();
    roll(d); // b stops on 2, at risk: it gives way
    expect(d.tileState(2)).toBe('gone');
    expect(d.player('b').trapped).toBe(2);
    expect(of(d, 'tileState').at(-1)).toMatchObject({ tile: 2, state: 'gone' });
  });

  it('without the rules, water and tiles at risk change nothing of a move', () => {
    const d = play(wet({ tiles: { 2: [{ type: 'flood', count: 1, where: 'near_subject' }] } }), 2, scriptedRng([die(2), die(2)]));
    roll(d);
    roll(d); // b stops on 2, at risk: it holds, and the flood on it sinks it under b, who stays dry
    expect(d.player('b').pos).toBe(2);
    expect(d.player('b').trapped).toBeNull();
  });
});

describe('who an effect reaches (GDD 35 rules 11–13, AC-06)', () => {
  it('`who: last` traps the free player furthest behind', () => {
    const bite: EventDef = { id: 'bite', title: 'bite', text: 'bite', target: 'current', effects: [{ type: 'trap', who: 'last' }] };
    const pack = coopPack({ tiles: { 5: [{ type: 'event', group: 'fox' }] }, events: { fox: [bite] } });
    const d = play(pack, 3, scriptedRng([die(5), 0]), x => { Object.assign(x.player('b'), { pos: 3 }); Object.assign(x.player('c'), { pos: 1 }); });
    roll(d);
    ack(d);
    expect(d.player('c').trapped).toBe(1);
    expect(d.player('a').trapped).toBeNull();
    expect(d.player('b').trapped).toBeNull();
  });

  it('`who: chosen` offers only the players `among` admits, and the director refuses another', () => {
    const help: EventDef = {
      id: 'help', title: 'help', text: 'help', target: 'current', options: [
        { label: 'roll', effects: [] },
        { label: 'free', effects: [{ type: 'release', who: 'chosen', among: 'trapped' }] },
      ],
    };
    const pack = coopPack({ tiles: { 2: [{ type: 'event', group: 'help' }] }, events: { help: [help] } });
    const d = play(pack, 3, scriptedRng([die(2), 0]), x => { Object.assign(x.player('c'), { pos: 4, trapped: 4 }); });
    roll(d);
    expect(d.phase).toBe('await_choice');
    expect(d.optionTargets(0)).toBeNull();
    expect(d.optionTargets(1)).toEqual(['c']);
    expect(d.act({ type: 'choose', by: 'a', option: 1, target: 'b' })).toBe(false);
    expect(d.act({ type: 'choose', by: 'a', option: 1 })).toBe(false);
    expect(d.act({ type: 'choose', by: 'a', option: 0, target: 'c' })).toBe(false);
    expect(d.act({ type: 'choose', by: 'a', option: 1, target: 'c' })).toBe(true);
    expect(of(d, 'chose').at(-1)).toMatchObject({ option: 1, target: 'c' });
    expect(d.player('c').trapped).toBeNull();
  });
});

describe('the team wins and loses together (GDD 35 rules 22–25, AC-07 to AC-09)', () => {
  it('AC-07: "one" ends won at the first arrival', () => {
    const d = play(coopPack({ need: 'one', length: 6 }), 3, scriptedRng([die(6)]));
    roll(d);
    expect(d.phase).toBe('over');
    expect(of(d, 'teamResult')).toMatchObject([{ won: true }]);
    expect(d.teamWon).toBe(true);
  });

  it('AC-08: "all" goes on after the first arrival and ends won when everyone is in', () => {
    const d = play(coopPack({ need: 'all', length: 6 }), 2, scriptedRng([die(6), die(6)]));
    roll(d);
    expect(d.phase).not.toBe('over');
    expect(of(d, 'teamResult')).toEqual([]);
    roll(d);
    expect(d.phase).toBe('over');
    expect(of(d, 'teamResult')).toMatchObject([{ won: true }]);
  });

  it('AC-09: the flood\'s level at its mark ends the match lost for everyone', () => {
    const rise: Effects = [{ type: 'attribute', actor: 'flood', attribute: 'level', delta: 3 }];
    const d = play(coopPack({ loseAt: 4, tiles: { 2: rise } }), 2, scriptedRng([die(2)]));
    roll(d);
    expect(d.phase).toBe('over');
    expect(of(d, 'teamResult')).toMatchObject([{ won: false }]);
    expect(of(d, 'matchOver').at(-1)).toMatchObject({ reason: 'lost' });
    expect(d.teamWon).toBe(false);
  });
});
