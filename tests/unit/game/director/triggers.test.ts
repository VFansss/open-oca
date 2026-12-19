// design/gdd/event-triggers.md (GDD 10): the criteria not already in director.test.ts
// (AC-01 = GDD 1 AC-24, AC-05/AC-08/AC-10 basics = T1–T3, AC-07 = attributes AC-13,
// AC-13 = GDD 1 AC-18, AC-14 = GDD 1 AC-29, AC-21 = director presence) or in
// validate.test.ts (the validator's GDD 10 cases).
import { describe, expect, it } from 'vitest';
import { aiAction } from '../../../../src/game/ai';
import { Director, type Action, type GameEvent } from '../../../../src/game/director';
import type { Pack, TriggerRule } from '../../../../src/game/pack';
import { validatePack } from '../../../../src/game/pack/validate';
import { makeRng, type Rng } from '../../../../src/game/rng';
import { classicPack, die, makePack, scriptedRng, seats, textEvent } from '../fixtures';
import { files, fixture } from '../pack/fixture';

const roll = (d: Director): boolean => d.act({ type: 'roll', by: d.actor!.id });
const host = (d: Director, command: Extract<Action, { type: 'command' }>['command']): boolean => d.act({ type: 'command', by: 'host', command });
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const rule = (r: Partial<TriggerRule> & Pick<TriggerRule, 'id' | 'at' | 'group'>): TriggerRule => r as TriggerRule;
const empty = (id: string, target: 'current' | 'all' = 'all') => textEvent(id, [], target);

function play(pack: Pack, n: number, rng: Rng, setup?: (d: Director) => void): Director {
  const d = new Director({ pack, players: seats(n), seed: 7, rng, matchId: 'm1' });
  setup?.(d);
  d.start();
  return d;
}
/** Acks every card until someone must roll. */
const settle = (d: Director): void => { while (d.phase === 'await_ack') d.act({ type: 'ack', by: d.actor!.id }); };

describe('trigger rules, GDD 10 criteria', () => {
  it('AC-02: an unknown point stops at the schema with its path; the other five mistakes give five errors, each with its path', () => {
    const run = (extra: object[]) => {
      const docs = fixture();
      (docs['rules.json'] as { triggers: unknown[] }).triggers.push(...extra);
      return validatePack(files(docs), { gameVersion: '0.1.0', language: 'it' }).problems.filter(p => p.severity === 'error');
    };
    const dawn = run([{ id: 'dawn', at: 'dawn', group: 'director' }]);
    expect(dawn).toHaveLength(1);
    expect(dawn[0].path).toMatch(/^triggers\[\d+\]\.at$/);
    const five = run([
      { id: 'bankruptcy', at: 'round_start', group: 'director' },
      { id: 'lost', at: 'round_start', group: 'nowhere' },
      { id: 'both', at: 'attribute_threshold', attribute: 'money', at_most: 0, at_least: 5, group: 'director' },
      { id: 'tiled', at: 'round_start', tiles: [3], group: 'director' },
      { id: 'early', at: 'match_start', round: { from: 2 }, group: 'director' },
    ]);
    expect(five.map(e => e.code)).toEqual(['duplicate_id', 'unknown_group', 'trigger_threshold', 'trigger_fields', 'trigger_fields']);
    for (const e of five) expect(e.path).toMatch(/^triggers\[\d+\]/);
  });

  it('AC-03: a tile_landed rule on tile 6 takes the pawn that landed as its subject; only that player gets +10', () => {
    const pack = makePack({
      length: 30, triggers: [rule({ id: 'six', at: 'tile_landed', tiles: [6], group: 'tip', launch: 'now' })],
      events: { tip: [textEvent('tip', [{ type: 'attribute', attribute: 'money', delta: 10 }])] },
    });
    const d = play(pack, 2, scriptedRng([die(3), die(6), 0]));
    roll(d); roll(d); settle(d);
    expect(of(d, 'triggerFired')).toMatchObject([{ rule: 'six', subject: 'b' }]);
    expect([d.player('a').attrs.get('money'), d.player('b').attrs.get('money')]).toEqual([100, 110]);
  });

  it('AC-04: for_each none launches once with no subject; random once, the same subject for the same seed', () => {
    const at = (each: 'none' | 'random') => makePack({ triggers: [rule({ id: 'x', at: 'round_start', group: 'g', for_each: each, launch: { round: 99 } })], events: { g: [empty('g')] } });
    expect(of(play(at('none'), 3, scriptedRng([])), 'triggerFired').map(e => e.subject)).toEqual([null]);
    const subj = () => of(play(at('random'), 3, makeRng(4)), 'triggerFired').map(e => e.subject);
    expect(subj()).toHaveLength(1);
    expect(subj()[0]).not.toBeNull();
    expect(subj()).toEqual(subj());
  });

  it('AC-06: a loop_start rule with no loop fires for a turn, never for an event loop', () => {
    const pack = makePack({ length: 30, tiles: { 1: [{ type: 'event', group: 'ev' }] }, triggers: [rule({ id: 'ls', at: 'loop_start', group: 'g', launch: { round: 99 } })], events: { g: [empty('g')], ev: [empty('ev')] } });
    const d = play(pack, 2, scriptedRng([die(1), 0]));
    roll(d); settle(d);
    const kinds = d.log.filter(e => e.type === 'loopStarted').map(e => (e as { kind: string }).kind);
    expect(kinds.filter(k => k === 'event').length).toBeGreaterThan(0);
    expect(of(d, 'triggerFired')).toHaveLength(kinds.filter(k => k === 'turn').length);
  });

  it('AC-09: a rule whose round does not match never draws its chance', () => {
    const pack = makePack({ triggers: [rule({ id: 'x', at: 'round_start', group: 'g', chance: 0.5, round: { from: 5 }, launch: { round: 99 } })], events: { g: [empty('g')] } });
    expect(() => play(pack, 1, scriptedRng([]))).not.toThrow();
  });

  it('AC-10: with for_each each the cooldown is per player; with random it is one for the rule', () => {
    const each = makePack({ length: 60, triggers: [rule({ id: 'x', at: 'round_start', group: 'g', for_each: 'each', cooldown_rounds: 2, launch: { round: 99 } })], events: { g: [empty('g')] } });
    const d = play(each, 2, scriptedRng(Array(4).fill(die(1))));
    roll(d); roll(d); roll(d); roll(d);
    expect(of(d, 'triggerFired').map(e => `${e.round}:${e.subject}`)).toEqual(['1:a', '1:b', '3:a', '3:b']);
    const rnd = makePack({ length: 60, triggers: [rule({ id: 'x', at: 'round_start', group: 'g', for_each: 'random', cooldown_rounds: 2, launch: { round: 99 } })], events: { g: [empty('g')] } });
    const r = play(rnd, 2, scriptedRng([0.9, die(1), die(1), die(1), die(1), 0.1]));
    roll(r); roll(r); roll(r); roll(r);
    expect(of(r, 'triggerFired').map(e => `${e.round}:${e.subject}`)).toEqual(['1:b', '3:a']);
  });

  it('AC-11: with lead 1, "next" enters 4th after the current with 4 players and 12th with 12; in_loops 6 6th; lead 0 is the next loop', () => {
    const at = (launch: TriggerRule['launch'], lead: number) => makePack({ length: 60, rules: { min_lead_loops: lead }, triggers: [rule({ id: 'x', at: 'round_start', round: { from: 2 }, group: 'ev', for_each: 'none', launch })], events: { ev: [empty('ev')] } });
    const after = (pack: Pack, n: number): number => {
      const d = play(pack, n, scriptedRng(Array(n).fill(die(1))));
      for (let i = 0; i < n; i++) roll(d);
      // The place after the current loop, as the timeline lists it (D3: past the queue it goes on into the next round).
      const ahead = d.timeline(1, 30).filter(x => x.status !== 'past' && x.status !== 'current' && x.kind !== 'end');
      return ahead.findIndex(x => x.group === 'ev') + 1;
    };
    expect(after(at('next', 1), 4)).toBe(4);
    expect(after(at('next', 1), 12)).toBe(12);
    expect(after(at({ in_loops: 6 }, 1), 4)).toBe(6);
    expect(after(at('next', 0), 4)).toBe(1);
  });

  it('AC-12: in round 3, in_rounds 2 heads round 5; a past round 2 heads round 4', () => {
    const d = play(makePack({ length: 60, events: { g: [empty('g')], h: [empty('h')] } }), 1, scriptedRng(Array(10).fill(die(1))));
    roll(d); roll(d); // round 3
    expect(d.round).toBe(3);
    host(d, { kind: 'launch', group: 'g', launch: { in_rounds: 2 }, subject: null });
    const rule2 = makePack({ length: 60, triggers: [rule({ id: 'late', at: 'round_start', round: { from: 3, to: 3 }, group: 'h', for_each: 'none', launch: { round: 2 } })], events: { h: [empty('h')] } });
    const e = play(rule2, 1, scriptedRng(Array(10).fill(die(1))));
    roll(e); roll(e);
    roll(d); roll(d);
    expect(of(d, 'eventShown').map(x => x.round)).toEqual([5]);
    roll(e);
    expect(of(e, 'eventShown').map(x => x.round)).toEqual([4]);
  });

  it('AC-15: for_each none on a group of current events: the validator warns, and the drawn loop is dropped', () => {
    const docs = fixture();
    (docs['rules.json'] as { triggers: unknown[] }).triggers.push({ id: 'c', at: 'round_start', group: 'events', for_each: 'none' });
    const warns = validatePack(files(docs), { gameVersion: '0.1.0', language: 'it' }).problems.filter(p => p.severity === 'warning').map(p => p.code);
    expect(warns).toContain('trigger_no_subject');
    const pack = makePack({ length: 30, triggers: [rule({ id: 'c', at: 'match_start', group: 'g', for_each: 'none', launch: 'now' })], events: { g: [empty('g', 'current')] } });
    const d = play(pack, 2, scriptedRng([0]));
    expect(of(d, 'loopDropped')).toMatchObject([{ reason: 'no_subject' }]);
  });

  it('AC-16: an event launched 5 rounds ahead never starts when the match ends first; nothing follows matchOver', () => {
    const pack = makePack({ length: 3, triggers: [rule({ id: 'far', at: 'match_start', group: 'g', for_each: 'none', launch: { in_rounds: 5 } })], events: { g: [empty('g')] } });
    const d = play(pack, 1, scriptedRng([die(3)]));
    roll(d);
    expect(of(d, 'eventShown')).toEqual([]);
    expect(d.log.at(-1)!.type).toBe('matchOver');
  });

  it('AC-17: a loop_end rule on event loops with chance 1 and no cooldown is a warning; chance 0 too', () => {
    for (const chance of [1, 0]) {
      const docs = fixture();
      (docs['rules.json'] as { triggers: unknown[] }).triggers.push({ id: 'loopy', at: 'loop_end', loop: 'event', group: 'director', chance });
      const warns = validatePack(files(docs), { gameVersion: '0.1.0', language: 'it' }).problems.filter(p => p.severity === 'warning').map(p => p.code);
      expect(warns).toContain(chance === 1 ? 'trigger_event_loop' : 'trigger_never');
    }
  });

  it('AC-18: in pause, a command loop fires only the rules with loop: command', () => {
    const pack = makePack({
      length: 30,
      triggers: [
        rule({ id: 'turns', at: 'loop_start', group: 'g', launch: { round: 99 } }),
        rule({ id: 'cmds', at: 'loop_start', loop: 'command', group: 'g', launch: { round: 99 } }),
      ],
      events: { g: [empty('g')] },
    });
    const d = play(pack, 3, scriptedRng([die(1)]));
    const before = of(d, 'triggerFired').length;
    host(d, { kind: 'pause' });
    host(d, { kind: 'kick', playerId: 'c' });
    expect(of(d, 'triggerFired').slice(before).map(e => e.rule)).toEqual(['cmds']);
    expect(d.player('c').left).toBe(true);
    // The turn that was playing waits for the resume.
    expect(d.act({ type: 'roll', by: 'a' })).toBe(false);
    host(d, { kind: 'resume' });
    expect(d.act({ type: 'roll', by: 'a' })).toBe(true);
  });
});

describe('T6: how often the director steps in (GDD 10 AC-19)', () => {
  const TUNING = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
  /** Player loops and director interventions over `games` AI matches of `n` players. */
  function rate(n: number, games: number): number {
    let loops = 0, director = 0;
    const pack = classicPack();
    for (let seed = 1; seed <= games; seed++) {
      const players = seats(n).map(p => ({ ...p, controller: 'ai' as const }));
      const d = new Director({ pack, players, seed, matchId: `t${seed}` });
      const ai = makeRng(seed + 7919);
      d.start();
      for (let i = 0; i < 20000 && d.phase !== 'over'; i++) d.act(aiAction(d, ai, TUNING)!);
      for (const e of d.log) {
        if (e.type === 'loopStarted' && e.kind === 'turn') loops++;
        if (e.type === 'directorPresence' && e.fired) director++;
      }
    }
    return loops / director;
  }

  it('with 4 AIs over 1000 seeds, about one intervention every 10–17 player loops', () => {
    const every = rate(4, 1000);
    expect(every).toBeGreaterThanOrEqual(10);
    expect(every).toBeLessThanOrEqual(17);
  }, 120_000);

  it('the same with 12 AIs', () => {
    const every = rate(12, 1000);
    expect(every).toBeGreaterThanOrEqual(10);
    expect(every).toBeLessThanOrEqual(17);
  }, 240_000);
});

describe('GDD 10 AC-20: the timeline place of a launch', () => {
  it('with min_lead_loops 0, a launch in_loops 3 is the third loop after the current one', () => {
    const pack = makePack({ length: 60, rules: { min_lead_loops: 0 }, triggers: [rule({ id: 'x', at: 'round_start', round: { from: 2 }, group: 'ev', for_each: 'none', launch: { in_loops: 3 } })], events: { ev: [textEvent('ev', [], 'all')] } });
    const d = new Director({ pack, players: seats(4), seed: 7, rng: scriptedRng(Array(4).fill(die(1))), matchId: 'm1' });
    d.start();
    for (let i = 0; i < 4; i++) d.act({ type: 'roll', by: d.actor!.id });
    const ahead = d.timeline(1, 30).filter(x => x.status !== 'past' && x.status !== 'current' && x.kind !== 'end');
    expect(ahead.findIndex(x => x.group === 'ev') + 1).toBe(3);
  });
});
