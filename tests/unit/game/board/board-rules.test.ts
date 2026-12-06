// design/gdd/board.md (GDD 7), Acceptance Criteria AC-01, AC-02 and AC-09: the tile
// rules as the director plays them. AC-03..AC-05, AC-07 and AC-10 are in
// tests/unit/game/director/director.test.ts (traps), AC-06 in the validator's tests.
import { describe, expect, it } from 'vitest';
import type { Director, GameEvent } from '../../../../src/game/director';
import { die, makePack, scriptedRng, started } from '../fixtures';

const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

describe('tile rules (GDD 7)', () => {
  it('AC-01: a tile fires only for a pawn that stops on it, not for one passing over', () => {
    const d = started(makePack({ length: 30, tiles: { 4: [{ type: 'move', by: 3 }] } }), 2, scriptedRng([die(6), die(4)]));
    roll(d); // a: 0 → 6, over tile 4
    expect(d.player('a').pos).toBe(6);
    roll(d); // b: 0 → 4, stops: → 7
    expect(d.player('b').pos).toBe(7);
  });

  it('AC-02: skip 1 then skip 2 add up: three skipped turns, the fourth waits for the roll', () => {
    const d = started(makePack({ length: 30, tiles: { 2: [{ type: 'skip', turns: 1 }, { type: 'skip', turns: 2 }] } }), 2, scriptedRng([die(2), die(3), die(3), die(3), die(3)]));
    roll(d); // a → 2: skips 3
    for (let i = 0; i < 4; i++) roll(d);
    expect(of(d, 'skipped').filter(e => e.playerId === 'a')).toHaveLength(3);
    expect(d.actor!.id).toBe('a');
    expect(d.phase).toBe('await_roll');
  });

  it('AC-09: tiles 6 → 12 and 12 → 6 loop until max_chain, then chainStopped', () => {
    const d = started(makePack({ length: 30, rules: { max_chain: 6 }, tiles: { 6: [{ type: 'move_to', to: 12 }], 12: [{ type: 'move_to', to: 6 }] } }), 2, scriptedRng([die(6)]));
    roll(d);
    expect(of(d, 'chainStopped')).toHaveLength(1);
    expect(of(d, 'moved').filter(e => e.playerId === 'a')).toHaveLength(1 + 6);
  });
});
