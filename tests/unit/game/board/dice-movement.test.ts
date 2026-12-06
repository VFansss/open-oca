// design/gdd/dice-movement.md (GDD 8), Acceptance Criteria AC-01, AC-04, AC-05, AC-08,
// AC-09 as the director plays them. AC-02 and AC-03 are walk()'s (board.test.ts), AC-06
// and AC-07 in director.test.ts (S2-2, AC-03), AC-10 in match-controller.test.ts.
import { describe, expect, it } from 'vitest';
import { Director, type GameEvent } from '../../../../src/game/director';
import type { Pack } from '../../../../src/game/pack';
import { makeRng, type Rng } from '../../../../src/game/rng';
import { die, makePack, scriptedRng, seats, started, textEvent } from '../fixtures';

const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

describe('dice and movement (GDD 8)', () => {
  it('AC-01: two six-sided dice give two faces from 1 to 6 and their sum; the same seed rolls the same', () => {
    const rolls = (seed: number) => {
      const d = new Director({ pack: makePack({ length: 60, rules: { dice: { count: 2, faces: 6 } } }), players: seats(2), seed, rng: makeRng(seed), matchId: 'm' });
      d.start();
      for (let i = 0; i < 6; i++) roll(d);
      return of(d, 'rolled');
    };
    const first = rolls(11);
    for (const r of first) {
      expect(r.dice).toHaveLength(2);
      for (const f of r.dice) expect(f >= 1 && f <= 6).toBe(true);
      expect(r.total).toBe(r.dice[0] + r.dice[1]);
    }
    expect(rolls(11)).toEqual(first);
  });

  it('AC-04: the bridge on 6 jumps straight to 12, path [12], caused by tile 6', () => {
    const d = started(makePack({ length: 30, tiles: { 6: [{ type: 'move_to', to: 12 }] } }), 2, scriptedRng([die(6)]));
    roll(d);
    expect(of(d, 'moved')[1]).toMatchObject({ playerId: 'a', from: 6, to: 12, path: [12], cause: 'tile:6' });
  });

  it('AC-05: a roll of 4 onto a goose walks 4 more, caused by the goose tile', () => {
    const d = started(makePack({ length: 30, tiles: { 4: [{ type: 'move_again' }] } }), 2, scriptedRng([die(4)]));
    roll(d);
    expect(of(d, 'moved')[1]).toMatchObject({ playerId: 'a', from: 4, to: 8, path: [5, 6, 7, 8], cause: 'tile:4' });
  });

  it('AC-08: a landslide of min −4, max −1 with r = 0, 0.6, 0.999 moves −4, −2, −1', () => {
    const slide = makePack({ length: 30, tiles: { 6: [{ type: 'move', min: -4, max: -1 }] } });
    const moves = [0, 0.6, 0.999].map(r => {
      const d = started(slide, 2, scriptedRng([die(6), r]));
      roll(d);
      const m = of(d, 'moved')[1];
      return m.to - m.from;
    });
    expect(moves).toEqual([-4, -2, -1]);
  });

  it('AC-09: a trapped pawn hit by a random move stays put, and the generator is used as if it had moved', () => {
    const pack = (): Pack => makePack({
      length: 30,
      tileTypes: { well: { name: 'Pozzo', effects: [{ type: 'trap' }], look: 'well', relief: 'blocking' } },
      tiles: { 20: 'well', 3: [{ type: 'event', group: 'slide' }] },
      events: { slide: [textEvent('slide', [{ type: 'move', min: -4, max: -1 }], 'all')] },
    });
    /** Counts the generator's draws through the roll. */
    const draws = (trapped: boolean): { calls: number; bPos: number } => {
      let calls = 0;
      const base = makeRng(5);
      const rng: Rng = () => { calls++; return calls === 1 ? die(3) : base(); };
      const d = new Director({ pack: pack(), players: seats(2), seed: 5, rng, matchId: 'm' });
      Object.assign(d.player('b'), trapped ? { pos: 20, trapped: 20 } : { pos: 20 });
      d.start();
      roll(d);
      while (d.phase === 'await_ack' || d.phase === 'await_choice') d.act({ type: 'ack', by: d.actor!.id });
      return { calls, bPos: d.player('b').pos };
    };
    const free = draws(false), stuck = draws(true);
    expect(stuck.bPos).toBe(20);
    expect(free.bPos).toBeLessThan(20);
    expect(stuck.calls).toBe(free.calls);
  });
});
