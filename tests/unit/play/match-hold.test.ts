// The pause for everyone as one screen lives it (GDD 28 rules 3, 6, 7, 10; AC-03–08): standing
// still, the countdown, the room kept alive, and a real match that goes on where it was.
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import serverConfig from '../../../server/config.json';
import { Director, type Action } from '../../../src/game/director';
import { resolveSetup, textIn, type Text } from '../../../src/game/pack';
import { makeRng } from '../../../src/game/rng';
import { MatchController } from '../../../src/play/match-controller';
import { MatchHold } from '../../../src/play/match-hold';
import { classicPack } from '../game/fixtures';

const DT = 1 / 60;
const TIMING = { resumeSeconds: 3, pauseAliveSeconds: 600 };
const pack = classicPack();
const en = (t: Text): string => textIn(t, 'en', 'en');

/** Steps `hold` for `seconds`; what it said. */
function run(hold: MatchHold, seconds: number, paused: boolean): { still: number; alive: number; counts: (number | null)[] } {
  let still = 0, alive = 0;
  const counts: (number | null)[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const s = hold.step(DT, paused);
    if (s.still) still++;
    if (s.alive) alive++;
    if (counts.at(-1) !== hold.count) counts.push(hold.count);
  }
  return { still: still * DT, alive, counts };
}

describe('the pause on one screen (GDD 28)', () => {
  it('stands still from the first step of the pause, and counts 3, 2, 1 before going on', () => {
    const h = new MatchHold(TIMING);
    expect(h.step(DT, false)).toEqual({ still: false, changed: false, alive: false });
    expect(h.step(DT, true)).toEqual({ still: true, changed: true, alive: false });
    expect(h.state).toBe('held');
    expect(run(h, 10, true).still).toBeCloseTo(10);
    const back = run(h, 5, false);
    expect(back.counts).toEqual([3, 2, 1, null]);
    expect(back.still).toBeCloseTo(3, 1);
    expect(h.state).toBe('running');
  });

  it('AC-05: a pause during the countdown takes it away, and the next one counts from three', () => {
    const h = new MatchHold(TIMING);
    run(h, 1, true);
    run(h, 2, false);
    expect(h.count).toBe(2);
    expect(h.step(DT, true)).toMatchObject({ still: true, changed: true });
    expect(h.count).toBeNull();
    h.step(DT, false);
    expect(h.count).toBe(3);
  });

  it('with a countdown of 0 the match goes on at once', () => {
    const h = new MatchHold({ ...TIMING, resumeSeconds: 0 });
    h.step(DT, true);
    expect(h.step(DT, false)).toEqual({ still: false, changed: true, alive: false });
  });

  it('AC-06: who comes into a paused match draws the table first, then stands still', () => {
    const h = new MatchHold(TIMING, true);
    expect(h.step(DT, true)).toEqual({ still: false, changed: true, alive: false });
    run(h, 1.1, true);
    expect(h.step(DT, true).still).toBe(true);
  });

  it('AC-08: in 31 minutes of pause the server hears of the room before it would close it', () => {
    const h = new MatchHold(config.network);
    expect(config.network.pauseAliveSeconds).toBeLessThan(serverConfig.limits.room_idle_minutes * 60);
    expect(run(h, 31 * 60, true).alive).toBe(Math.floor(31 * 60 / config.network.pauseAliveSeconds));
  });
});

describe('a match paused and taken up again (GDD 28 AC-03, AC-07)', () => {
  const command = (kind: 'pause' | 'resume'): Action => ({ type: 'command', by: 'host', command: { kind } });

  it('AC-03: a question keeps its seconds through a minute of pause', () => {
    const setup = resolveSetup(pack, { ruleset: 'quiz', theme: 'openoca', players: 2 });
    const d = new Director({ pack: setup.pack, players: ['a', 'b'].map(id => ({ id, name: id, controller: 'human' as const })), seed: 3, matchId: 'm' });
    d.start();
    const c = new MatchController(d, config.timing, en, config.ai, makeRng(1), { show: () => {} }, { cardSeconds: 7 });
    const h = new MatchHold(TIMING);
    const step = (seconds: number): void => { for (let i = 0; i < seconds / DT; i++) if (!h.step(DT, d.phase === 'paused').still) c.step(DT); };
    for (let i = 0; i < 6000 && !(c.answerClock && c.humanTurn); i++) { if (d.phase === 'await_roll' && c.humanTurn) c.humanAct({ type: 'roll', by: d.actor!.id }); step(DT); }
    step(2);
    const left = c.answerClock!.left, shown = c.shown;
    expect(d.act(command('pause'))).toBe(true);
    step(60);
    expect(c.answerClock!.left).toBe(left);
    expect(c.shown).toBe(shown);
    expect(c.humanAct({ type: 'choose', by: 'a', option: 0 })).toBe(false);
    expect(d.act(command('resume'))).toBe(true);
    step(2.9);
    expect(c.answerClock!.left).toBe(left);
    step(1);
    expect(c.answerClock!.left).toBeLessThan(left);
    expect(c.answerClock!.left).toBeGreaterThan(left - 1.2);
    expect(c.humanTurn).toBe(true);
  });

  it('AC-07: an OK that left while the pause came goes again by itself', () => {
    const setup = resolveSetup(pack, { ruleset: 'classic', theme: 'openoca', players: 1 });
    const d = new Director({ pack: setup.pack, players: [{ id: 'a', name: 'a', controller: 'human' }], seed: 5, matchId: 'm' });
    d.start();
    // The device of a guest: what it sends goes to the host, who may refuse it.
    const sent: Action[] = [];
    let deliver = true;
    const c = new MatchController(d, config.timing, en, config.ai, makeRng(1), { show: () => {} }, {
      cardSeconds: 1, localSeats: new Set(['a']), ai: false, act: a => { sent.push(a); if (deliver) d.act(a); return true; },
    });
    const run2 = (until: () => boolean): void => { for (let i = 0; i < 40_000 && !until(); i++) {
      if (c.humanTurn && d.phase === 'await_roll') c.humanAct({ type: 'roll', by: 'a' });
      if (c.humanTurn && d.phase === 'await_choice') c.humanAct({ type: 'choose', by: 'a', option: 0 });
      c.step(DT);
    } };
    run2(() => d.phase === 'await_ack');
    deliver = false;
    const before = sent.length;
    run2(() => sent.length > before);
    expect(sent.at(-1)).toEqual({ type: 'ack', by: 'a' }); // on its way when the host paused: refused
    d.act(command('pause'));
    d.act(command('resume'));
    deliver = true;
    run2(() => d.phase !== 'await_ack');
    expect(d.phase).not.toBe('await_ack');
  });
});
