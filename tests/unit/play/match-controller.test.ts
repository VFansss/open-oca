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
  readingWordsPerSecond: 3, readingExtraSeconds: 1.5, turboSpeed: 2, hyperSpeed: 4, aiChoiceSeconds: 2,
  tileWordsPerSecond: 2, tileMaxSeconds: 4,
  questionWordsPerSecond: 3, answerRevealSeconds: 1.5, aiAnswerSeconds: 3, handSeconds: 0.7, cardPlaySeconds: 1, strikeSeconds: 1.4,
};
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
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

  it('a special tile holds the screen for its name and text at the tile reading speed, at most tileMaxSeconds; a plain tile does not', () => {
    const well = { name: 'Pozzo', text: 'Cadi nel pozzo e ne esci con un numero pari oppure quando qualcuno ti libera.', effects: [], look: 'well', relief: 'blocking' as const };
    const pack = makePack({ tileTypes: { goose: { name: 'Oca', text: 'Avanzi di nuovo dello stesso numero.', effects: [{ type: 'move_again' }], look: 'goose', relief: 'bonus' }, well }, tiles: { 5: 'goose', 6: 'well' } });
    const d = new Director({ pack, players: seats(1), seed: 1, matchId: 'm' });
    const { c } = setup(d);
    const landed = (index: number): GameEvent => ({ seq: 0, round: 1, loopId: 0, type: 'landed', playerId: 'a', index, tileType: null }) as unknown as GameEvent;
    expect(c.duration(landed(5))).toBeCloseTo(7 / TIMING.tileWordsPerSecond);
    expect(c.duration(landed(6))).toBe(TIMING.tileMaxSeconds); // 17 words: 8.5 s, capped
    expect(c.duration(landed(4))).toBe(TIMING.eventSeconds);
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

    it("turbo runs the hold of another player's turn faster by the turbo speed", () => {
      const { c } = atCard();
      c.speed = 'turbo';
      const before = c.hold!.elapsed;
      c.step(1);
      expect(c.hold!.elapsed).toBeCloseTo(before + TIMING.turboSpeed);
    });
  });

  // Request of 2026-12-06: an AI picks 2 seconds after its card appears, then the
  // reading countdown starts, so a player who has understood can press "Avanti".
  describe('an AI choice', () => {
    const fork = {
      id: 'fork', title: 'Il bivio', text: 'Destra o sinistra, decidi in fretta', target: 'current' as const,
      options: [{ label: 'Destra', effects: [] }, { label: 'Sinistra', effects: [] }],
    };
    function atFork(): { c: MatchController; d: Director } {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fork] } }),
        players: seats(2).map(s => ({ ...s, controller: 'ai' })), seed: 1, rng: scriptedRng([die(2), 0, die(1), die(1)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      for (let i = 0; i < 600 && c.hold?.event.type !== 'eventShown'; i++) c.step(DT);
      return { c, d };
    }
    const chose = (d: Director): number => d.log.filter(e => e.type === 'chose').length;

    it('holds the card for aiChoiceSeconds before the pick, not for its reading time', () => {
      const { c, d } = atFork();
      expect(c.aiChoice(c.hold!.event)).toBe(true);
      expect(c.hold!.total).toBe(TIMING.aiChoiceSeconds);
      expect(chose(d)).toBe(0);
    });

    it('the AI picks as soon as that time is over, with no extra think time', () => {
      const { c, d } = atFork();
      for (let t = 0; t < TIMING.aiChoiceSeconds + 2 * DT; t += DT) c.step(DT);
      expect(chose(d)).toBe(1);
    });

    it('after the pick the card holds for its reading time: the countdown starts then', () => {
      const { c } = atFork();
      for (let i = 0; i < 600 && c.hold?.event.type !== 'chose'; i++) c.step(DT);
      expect(c.hold!.event.type).toBe('chose');
      expect(c.hold!.total).toBeCloseTo(Math.max(TIMING.cardSeconds, 10 / 3 + 1.5)); // title 2, text 6, options 2 words
    });

    it('a reading scale of 2 doubles the reading time after the pick (GDD 24 rule 5)', () => {
      const { c } = atFork();
      c.readingScale = 2;
      for (let i = 0; i < 600 && c.hold?.event.type !== 'chose'; i++) c.step(DT);
      expect(c.hold!.total).toBeCloseTo(Math.max(TIMING.cardSeconds, 2 * (10 / 3 + 1.5)));
    });

    it('skip during the first seconds makes the AI pick at once', () => {
      const { c, d } = atFork();
      c.skip();
      c.step(DT);
      expect(chose(d)).toBe(1);
    });

    it('a human choice is not an AI choice, and its pick holds only the event time', () => {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fork] } }),
        players: seats(2), seed: 1, rng: scriptedRng([die(2), 0]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      d.act({ type: 'roll', by: 'a' });
      const shown = d.log.find(e => e.type === 'eventShown')!;
      expect(c.aiChoice(shown)).toBe(false);
      d.act({ type: 'choose', by: 'a', option: 1 });
      expect(c.duration(d.log.find(e => e.type === 'chose')!)).toBe(TIMING.eventSeconds);
    });
  });

  // Requests of 2026-12-06: in turbo the game still waits for the die to stop; a card a
  // human answers takes the answer at once; a one-arc jump holds as long as its arc.
  describe('waiting for what is on screen', () => {
    it('in turbo the roll still holds for the full roll time', () => {
      const d = new Director({ pack: makePack({ length: 30 }), players: seats(2).map(s => ({ ...s, controller: 'ai' as const })), seed: 1, rng: scriptedRng([die(3), die(3)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = 'turbo';
      for (let i = 0; i < 600 && c.hold?.event.type !== 'rolled'; i++) c.step(DT);
      expect(c.hold!.event.type).toBe('rolled');
      const before = c.hold!.elapsed;
      c.step(0.1);
      expect(c.hold!.elapsed).toBeCloseTo(before + 0.1);
    });

    it.each([['off', 1], ['turbo', TIMING.turboSpeed], ['hyper', TIMING.hyperSpeed]] as const)("at speed %s an AI's move runs %d times as fast", (speed, times) => {
      const d = new Director({ pack: makePack({ length: 30 }), players: seats(2).map(s => ({ ...s, controller: 'ai' as const })), seed: 1, rng: scriptedRng([die(3), die(3)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = speed;
      for (let i = 0; i < 600 && c.hold?.event.type !== 'moved'; i++) c.step(DT);
      const before = c.hold!.elapsed;
      c.step(0.05);
      expect(c.pace).toBe(times);
      expect(c.hold!.elapsed).toBeCloseTo(before + 0.05 * times);
    });

    it('a card the human must answer holds 0 s, so the answer is taken at once', () => {
      const fork = { id: 'fork', title: 'F', text: 'parole parole parole parole parole', target: 'current' as const, options: [{ label: 'a', effects: [] }, { label: 'b', effects: [] }] };
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fork] } }),
        players: seats(2), seed: 1, rng: scriptedRng([die(2), 0]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      d.act({ type: 'roll', by: 'a' });
      const shown = d.log.find(e => e.type === 'eventShown')!;
      expect(c.humanAnswer(shown)).toBe(true);
      expect(c.duration(shown)).toBe(0);
      for (let i = 0; i < 600 && !c.humanTurn; i++) c.step(DT);
      expect(c.humanAct({ type: 'choose', by: 'a', option: 1 })).toBe(true);
    });

    it('a jump straight to a far tile holds three hops; a walk one per tile', () => {
      const d = new Director({ pack: makePack(), players: seats(1), seed: 1, matchId: 'm' });
      const { c } = setup(d);
      const moved = (from: number, to: number, path: number[]): GameEvent => ({ seq: 0, round: 1, loopId: 0, type: 'moved', playerId: 'a', from, to, path, bounced: false, cause: 'tile:6' }) as unknown as GameEvent;
      expect(c.duration(moved(6, 12, [12]))).toBeCloseTo(3 * TIMING.hopSeconds);
      expect(c.duration(moved(6, 7, [7]))).toBeCloseTo(TIMING.hopSeconds);
      expect(c.duration(moved(6, 9, [7, 8, 9]))).toBeCloseTo(3 * TIMING.hopSeconds);
    });
  });

  // The speeds (decision of 2026-12-25, presentation-pacing rules 5 and 5b). Normal shows
  // everything; turbo leaves out the cards the AIs draw; Turbo 2 shows only the others' moves.
  // A human's own turn is the same at every speed.
  describe('the speeds', () => {
    const fork = {
      id: 'fork', title: 'Il bivio', text: 'Destra o sinistra, decidi in fretta', target: 'current' as const,
      options: [{ label: 'Destra', effects: [] }, { label: 'Sinistra', effects: [] }],
    };
    const forkPack = () => makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fork] } });

    it("in Turbo 2 an AI's card and its pick hold nothing, and are quiet", () => {
      const d = new Director({ pack: forkPack(), players: seats(2).map(s => ({ ...s, controller: 'ai' })), seed: 1, rng: scriptedRng([die(2), 0, die(1), die(1)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = 'hyper';
      for (let i = 0; i < 600 && !d.log.some(e => e.type === 'chose'); i++) c.step(DT);
      const shown = d.log.find(e => e.type === 'eventShown')!, chose = d.log.find(e => e.type === 'chose')!;
      expect([c.quiet(shown), c.duration(shown)]).toEqual([true, 0]);
      expect([c.quiet(chose), c.duration(chose)]).toEqual([true, 0]);
    });

    /** Plays a match of one human (seat a, first option always) and one AI to its end; what each event held, and whose turn it was. */
    const holdsOf = (speed: 'off' | 'turbo' | 'hyper') => {
      const d = new Director({ pack: classicPack(), players: seats(2).map((s, i) => ({ ...s, controller: i === 0 ? 'human' as const : 'ai' as const })), rng: makeRng(4), seed: 4, matchId: 'm' });
      d.start();
      let subject: string | null = null;
      const own: Array<readonly [string, number]> = [], cards: boolean[] = [];
      const c: MatchController = new MatchController(d, TIMING, read, AI, makeRng(5), { show: e => {
        if (e.type === 'loopStarted') subject = e.subject;
        if (subject === 'a') own.push([e.type, c.duration(e) / c.pace]);
        else if (e.type === 'eventShown') cards.push(c.skipsCard(e));
      } });
      c.speed = speed;
      for (let n = 0; n < 60 * 60 * 60 && c.state !== 'done'; n++) {
        if (c.humanTurn) c.humanAct(d.phase === 'await_roll' ? { type: 'roll', by: 'a' } : d.phase === 'await_ack' ? { type: 'ack', by: 'a' } : { type: 'choose', by: 'a', option: 0 });
        c.step(DT);
      }
      expect(c.state).toBe('done');
      return { own, cards };
    };

    it("a human's own turn takes the same time at every speed", () => {
      const off = holdsOf('off');
      expect(off.own.length).toBeGreaterThan(20);
      expect(holdsOf('turbo').own).toEqual(off.own);
      expect(holdsOf('hyper').own).toEqual(off.own);
    });

    it('normal leaves no card out', () => {
      const { cards } = holdsOf('off');
      expect(cards.length).toBeGreaterThan(0);
      expect(cards).not.toContain(true);
    });

    /** An all-AI director stepped at `speed` until the first event of `type` is on screen. */
    const aiAt = (speed: 'off' | 'turbo' | 'hyper', card: object, type: GameEvent['type']) => {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [card as never] } }), players: seats(2).map(s => ({ ...s, controller: 'ai' })), seed: 1, rng: scriptedRng([die(2), 0, die(1), die(1), die(1)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = speed;
      for (let i = 0; i < 900 && !d.log.some(e => e.type === type); i++) c.step(DT);
      return { c, e: d.log.find(e => e.type === type)! };
    };

    it("turbo leaves an AI's choice card out and holds its pick for the time to read the message", () => {
      const { c, e } = aiAt('turbo', fork, 'chose');
      const shown = c.director.log.find(x => x.type === 'eventShown')!;
      expect([c.quiet(shown), c.skipsCard(shown), c.duration(shown)]).toEqual([false, true, 0]);
      expect([c.quiet(e), c.skipsCard(e)]).toEqual([false, true]);
      expect(c.duration(e)).toBeCloseTo(3 / TIMING.tileWordsPerSecond); // "Il bivio" and "Destra": 3 words
    });

    it("turbo says the title of an AI's card without a choice", () => {
      const { c, e } = aiAt('turbo', { id: 'coin', title: 'Una moneta per terra', text: 'La raccogli', target: 'current', effects: [] }, 'eventShown');
      expect(c.skipsCard(e)).toBe(true);
      expect(c.duration(e)).toBeCloseTo(4 / TIMING.tileWordsPerSecond);
    });

    it('turbo shows a card for everybody, at its full reading time; Turbo 2 does not', () => {
      const rain = { id: 'rain', title: 'Piove', text: 'Piove su tutti quanti', target: 'all', effects: [] };
      const turbo = aiAt('turbo', rain, 'eventShown');
      expect(turbo.c.skipsCard(turbo.e)).toBe(false);
      for (let i = 0; i < 900 && turbo.c.hold?.event.type !== 'eventShown'; i++) turbo.c.step(DT);
      expect([turbo.c.hold!.total, turbo.c.pace]).toEqual([Math.max(TIMING.directorCardSeconds, 5 / 3 + 1.5), 1]);
      const hyper = aiAt('hyper', rain, 'eventShown');
      expect([hyper.c.skipsCard(hyper.e), hyper.c.duration(hyper.e)]).toEqual([true, 0]);
    });

    it('a card a human must answer still shows, in Turbo 2 too', () => {
      const d = new Director({ pack: forkPack(), players: seats(2), seed: 1, rng: scriptedRng([die(2), 0]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = 'hyper';
      for (let i = 0; i < 600 && !c.humanTurn; i++) c.step(DT);
      d.act({ type: 'roll', by: 'a' });
      for (let i = 0; i < 600 && !c.humanTurn; i++) c.step(DT);
      const shown = d.log.find(e => e.type === 'eventShown')!;
      expect(c.quiet(shown)).toBe(false);
      expect(c.humanAct({ type: 'choose', by: 'a', option: 0 })).toBe(true);
    });

    it("a human's own turn is not quiet: its tile and cards show as at normal speed", () => {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [] } }), players: seats(2), seed: 1, rng: scriptedRng([die(2), die(1)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = 'hyper';
      for (let i = 0; i < 600 && !c.humanTurn; i++) c.step(DT);
      d.act({ type: 'roll', by: 'a' });
      for (let i = 0; i < 600 && c.hold?.event.type !== 'landed'; i++) c.step(DT);
      expect([c.quiet(c.hold!.event), c.pace]).toEqual([false, 1]);
    });

    it("in Turbo 2 an AI's special tile holds only the event time, not its reading time", () => {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [] } }), players: seats(2).map(s => ({ ...s, controller: 'ai' })), seed: 1, rng: scriptedRng([die(2), die(1), die(1)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = 'hyper';
      for (let i = 0; i < 600 && !(c.hold?.event.type === 'landed' && d.tile((c.hold.event as { index: number }).index)); i++) c.step(DT);
      expect(c.hold!.total).toBe(TIMING.eventSeconds);
      expect(c.quiet(c.hold!.event)).toBe(true);
    });

    it("in turbo an AI's special tile still says what it does", () => {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [] } }), players: seats(2).map(s => ({ ...s, controller: 'ai' })), seed: 1, rng: scriptedRng([die(2), die(1), die(1)]), matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = 'turbo';
      for (let i = 0; i < 600 && !(c.hold?.event.type === 'landed' && d.tile((c.hold.event as { index: number }).index)); i++) c.step(DT);
      expect(c.quiet(c.hold!.event)).toBe(false);
    });

    it('an all-AI match is over sooner in turbo than at normal speed, and sooner still in Turbo 2', () => {
      const time = (speed: 'off' | 'turbo' | 'hyper'): number => {
        const d = new Director({ pack: classicPack(), players: seats(3).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(3), seed: 1, matchId: 'm' });
        d.start();
        const { c } = setup(d);
        c.speed = speed;
        let n = 0;
        for (; n < 60 * 60 * 60 && c.state !== 'done'; n++) c.step(DT);
        return n;
      };
      expect(time('turbo')).toBeLessThan(time('off'));
      expect(time('hyper')).toBeLessThan(time('turbo'));
    });
  });
});

describe('turbo is the screen only (GDD 25 AC-07)', () => {
  it('the same match played with turbo off, on and hyper ends on the same log hash', () => {
    const hash = (speed: 'off' | 'turbo' | 'hyper'): string => {
      const d = new Director({ pack: classicPack(), players: seats(3).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(3), seed: 1, matchId: 'm' });
      d.start();
      const { c } = setup(d);
      c.speed = speed;
      for (let n = 0; n < 60 * 60 * 60 && c.state !== 'done'; n++) c.step(DT);
      expect(c.state).toBe('done');
      return d.log.at(-1)!.h;
    };
    const off = hash('off');
    expect(hash('turbo')).toBe(off);
    expect(hash('hyper')).toBe(off);
  });
});

describe('a match over the network (GDD 6, ADR-0009)', () => {
  const twoHumans = (): Director => {
    const d = new Director({ pack: makePack({ length: 30 }), players: seats(2).map(s => ({ ...s, controller: 'human' as const })), rng: scriptedRng([die(3), die(2)]), seed: 1, matchId: 'm' });
    d.start();
    return d;
  };
  const settle = (c: MatchController): void => { for (let i = 0; i < 600 && c.state === 'playing'; i++) c.step(DT); };

  it('a human seat played on another device is never this device turn', () => {
    const d = twoHumans();
    const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} }, { localSeats: new Set(['b']) });
    settle(c);
    expect(d.actor!.id).toBe('a');
    expect(c.humanTurn).toBe(false);
    expect(c.humanAct({ type: 'roll', by: 'a' })).toBe(false);
  });

  it('a local input goes to the act hook, not to the director', () => {
    const d = twoHumans();
    const sent: unknown[] = [];
    const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} }, { localSeats: new Set(['a']), act: a => { sent.push(a); return true; } });
    settle(c);
    const before = d.log.length;
    expect(c.humanAct({ type: 'roll', by: 'a' })).toBe(true);
    expect(sent).toEqual([{ type: 'roll', by: 'a' }]);
    expect(d.log.length).toBe(before);
  });

  it('a human seat the AI stands in for acts by itself after the think time; without the stand-in it waits (GDD 6 rule 8d)', () => {
    const standIn = new Set<string>(['a']);
    const d = twoHumans();
    const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} }, { localSeats: new Set(['b']), standIn: () => standIn });
    settle(c);
    expect(d.actor!.id).toBe('a');
    const before = d.log.length;
    for (let i = 0; i < Math.floor(TIMING.thinkSeconds / DT) - 2; i++) c.step(DT);
    expect(d.log.length).toBe(before);
    for (let i = 0; i < 4; i++) c.step(DT);
    expect(d.log.slice(before).some(e => e.type === 'action' && e.action.type === 'roll' && e.action.by === 'a')).toBe(true);
    standIn.clear();
    const d2 = twoHumans();
    const c2 = new MatchController(d2, TIMING, read, AI, makeRng(5), { show: () => {} }, { localSeats: new Set(['b']), standIn: () => standIn });
    settle(c2);
    const n = d2.log.length;
    for (let i = 0; i < 600; i++) c2.step(DT);
    expect(d2.log.length).toBe(n);
  });

  it('with the AI off the AI seats wait for the host', () => {
    const players = seats(2).map(s => ({ ...s, controller: 'ai' as const }));
    const d = new Director({ pack: makePack({ length: 30 }), players, rng: scriptedRng([die(1)]), seed: 1, matchId: 'm' });
    d.start();
    const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} }, { ai: false });
    for (let i = 0; i < 600; i++) c.step(DT);
    expect(c.state).toBe('caughtUp');
    expect(d.log.some(e => e.type === 'action')).toBe(false);
  });

  it('catches up at once to the turn on screen when it starts on a match already played (a guest coming in mid-match)', () => {
    const d = new Director({ pack: classicPack(), players: seats(3).map(s => ({ ...s, controller: 'ai' })), rng: makeRng(3), seed: 1, matchId: 'm' });
    d.start();
    // Play a while, as the host did before the guest came in.
    const host = setup(d).c;
    for (let i = 0; i < 60 * 60 * 3; i++) host.step(DT);
    const lastLoop = d.log.map(e => e.type).lastIndexOf('loopStarted');
    expect(lastLoop).toBeGreaterThan(20);
    const { c, shown } = setup(d);
    c.catchUp();
    // One step: every event before the turn on screen is shown, quietly, in order.
    expect(c.catching).toBe(true);
    c.step(DT);
    expect(shown.length).toBeGreaterThanOrEqual(lastLoop);
    expect(shown.slice(0, lastLoop).map(e => e.seq)).toEqual(d.log.slice(0, lastLoop).map(e => e.seq));
    // The turn on screen plays at its own pace, not quietly.
    expect(c.catching).toBe(false);
  });
  // The coop's "Your move" (GDD 35 rule 20) held the screen its whole reading time at every turn of
  // the others: 27 seconds, half an hour a match (2026-12-27).
  describe('a card that comes at every turn, known by heart (GDD 30 rule 2)', () => {
    const LONG = 'Prima di tirare il dado puoi dare una mano a chi vuoi tu, pagando il prezzo scritto sotto';
    const help = {
      id: 'help', title: 'Tocca a te', text: LONG, target: 'current' as const,
      options: [{ label: 'Tira', effects: [] }, { label: 'Spingi un compagno avanti di tre e salta il turno', effects: [] }],
    };
    const everyTurn = { id: 'turn', at: 'loop_start' as const, group: 'h', loop: 'turn' as const, launch: 'now' as const };
    /** The screen of seat b, with seat a played by `controller` and its card picked with `option`. */
    function picked(option: number, o: { trigger?: object; events?: object[]; controller?: 'ai' | 'human' } = {}): { c: MatchController; shown: GameEvent; chose: GameEvent } {
      const pack = makePack({ length: 30, triggers: [{ ...everyTurn, ...o.trigger }], events: { h: (o.events ?? [help]) as never } });
      const d = new Director({ pack, players: seats(2).map(s => ({ ...s, controller: o.controller ?? 'ai' })), seed: 1, rng: makeRng(1), matchId: 'm' });
      d.start();
      const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} }, { localSeats: new Set(['b']), act: a => d.act(a) });
      const shown = d.log.find(e => e.type === 'eventShown')!;
      d.act({ type: 'choose', by: 'a', option });
      return { c, shown, chose: d.log.find(e => e.type === 'chose')! };
    }

    it("an AI's pick holds only the time to read the option picked, never less than a card played", () => {
      const short = picked(0), long = picked(1);
      expect(short.c.duration(short.shown)).toBe(TIMING.handSeconds);
      expect(short.c.duration(short.chose)).toBe(TIMING.cardPlaySeconds); // "Tira": one word
      expect(long.c.duration(long.chose)).toBe(TIMING.tileMaxSeconds); // nine words, up to the longest message
    });

    it('a pick made on another device too', () => {
      const { c, chose } = picked(0, { controller: 'human' });
      expect(c.duration(chose)).toBe(TIMING.cardPlaySeconds);
    });

    it('a reading scale of 2 doubles it (GDD 24 rule 5)', () => {
      const { c, chose } = picked(1);
      c.readingScale = 2;
      expect(c.duration(chose)).toBe(2 * TIMING.tileMaxSeconds);
    });

    it('a card that does not come at every turn, or is not always the same, keeps its reading time', () => {
      const other = { ...help, id: 'other' };
      for (const o of [{ trigger: { round: { every: 2 } } }, { trigger: { cooldown_rounds: 2 } }, { trigger: { chance: 0.9 } }, { events: [help, other] }]) {
        const { c, shown, chose } = picked(0, o);
        expect(c.duration(shown), JSON.stringify(o)).toBe(TIMING.aiChoiceSeconds);
        expect(c.duration(chose), JSON.stringify(o)).toBeGreaterThan(TIMING.tileMaxSeconds);
      }
    });
  });

  // The playtest of 2026-12-14: a card someone else answered at once was never seen (BUG-008),
  // and online a card to OK broke the pace (some pressed OK, some did not).
  describe('a card a human answers, online', () => {
    const note = { id: 'note', title: 'Multa', text: 'Paghi venti monete alla banca', target: 'current' as const, effects: [] };
    const fork = {
      id: 'fork', title: 'Il bivio', text: 'Destra o sinistra, decidi in fretta', target: 'current' as const,
      options: [{ label: 'Destra', effects: [] }, { label: 'Sinistra', effects: [] }],
    };
    const ONLINE = 7;
    /** Two human seats, `a` on tile 2 with `card`; the controller is this device's, with `here` played on it. */
    function atCard(card: typeof note | typeof fork, here: string, cardSeconds?: number): { c: MatchController; d: Director; sent: unknown[] } {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [card] } }),
        players: seats(2).map(s => ({ ...s, controller: 'human' as const })), seed: 1, rng: scriptedRng([die(2), 0, die(1)]), matchId: 'm' });
      d.start();
      const sent: unknown[] = [];
      const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} },
        { localSeats: new Set([here]), act: a => { sent.push(a); return d.act(a); }, cardSeconds });
      d.act({ type: 'roll', by: 'a' });
      for (let i = 0; i < 600 && c.hold?.event.type !== 'eventShown'; i++) c.step(DT);
      return { c, d, sent };
    }

    it('a choice made on another device holds the card and the pick for their reading time (BUG-008)', () => {
      const { c, d } = atCard(fork, 'b');
      d.act({ type: 'choose', by: 'a', option: 1 }); // the answer came at once, before this screen showed the card
      for (let i = 0; i < 600 && c.hold?.event.type !== 'chose'; i++) c.step(DT);
      expect(c.hold?.event.type).toBe('chose');
      expect(c.hold!.total).toBeCloseTo(Math.max(TIMING.cardSeconds, 10 / 3 + 1.5));
    });

    it('a card to OK holds cardSeconds on every screen, the one who answers it included', () => {
      expect(atCard(note, 'a', ONLINE).c.hold!.total).toBe(ONLINE);
      expect(atCard(note, 'b', ONLINE).c.hold!.total).toBe(ONLINE);
    });

    it('when its time is over, the device of the one who answers it says OK by itself, once', () => {
      const { c, d, sent } = atCard(note, 'a', ONLINE);
      for (let t = 0; t < ONLINE - 0.5; t += DT) c.step(DT);
      expect(sent).toEqual([]);
      for (let t = 0; t < 1; t += DT) c.step(DT);
      expect(sent).toEqual([{ type: 'ack', by: 'a' }]);
      expect(d.phase).not.toBe('await_ack');
    });

    it('a guest says OK once, even while the host has not answered yet', () => {
      const d = new Director({ pack: makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [note] } }),
        players: seats(2).map(s => ({ ...s, controller: 'human' as const })), seed: 1, rng: scriptedRng([die(2), 0, die(1)]), matchId: 'm' });
      d.start();
      const sent: unknown[] = [];
      // A guest: the input goes to the host, the director here changes only when its batch comes.
      const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: () => {} }, { localSeats: new Set(['a']), ai: false, act: a => { sent.push(a); return true; }, cardSeconds: ONLINE });
      d.act({ type: 'roll', by: 'a' });
      for (let t = 0; t < ONLINE + 3; t += DT) c.step(DT);
      // An OK by hand is not sent either: online that card is never pressed, everyone moves on together.
      expect(c.humanAct({ type: 'ack', by: 'a' })).toBe(false);
      expect(sent).toEqual([{ type: 'ack', by: 'a' }]);
    });

    it('another device does not say OK for that player', () => {
      const { c, sent } = atCard(note, 'b', ONLINE);
      for (let t = 0; t < ONLINE + 1; t += DT) c.step(DT);
      expect(sent).toEqual([]);
    });

    it('a card with options still waits for the answer, cardSeconds or not', () => {
      const { c, sent } = atCard(fork, 'a', ONLINE);
      expect(c.hold?.total ?? 0).toBe(0);
      for (let t = 0; t < ONLINE + 1; t += DT) c.step(DT);
      expect(sent).toEqual([]);
    });

    it('without cardSeconds, an OK given on another device holds the card for its reading time (BUG-008)', () => {
      const { c, d } = atCard(note, 'b');
      d.act({ type: 'ack', by: 'a' });
      for (let i = 0; i < 600 && c.hold?.event.type !== 'action'; i++) c.step(DT);
      expect(c.hold?.event.type).toBe('action');
      expect(c.hold!.total).toBeCloseTo(Math.max(TIMING.cardSeconds, 6 / 3 + 1.5));
    });
  });
});
