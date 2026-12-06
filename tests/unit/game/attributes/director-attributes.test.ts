// design/gdd/attributes.md (GDD 4), the acceptance criteria that need a match:
// AC-01, 03, 04, 05, 06, 08, 09 and the first half of AC-15, played through the director.
// The pure formulas (F1–F4) are in formulas.test.ts; AC-13 and the second half of
// AC-15 are the director's AC-21 and AC-32.
import { describe, expect, it } from 'vitest';
import { Director, type GameEvent } from '../../../../src/game/director';
import type { Effect, Pack, TriggerRule } from '../../../../src/game/pack';
import type { Rng } from '../../../../src/game/rng';
import { die, makePack, scriptedRng, seats, textEvent } from '../fixtures';

/** A started match with `n` seats; seat `a` rolls first. */
function play(pack: Pack, n: number, rng: Rng): Director {
  const d = new Director({ pack, players: seats(n), seed: 3, rng, matchId: 'm' });
  d.start();
  return d;
}
const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const changes = (d: Director): Extract<GameEvent, { type: 'attribute' }>[] =>
  d.log.filter((e): e is Extract<GameEvent, { type: 'attribute' }> => e.type === 'attribute');
/** A match where seat `a` rolls a 2 and lands on a tile with `effects`. */
function onTile2(effects: Effect[], money: { initial?: number; min?: number; max?: number } = {}, more: Record<string, unknown>[] = [], rng: number[] = []): Director {
  const d = play(makePack({ tiles: { 2: effects }, money, attributes: more }), 2, scriptedRng([die(2), ...rng]));
  roll(d);
  return d;
}

describe('attributes in a match (GDD 4)', () => {
  it('AC-01: every player starts with money at 100; the director has only what is declared for it', () => {
    const pack = makePack({ attributes: [{ id: 'mood', label: 'Umore', initial: 3, icon: 'star', entities: ['director'] }] });
    const d = play(pack, 3, scriptedRng([]));
    for (const p of d.players) expect(Object.fromEntries(p.attrs)).toEqual({ money: 100 });
    expect(Object.fromEntries(d.directorAttrs)).toEqual({ mood: 3 });
  });

  it('AC-03: −50 on 30 coins with min 0 logs requested −50, applied −30, value 0, and its cause', () => {
    const d = onTile2([{ type: 'attribute', attribute: 'money', delta: -50 }], { initial: 30, min: 0 });
    expect(changes(d)).toMatchObject([{ entity: 'a', attribute: 'money', requested: -50, applied: -30, value: 0, cause: 'tile:2' }]);
    expect(d.player('a').attrs.get('money')).toBe(0);
  });

  it('AC-04: set 100 on 0 coins applies +100', () => {
    const d = onTile2([{ type: 'attribute', attribute: 'money', set: 100 }], { initial: 0, min: 0 });
    expect(changes(d)).toMatchObject([{ requested: 100, applied: 100, value: 100 }]);
    const from70 = onTile2([{ type: 'attribute', attribute: 'money', set: 100 }], { initial: 70, min: 0 });
    expect(changes(from70)).toMatchObject([{ applied: 30, value: 100 }]);
  });

  it('AC-05: a move −3 from tile 5 is logged as a change of position by −3', () => {
    const d = play(makePack({ tiles: { 5: [{ type: 'move', by: -3 }] } }), 2, scriptedRng([die(5)]));
    roll(d);
    const moves = d.log.filter((e): e is Extract<GameEvent, { type: 'moved' }> => e.type === 'moved');
    expect(moves.map(m => [m.from, m.to, m.cause])).toEqual([[0, 5, 'roll'], [5, 2, 'tile:5']]);
    expect(moves[1].to - moves[1].from).toBe(-3);
    expect(d.player('a').pos).toBe(2);
  });

  it('AC-06: a hidden attribute changed by +5 is still in the log', () => {
    const secret = { id: 'secret', label: 'Segreto', initial: 0, icon: 'eye', visible: false };
    const d = onTile2([{ type: 'attribute', attribute: 'secret', delta: 5 }], {}, [secret]);
    expect(changes(d)).toMatchObject([{ entity: 'a', attribute: 'secret', applied: 5, value: 5 }]);
  });

  it('AC-08: min −4 max −1 with r = 0, 0.6 and 0.999 gives −4, −2 and −1', () => {
    const drawn = [0, 0.6, 0.999].map(r => changes(onTile2([{ type: 'attribute', attribute: 'money', min: -4, max: -1 }], {}, [], [r]))[0].requested);
    expect(drawn).toEqual([-4, -2, -1]);
  });

  it('AC-09: a change against a value already at max applies 0 and is still logged', () => {
    const d = onTile2([{ type: 'attribute', attribute: 'money', delta: 5 }], { initial: 100, max: 100 });
    expect(changes(d)).toMatchObject([{ requested: 5, applied: 0, value: 100 }]);
  });

  it('AC-15: −50 then +50 in one list leaves money on the safe side: both changes logged, no threshold fires', () => {
    const bk = { id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' } as TriggerRule;
    const pack = makePack({
      money: { initial: 20, min: -100 }, triggers: [bk],
      tiles: { 2: [{ type: 'attribute', attribute: 'money', delta: -50 }, { type: 'attribute', attribute: 'money', delta: 50 }] },
      events: { bankruptcy: [textEvent('broke')] },
    });
    const d = play(pack, 2, scriptedRng([die(2)]));
    roll(d);
    expect(changes(d).map(c => c.value)).toEqual([-30, 20]);
    expect(d.log.some(e => e.type === 'triggerFired')).toBe(false);
    expect(d.actor!.id).toBe('b');
  });
});
