import { describe, expect, it } from 'vitest';
import type { AiTuning } from '../../../src/game/ai';
import { Director, type GameEvent } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { MatchController, type Timing } from '../../../src/play/match-controller';
import { classicPack, die, makePack, scriptedRng, seats } from '../game/fixtures';

const TIMING: Timing = {
  hopSeconds: 0.2, rollSeconds: 0.6, cardSeconds: 1, directorCardSeconds: 1.5, eventSeconds: 0.4,
  loopSeconds: 0.3, attributeSeconds: 0.3, thinkSeconds: 0.5, endSeconds: 1,
};
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2 };
const DT = 1 / 60;

function setup(director: Director): { c: MatchController; shown: GameEvent[] } {
  const shown: GameEvent[] = [];
  const c = new MatchController(director, TIMING, AI, makeRng(5), { show: e => shown.push(e) });
  return { c, shown };
}

describe('MatchController', () => {
  it('shows every event once, in order', () => {
    const d = new Director({ pack: classicPack(), players: seats(3).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(3), matchId: 'm' });
    d.start();
    const { c, shown } = setup(d);
    for (let i = 0; i < 60 * 60 * 60 && c.state !== 'done'; i++) c.step(DT);
    expect(c.state).toBe('done');
    expect(shown.map(e => e.seq)).toEqual(d.events.map(e => e.seq));
  });

  it('waits for the human once caught up and ignores input while playing', () => {
    const d = new Director({ pack: makePack({ length: 30 }), players: seats(2), rng: scriptedRng([die(3)]), matchId: 'm' });
    d.start();
    const { c } = setup(d);
    expect(c.state).toBe('playing');
    expect(c.humanAct({ type: 'roll' })).toBe(false);
    for (let i = 0; i < 120; i++) c.step(DT);
    expect(c.humanTurn).toBe(true);
    expect(c.humanAct({ type: 'ack' })).toBe(false); // wrong action for the phase
    expect(c.humanAct({ type: 'roll' })).toBe(true);
    expect(d.player('a').pos).toBe(3);
    expect(c.humanTurn).toBe(false); // the move is being shown
  });

  it('lets an AI act only after its think time', () => {
    const players = seats(2).map(s => ({ ...s, controller: 'ai' as const }));
    const d = new Director({ pack: makePack({ length: 30 }), players, rng: scriptedRng([die(1)]), matchId: 'm' });
    d.start();
    const { c } = setup(d);
    while (c.state === 'playing') c.step(DT);
    const before = d.events.length;
    for (let i = 0; i < Math.floor(TIMING.thinkSeconds / DT) - 2; i++) c.step(DT);
    expect(d.events.length).toBe(before);
    for (let i = 0; i < 4; i++) c.step(DT);
    expect(d.events.length).toBeGreaterThan(before);
  });

  it('a move holds the screen one hop per tile', () => {
    const d = new Director({ pack: makePack(), players: seats(1), rng: scriptedRng([]), matchId: 'm' });
    const { c } = setup(d);
    const moved = { seq: 0, round: 1, loopId: 0, type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' } as GameEvent;
    expect(c.duration(moved)).toBeCloseTo(3 * TIMING.hopSeconds);
  });

  it('reports the loop the screen shows, behind the director', () => {
    const players = [{ id: 'a', name: 'A', controller: 'human' as const }, { id: 'b', name: 'B', controller: 'ai' as const }];
    const d = new Director({ pack: makePack({ length: 30 }), players, rng: scriptedRng([die(2)]), matchId: 'm' });
    d.start();
    const { c } = setup(d);
    while (c.state === 'playing') c.step(DT);
    const aLoop = c.viewLoopId;
    c.humanAct({ type: 'roll' });
    c.step(DT); // shows a few events, not b's loop yet
    expect(c.viewLoopId).toBe(aLoop);
    expect(d.current!.playerId).toBe('b');
  });
});
