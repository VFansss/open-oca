// design/gdd/camera.md, rule 10 and AC-08, AC-09: which event gets a close look, and how often.
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import type { GameEvent } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { ShotPicker, shotFor, type ShotContext, type ShotCue } from '../../../src/play/camera-shots';

const C: ShotContext = { length: 63, wrap: false, beaten: false, statueFalls: false, setbackShare: 0.35, finishHops: 3 };
const BASE = { matchId: 'm', seq: 0, round: 1, loopId: 1, h: '' };
const move = (from: number, path: number[], playerId = 'p1'): GameEvent => ({ ...BASE, type: 'moved', playerId, from, to: path.at(-1)!, path, bounced: false, cause: 'roll' });
const finished = (playerId = 'p1', rank = 1): GameEvent => ({ ...BASE, type: 'finished', playerId, rank });
const strike = (fury: boolean): GameEvent => ({ ...BASE, type: 'strike', playerId: 'p1', total: 6, damage: 6, steps: 2, fury });
const over: GameEvent = { ...BASE, type: 'matchOver', reason: 'win', ranking: ['p2', 'p1'], dropped: [] };
const kind = (log: GameEvent[], at = 0, c: Partial<ShotContext> = {}): string | null => shotFor(log, at, { ...C, ...c })?.kind ?? null;

describe('which event gets a shot (GDD 18 rule 10)', () => {
  it('a jump back of a third of the board or more is a setback; a short one, a long one ahead, or a board that wraps is not', () => {
    expect(kind([move(58, [1])])).toBe('setback');
    expect(kind([move(23, [0])])).toBe('setback'); // 23 >= 63 × 0.35
    expect(kind([move(22, [0])])).toBeNull();
    expect(kind([move(6, [40])])).toBeNull();
    expect(kind([move(58, [1])], 0, { wrap: true })).toBeNull();
  });

  it('the walk that wins the match is shown for its last three hops; the second to arrive is not', () => {
    const walk = move(58, [59, 60, 61, 62, 63]);
    expect(shotFor([walk, finished()], 0, C)).toEqual({ kind: 'finish', player: 'p1', afterHops: 2, once: false });
    expect(kind([walk, finished('p1', 2)])).toBeNull();
    expect(kind([walk, move(63, [61]), finished()])).toBeNull();
  });

  it('a furious blow is one, a plain one is not; the last blow is the fall, once a match', () => {
    expect([kind([strike(true)]), kind([strike(false)])]).toEqual(['fury', null]);
    expect(shotFor([strike(false)], 0, { ...C, beaten: true })).toMatchObject({ kind: 'fall', player: null, once: true });
  });

  it('the victory looks at the first in the ranking; not when the team lost, nor when the statue has just fallen', () => {
    expect(shotFor([over], 0, C)).toMatchObject({ kind: 'victory', player: 'p2', once: true });
    expect(kind([{ ...BASE, type: 'teamResult', won: false }, over], 1)).toBeNull();
    expect(kind([{ ...BASE, type: 'teamResult', won: true }, over], 1)).toBe('victory');
    expect(kind([over], 0, { statueFalls: true })).toBeNull();
  });
});

describe('how often (GDD 18 rule 10)', () => {
  const cue = (once: boolean): ShotCue => ({ kind: once ? 'victory' : 'fury', player: null, afterHops: 0, once });
  const { rarity } = config.cameraShots;

  it('"never" shows none, not even the victory; the once-a-match ones come at any other setting', () => {
    const p = new ShotPicker(rarity, () => 0.999);
    expect(p.wants(cue(true), 'off', 100)).toBe(false);
    expect(p.wants(cue(false), 'off', 100)).toBe(false);
    p.shown(99);
    expect(p.wants(cue(true), 'rare', 100)).toBe(true);
  });

  it('"rarely" shows about a third of the moments, and none within a minute of the last; "often" nearly all', () => {
    const count = (f: 'rare' | 'often', every: number): number => {
      const p = new ShotPicker(rarity, makeRng(9));
      let n = 0;
      for (let i = 0; i < 1000; i++) if (p.wants(cue(false), f, i * every)) { n++; p.shown(i * every); }
      return n;
    };
    expect(count('rare', 100)).toBeGreaterThan(300);
    expect(count('rare', 100)).toBeLessThan(400);
    expect(count('often', 100)).toBe(1000);
    // A moment every ten seconds: never more than one shot a minute.
    expect(count('rare', 10)).toBeLessThanOrEqual(1000 / 6);
  });

  it('a new match forgets the last shot', () => {
    const p = new ShotPicker(rarity, () => 0);
    p.shown(500);
    expect(p.wants(cue(false), 'rare', 2)).toBe(false);
    p.restart();
    expect(p.wants(cue(false), 'rare', 2)).toBe(true);
  });
});
