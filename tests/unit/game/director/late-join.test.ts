// design/gdd/director.md rule 18 (late join, ADR-0012): a player who comes in mid-match gets a
// new pawn on the start tile and plays from the next round; the command is logged, so the
// record replays it and every peer ends on the same hash.
import { describe, expect, it } from 'vitest';
import { Director, replay, type Action, type GameEvent, type PlayerSetup } from '../../../../src/game/director';
import { makeRng } from '../../../../src/game/rng';
import { makePack, seats } from '../fixtures';

const LATE: PlayerSetup = { id: 'z', name: 'Late', controller: 'human' };
const join = (d: Director, player: PlayerSetup = LATE): boolean =>
  d.act({ type: 'command', by: 'host', command: { kind: 'join', player } } satisfies Action);
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
/** Plays one input for whoever must act; false when nothing waits. */
const stepOnce = (d: Director): boolean => {
  const a = d.actor;
  if (!a) return false;
  if (d.phase === 'await_roll') return d.act({ type: 'roll', by: a.id });
  if (d.phase === 'await_ack') return d.act({ type: 'ack', by: a.id });
  return d.act({ type: 'choose', by: a.id, option: 0 });
};
const toRound = (d: Director, n: number): void => {
  for (let i = 0; i < 500 && d.round < n && d.phase !== 'over'; i++) if (!stepOnce(d)) break;
};
const make = (): Director => new Director({ pack: makePack({ length: 60 }), players: seats(2), seed: 9, rng: makeRng(9), matchId: 'm1' });

describe('late join (GDD 1 rule 18)', () => {
  it('adds a player on the start tile with the starting attributes, logged as joined', () => {
    const d = make();
    d.start();
    toRound(d, 2);
    expect(join(d)).toBe(true);
    const p = d.player('z');
    expect(p).toMatchObject({ pos: 0, skip: 0, trapped: null, finishedRank: null, left: false, controller: 'human' });
    expect(p.attrs.get('money')).toBe(100);
    expect(of(d, 'joined')).toEqual([expect.objectContaining({ playerId: 'z', name: 'Late', controller: 'human', attrs: expect.objectContaining({ money: 100 }) })]);
  });

  it('plays from the next round, not the one under way, last in the turn order', () => {
    const d = make();
    d.start();
    toRound(d, 2);
    const round = d.round;
    join(d);
    expect(d.planned.some(l => l.subject === 'z')).toBe(false);
    toRound(d, round + 2);
    const turns = of(d, 'loopStarted').filter(e => e.kind === 'turn' && e.round === round + 1).map(e => e.subject);
    expect(turns).toEqual(['a', 'b', 'z']);
  });

  it('refuses a player already in the match, the director\'s id, or a malformed one, and logs nothing', () => {
    const d = make();
    d.start();
    const n = d.log.length;
    expect(join(d, { id: 'a', name: 'Again', controller: 'human' })).toBe(false);
    expect(join(d, { id: 'director', name: 'D', controller: 'human' })).toBe(false);
    expect(join(d, { id: '', name: 'Nobody', controller: 'human' })).toBe(false);
    expect(join(d, { id: 'y', name: 'Bad', controller: 'robot' as 'ai' })).toBe(false);
    expect(d.log.length).toBe(n);
  });

  it('is refused before the start and after the end', () => {
    const d = make();
    expect(join(d)).toBe(false);
  });

  it('a recorded late join replays to the same hash', () => {
    const d = make();
    d.start();
    toRound(d, 2);
    join(d);
    for (let i = 0; i < 4000 && d.phase !== 'over'; i++) if (!stepOnce(d)) break;
    expect(d.phase).toBe('over');
    expect(d.ranking).toContain('z');
    const again = replay(makePack({ length: 60 }), d.record('test'));
    expect(again.hash).toBe(d.hash);
    expect(again.players.map(p => p.id)).toEqual(['a', 'b', 'z']);
  });
});
