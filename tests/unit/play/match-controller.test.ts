import { describe, expect, it } from 'vitest';
import type { AiTuning } from '../../../src/game/ai';
import { Director, type GameEvent } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { MatchController, type Timing } from '../../../src/play/match-controller';
import { textIn, type Text } from '../../../src/game/pack';
import { classicPack, die, makePack, scriptedRng, seats } from '../game/fixtures';

const TIMING: Timing = {
  hopSeconds: 0.2, rollSeconds: 0.6, cardSeconds: 1, directorCardSeconds: 1.5, eventSeconds: 0.4,
  loopSeconds: 0.3, attributeSeconds: 0.3, thinkSeconds: 0.5, endSeconds: 1,
  readingWordsPerSecond: 3, readingExtraSeconds: 1.5, turboSpeed: 4,
};
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2 };
const DT = 1 / 60;
const read = (t: Text): string => textIn(t, 'it', 'it');

function setup(director: Director): { c: MatchController; shown: GameEvent[] } {
  const shown: GameEvent[] = [];
  const c = new MatchController(director, TIMING, read, AI, makeRng(5), { show: e => shown.push(e) });
  return { c, shown };
}

describe('MatchController', () => {
  it('shows every event once, in order', () => {
    const d = new Director({ pack: classicPack(), players: seats(3).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(3), seed: 1, matchId: 'm' });
    d.start();
    const { c, shown } = setup(d);
    for (let i = 0; i < 60 * 60 * 60 && c.state !== 'done'; i++) c.step(DT);
    expect(c.state).toBe('done');
    expect(shown.map(e => e.seq)).toEqual(d.log.map(e => e.seq));
  });

  it('waits for the human once caught up and ignores input while playing', () => {
    const d = new Director({ pack: makePack({ length: 30 }), players: seats(2), rng: scriptedRng([die(3)]), seed: 1, matchId: 'm' });
    d.start();
    const { c } = setup(d);
    expect(c.state).toBe('playing');
    expect(c.humanAct({ type: 'roll', by: 'a' })).toBe(false);
    for (let i = 0; i < 120; i++) c.step(DT);
    expect(c.humanTurn).toBe(true);
    expect(c.humanAct({ type: 'ack', by: 'a' })).toBe(false); // wrong action for the phase
    expect(c.humanAct({ type: 'roll', by: 'b' })).toBe(false); // not b's turn
    expect(c.humanAct({ type: 'timeout' })).toBe(false); // the clock is not a seat's
    expect(c.humanAct({ type: 'roll', by: 'a' })).toBe(true);
    expect(d.player('a').pos).toBe(3);
    expect(c.humanTurn).toBe(false); // the move is being shown
  });

  it('lets an AI act only after its think time', () => {
    const players = seats(2).map(s => ({ ...s, controller: 'ai' as const }));
    const d = new Director({ pack: makePack({ length: 30 }), players, rng: scriptedRng([die(1)]), seed: 1, matchId: 'm' });
    d.start();
    const { c } = setup(d);
    while (c.state === 'playing') c.step(DT);
    const before = d.log.length;
    for (let i = 0; i < Math.floor(TIMING.thinkSeconds / DT) - 2; i++) c.step(DT);
    expect(d.log.length).toBe(before);
    for (let i = 0; i < 4; i++) c.step(DT);
    expect(d.log.length).toBeGreaterThan(before);
  });

  it('a move holds the screen one hop per tile', () => {
    const d = new Director({ pack: makePack(), players: seats(1), rng: scriptedRng([]), seed: 1, matchId: 'm' });
    const { c } = setup(d);
    const moved = { seq: 0, round: 1, loopId: 0, type: 'moved', playerId: 'a', from: 0, to: 3, path: [1, 2, 3], bounced: false, cause: 'roll' } as GameEvent;
    expect(c.duration(moved)).toBeCloseTo(3 * TIMING.hopSeconds);
  });

  it('reports the loop the screen shows, behind the director', () => {
    const players = [{ id: 'a', name: 'A', controller: 'human' as const }, { id: 'b', name: 'B', controller: 'ai' as const }];
    const d = new Director({ pack: makePack({ length: 30 }), players, rng: scriptedRng([die(2)]), seed: 1, matchId: 'm' });
    d.start();
    const { c } = setup(d);
    while (c.state === 'playing') c.step(DT);
    const aLoop = c.viewLoopId;
    c.humanAct({ type: 'roll', by: 'a' });
    c.step(DT); // shows a few events, not b's loop yet
    expect(c.viewLoopId).toBe(aLoop);
    expect(d.current!.subject).toBe('b');
  });

  // Post-prototype request 2 (design/gdd/systems-index.md): an event to read stays for
  // its reading time and a little more, with a bar, a skip button and a turbo mode.
  describe('reading time, skip and turbo', () => {
    const words = (n: number): string => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
    const longCard = { id: 'long', title: 'Uno due', text: words(28), target: 'current' as const, effects: [] };

    /** A director whose first player reads `card` on tile 2, with the controller caught up to it. */
    function atCard(card: typeof longCard = longCard, timing: Timing = TIMING): { c: MatchController; d: Director } {
      const d = new Director({ pack: makePack({ tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [card] } }),
        players: seats(2).map(s => ({ ...s, controller: 'ai' })), seed: 1, rng: scriptedRng([die(2), 0, die(1), die(1), die(1)]), matchId: 'm' });
      d.start();
      const shown: GameEvent[] = [];
      const c = new MatchController(d, timing, read, AI, makeRng(5), { show: e => shown.push(e) });
      for (let i = 0; i < 600 && c.hold?.event.type !== 'eventShown'; i++) c.step(DT);
      return { c, d };
    }

    it('holds a card for its words at the reading speed plus the extra time', () => {
      const { c } = atCard();
      expect(c.hold!.event.type).toBe('eventShown');
      expect(c.hold!.total).toBeCloseTo(30 / 3 + 1.5);
    });

    it('never holds a short card less than the base card time', () => {
      const short = { ...longCard, id: 'short', title: 'Hi', text: 'ok' };
      const { c } = atCard(short, { ...TIMING, readingExtraSeconds: 0 });
      expect(c.hold!.event.type).toBe('eventShown');
      expect(c.hold!.total).toBe(TIMING.cardSeconds);
    });

    it('reports how much of the hold has passed', () => {
      const { c } = atCard();
      const before = c.hold!.elapsed;
      c.step(1);
      expect(c.hold!.elapsed).toBeCloseTo(before + 1);
    });

    it('skip ends the hold at once and the next event comes', () => {
      const { c } = atCard();
      c.skip();
      c.step(DT);
      expect(c.hold?.event.type).not.toBe('eventShown');
    });

    it('turbo runs the hold faster by the turbo speed', () => {
      const { c } = atCard();
      c.turbo = true;
      const before = c.hold!.elapsed;
      c.step(1);
      expect(c.hold!.elapsed).toBeCloseTo(before + TIMING.turboSpeed);
    });
  });
});
