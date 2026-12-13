// design/gdd/lighting-time-of-day.md (GDD 19): Formulas F1–F5 and the holder's ticks (rule 7).
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { TIMES_OF_DAY, parseClock, type ClockSetting } from '../../../src/game/pack';
import { MatchClock, formatMinute, minuteAt, nightAt, periodOf, secondsAt, toMinute, type TimeOfDayTuning } from '../../../src/play/clock';

const TUNING: TimeOfDayTuning = {
  periods: [{ from: 330, id: 'dawn' }, { from: 450, id: 'day' }, { from: 1110, id: 'dusk' }, { from: 1230, id: 'night' }],
  night: [[0, 1], [330, 1], [450, 0], [1110, 0], [1230, 1], [1440, 1]],
  syncSeconds: 20,
};
const FIXED: ClockSetting = { type: 'fixed', at: '21:00' };
const SPAN: ClockSetting = { type: 'span', from: '17:00', to: '22:00', minutes: 10 };
const NIGHT_SPAN: ClockSetting = { type: 'span', from: '22:00', to: '02:00', minutes: 4 };
const CYCLE: ClockSetting = { type: 'cycle', from: '08:00', minutes: 24 };

describe('the clock formulas (GDD 19)', () => {
  it('HH:MM both ways', () => {
    expect(toMinute('00:00')).toBe(0);
    expect(toMinute('21:30')).toBe(1290);
    expect(toMinute('24:00')).toBe(1440);
    expect(formatMinute(1290.9)).toBe('21:30');
    expect(formatMinute(1440)).toBe('00:00');
    expect(formatMinute(-1)).toBe('23:59');
  });

  it('F1 fixed: the same hour at any second', () => {
    expect([0, 60, 99999].map(s => minuteAt(FIXED, s))).toEqual([1260, 1260, 1260]);
  });

  it('F2 span: 300 game minutes in 600 real seconds, then it stays at the end', () => {
    expect(minuteAt(SPAN, 0)).toBe(1020);
    expect(minuteAt(SPAN, 300)).toBe(1170); // half way: 19:30
    expect(minuteAt(SPAN, 600)).toBe(1320);
    expect(minuteAt(SPAN, 6000)).toBe(1320);
  });

  it('F2 span past midnight: 22:00 → 02:00 goes through 00:00', () => {
    expect(minuteAt(NIGHT_SPAN, 120)).toBe(0); // half of 4 real minutes = 2 of 4 game hours
    expect(minuteAt(NIGHT_SPAN, 240)).toBe(120);
  });

  it('F3 cycle: 24 hours in 24 real minutes is one game minute a second, and comes round again', () => {
    expect(minuteAt(CYCLE, 0)).toBe(480);
    expect(minuteAt(CYCLE, 60)).toBe(540);
    expect(minuteAt(CYCLE, 24 * 60)).toBe(480);
    expect(minuteAt(CYCLE, 16 * 60)).toBe(0);
  });

  it('secondsAt is the inverse of minuteAt for a span and a cycle', () => {
    for (const s of [0, 150, 300, 599]) expect(secondsAt(SPAN, minuteAt(SPAN, s))).toBeCloseTo(s, 6);
    for (const s of [0, 100, 1000]) expect(secondsAt(CYCLE, minuteAt(CYCLE, s))).toBeCloseTo(s, 6);
  });

  it('F4 periods: each from its start; before the first one it is still night', () => {
    expect(periodOf(0, TUNING.periods)).toBe('night');
    expect(periodOf(329, TUNING.periods)).toBe('night');
    expect(periodOf(330, TUNING.periods)).toBe('dawn');
    expect(periodOf(720, TUNING.periods)).toBe('day');
    expect(periodOf(1200, TUNING.periods)).toBe('dusk');
    expect(periodOf(1439, TUNING.periods)).toBe('night');
  });

  it('F5 night curve: 1 at midnight, 0 at noon, linear in dawn and dusk', () => {
    expect(nightAt(0, TUNING.night)).toBe(1);
    expect(nightAt(720, TUNING.night)).toBe(0);
    expect(nightAt(390, TUNING.night)).toBeCloseTo(0.5);
    expect(nightAt(1170, TUNING.night)).toBeCloseTo(0.5);
  });
});

describe('the holder\'s ticks (GDD 19 rule 7)', () => {
  it('a fixed clock never ticks', () => {
    const c = new MatchClock(FIXED, TUNING);
    expect(c.first).toEqual({ minute: 1260, period: 'night' });
    expect(c.advance(1000)).toBeNull();
  });

  it('a span ticks on each period change, every syncSeconds, and once at its end; then never', () => {
    const c = new MatchClock(SPAN, TUNING);
    expect(c.first).toEqual({ minute: 1020, period: 'day' });
    const ticks = [];
    for (let s = 0; s < 700; s++) { const t = c.advance(1); if (t) ticks.push(t); }
    // 1 game minute = 2 real seconds: dusk at 18:30 = 180 s, night at 20:30 = 420 s, the end at 600 s.
    expect(ticks.filter(t => t.period !== 'day' || t.minute < 1110).map(t => t.period)).toContain('dusk');
    expect(ticks.find(t => t.period === 'dusk')).toEqual({ minute: 1110, period: 'dusk' });
    expect(ticks.find(t => t.period === 'night')).toEqual({ minute: 1230, period: 'night' });
    expect(ticks[ticks.length - 1]).toEqual({ minute: 1320, period: 'night' });
    // Every gap between ticks is at most syncSeconds of real time (20 s = 10 game minutes).
    const minutes = [1020, ...ticks.map(t => t.minute)];
    for (let i = 1; i < minutes.length; i++) expect(minutes[i] - minutes[i - 1]).toBeLessThanOrEqual(10);
    expect(c.advance(100)).toBeNull();
  });

  it('a guest syncs on the host\'s hour and goes on from there, never a day back on a cycle', () => {
    const g = new MatchClock(CYCLE, TUNING);
    g.advance(30);
    g.sync(540); // the host says 09:00 = 60 s
    expect(g.minute).toBeCloseTo(540);
    g.advance(10);
    expect(g.minute).toBeCloseTo(550);
    g.advance(24 * 60); // one full day later
    g.sync(560);
    expect(g.minute).toBeCloseTo(560);
    g.advance(1);
    expect(g.minute).toBeCloseTo(561);
  });
});

describe('the time-of-day data (data/config.json)', () => {
  it('names only the periods the engine knows, in order, and a curve from 00:00 to 24:00', () => {
    const t = config.timeOfDay;
    for (const p of t.periods) expect(TIMES_OF_DAY).toContain(p.id);
    expect(t.periods.map(p => p.from)).toEqual([...t.periods.map(p => p.from)].sort((a, b) => a - b));
    expect(t.night[0][0]).toBe(0);
    expect(t.night[t.night.length - 1][0]).toBe(1440);
    for (const [, v] of t.night) expect(v).toBeGreaterThanOrEqual(0);
  });

  it('the lobby\'s starting clocks are valid settings of their kind', () => {
    const l = config.timeOfDay.lobby;
    expect(parseClock(l.fixed)?.type).toBe('fixed');
    expect(parseClock(l.span)?.type).toBe('span');
    expect(parseClock(l.cycle)?.type).toBe('cycle');
  });
});
