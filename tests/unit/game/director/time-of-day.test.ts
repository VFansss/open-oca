// design/gdd/lighting-time-of-day.md (GDD 19): the director's side of the clock.
// The hour is a command from whoever holds the clock (rule 7, ADR-0008 decision 6);
// `time_of_day` conditions read the period it set (rule 6); the clock setting is
// sealed in the chain and the record (rule 4).
import { describe, expect, it } from 'vitest';
import { Director, replay, type Action, type GameEvent } from '../../../../src/game/director';
import type { ClockSetting, Pack, TriggerRule } from '../../../../src/game/pack';
import { makeRng } from '../../../../src/game/rng';
import { makePack, seats, textEvent } from '../fixtures';

const rule = (r: Partial<TriggerRule> & Pick<TriggerRule, 'id' | 'at' | 'group'>): TriggerRule => r as TriggerRule;
const time = (d: Director, minute: number, period: string): boolean =>
  d.act({ type: 'command', by: 'clock', command: { kind: 'time', minute, period } } satisfies Action);
const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
/** Plays until round `n` has started: rolls and acks. */
const toRound = (d: Director, n: number): void => {
  for (let i = 0; i < 200 && d.round < n && d.phase !== 'over'; i++) {
    if (d.phase === 'await_roll') d.act({ type: 'roll', by: d.actor!.id });
    else if (d.phase === 'await_ack') d.act({ type: 'ack', by: d.actor!.id });
    else if (d.phase === 'await_choice') d.act({ type: 'choose', by: d.actor!.id, option: 0 });
    else break;
  }
};

const nightPack = (): Pack => makePack({
  length: 200,
  triggers: [rule({ id: 'owls', at: 'round_start', group: 'night', launch: 'now', time_of_day: ['night'] })],
  events: { night: [textEvent('owl', [])] },
});
const SPAN: ClockSetting = { type: 'span', from: '18:00', to: '23:00', minutes: 10 };
const make = (clock?: ClockSetting, timeOfDay = 'day'): Director =>
  new Director({ pack: nightPack(), players: seats(2), seed: 5, rng: makeRng(5), matchId: 'm1', timeOfDay, ...(clock ? { clock } : {}) });

describe('the time of day in the director (GDD 19)', () => {
  it('rule 7: a time command logs the hour and the period, and is accepted in pause too', () => {
    const d = make(SPAN);
    d.start();
    expect(time(d, 1290, 'dusk')).toBe(true);
    d.act({ type: 'command', by: 'host', command: { kind: 'pause' } });
    expect(time(d, 1300, 'dusk')).toBe(true);
    expect(of(d, 'timeOfDay').map(e => [e.minute, e.period])).toEqual([[1290, 'dusk'], [1300, 'dusk']]);
    expect(d.timePeriod).toBe('dusk');
  });

  it('rule 7: an hour outside the day is refused and logs nothing', () => {
    const d = make();
    d.start();
    const n = d.log.length;
    expect(time(d, 1440, 'night')).toBe(false);
    expect(time(d, -1, 'night')).toBe(false);
    expect(time(d, 12.5, 'night')).toBe(false);
    expect(d.log.length).toBe(n);
  });

  it('rule 6: a time_of_day rule fires only once the period it names has come', () => {
    const d = make(SPAN);
    d.start();
    toRound(d, 2);
    expect(of(d, 'triggerFired')).toEqual([]);
    time(d, 1320, 'night');
    toRound(d, 3);
    expect(of(d, 'triggerFired').map(e => [e.rule, e.round])).toEqual([['owls', 3]]);
  });

  it('rule 4: the clock goes into the record and the chain; a replay reaches the same hash', () => {
    const d = make(SPAN);
    d.start();
    time(d, 1320, 'night');
    toRound(d, 3);
    const rec = d.record('0.1.0');
    expect(rec.config.clock).toEqual(SPAN);
    const r = replay(nightPack(), rec);
    expect(r.hash).toBe(d.hash);
    expect(r.timePeriod).toBe('night');
    // The clock is sealed: another one changes the very first hash.
    expect(make({ type: 'fixed', at: '12:00' }).hash).not.toBe(make(SPAN).hash);
  });

  it('rule 4: a match without a clock hashes as before (no clock key in the config)', () => {
    const d = make(undefined);
    expect(d.record('0.1.0').config).not.toHaveProperty('clock');
  });
});
