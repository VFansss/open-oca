// The match's clock on screen (design/gdd/lighting-time-of-day.md, GDD 19). Pure: no
// DOM, no three.js, no wall clock; the caller passes real seconds in. The director
// never reads a time: whoever holds the clock (ADR-0008 decision 6) turns this clock's
// hour into `time` commands, and every page draws the light from it.

import type { ClockSetting } from '../game/pack';

/** Minutes in a day. */
export const DAY_MINUTES = 1440;

/** The periods of the day and the night curve (data/config.json, `time_of_day`). */
export interface TimeOfDayTuning {
  /** Each period from its start minute, in order; the last one runs past midnight to the first. */
  readonly periods: readonly { readonly from: number; readonly id: string }[];
  /** How dark the scene is (0 day, 1 night) at each minute, in order from 0 to 1440; linear between. */
  readonly night: readonly (readonly [number, number])[];
  /** The holder says the hour at least this often while the clock moves (real seconds), so guests stay close. */
  readonly syncSeconds: number;
}

/** `HH:MM` as minutes from midnight; `24:00` is 1440 (the end of a curve). */
export function toMinute(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Minutes from midnight as `HH:MM`, rounded down to the minute. */
export function formatMinute(minute: number): string {
  const m = ((Math.floor(minute) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const wrap = (m: number): number => ((m % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;

/** F1: a span's length in game minutes, from `from` forward to `to` (past midnight when `to` is earlier). */
export function spanMinutes(s: Extract<ClockSetting, { type: 'span' }>): number {
  return wrap(toMinute(s.to) - toMinute(s.from));
}

/**
 * F1–F3: the hour after `seconds` real seconds of match, in minutes from midnight (0 ≤ m < 1440).
 * fixed: `at`. span: from `from` to `to` in `minutes` real minutes, then `to`. cycle: 24 hours
 * every `minutes` real minutes, from `from`.
 */
export function minuteAt(s: ClockSetting, seconds: number): number {
  const t = Math.max(0, seconds);
  if (s.type === 'fixed') return toMinute(s.at);
  if (s.type === 'span') {
    const len = spanMinutes(s);
    const k = s.minutes <= 0 ? 1 : Math.min(1, t / (s.minutes * 60));
    return wrap(toMinute(s.from) + len * k);
  }
  return wrap(toMinute(s.from) + (t / (s.minutes * 60)) * DAY_MINUTES);
}

/** The inverse of `minuteAt`: the real seconds of match at which the clock shows `minute` (the first time). */
export function secondsAt(s: ClockSetting, minute: number): number {
  if (s.type === 'fixed') return 0;
  const ahead = wrap(minute - toMinute(s.from));
  if (s.type === 'span') {
    const len = spanMinutes(s);
    if (len === 0 || s.minutes <= 0) return 0;
    return (Math.min(ahead, len) / len) * s.minutes * 60;
  }
  return (ahead / DAY_MINUTES) * s.minutes * 60;
}

/** Whether the clock still moves after `seconds`: never for fixed, until the end for a span, always for a cycle. */
export function moving(s: ClockSetting, seconds: number): boolean {
  if (s.type === 'fixed') return false;
  if (s.type === 'span') return s.minutes > 0 && spanMinutes(s) > 0 && seconds < s.minutes * 60;
  return true;
}

/** F4: the period at a minute: the last whose start is not after it; before the first, the last (past midnight). */
export function periodOf(minute: number, periods: TimeOfDayTuning['periods']): string {
  let found = periods[periods.length - 1]?.id ?? 'day';
  for (const p of periods) if (p.from <= minute) found = p.id;
  return found;
}

/** F5: how dark the scene is at a minute, linear between the curve's points (0 day, 1 night). */
export function nightAt(minute: number, curve: TimeOfDayTuning['night']): number {
  if (curve.length === 0) return 0;
  const m = wrap(minute);
  for (let i = 1; i < curve.length; i++) {
    const [m0, v0] = curve[i - 1], [m1, v1] = curve[i];
    if (m <= m1) return m1 === m0 ? v1 : v0 + ((v1 - v0) * (m - m0)) / (m1 - m0);
  }
  return curve[curve.length - 1][1];
}

/** A `time` command's content (GDD 19 rule 7): the whole minute and its period. */
export interface ClockTick { readonly minute: number; readonly period: string }

/**
 * One page's view of the match clock. The holder calls `advance` and sends what it returns as
 * a `time` command; a guest calls `advance` too, and `sync` on each `timeOfDay` entry it is
 * shown, so its light follows the host's hour without a wall clock (GDD 19 rule 8).
 */
export class MatchClock {
  private seconds = 0;
  private sent: ClockTick;
  private sinceSent = 0;

  constructor(readonly setting: ClockSetting, private readonly tuning: TimeOfDayTuning) {
    this.sent = this.tick();
  }

  /** The hour now, in minutes from midnight (fractional). */
  get minute(): number { return minuteAt(this.setting, this.seconds); }

  /** The period now. */
  get period(): string { return periodOf(this.minute, this.tuning.periods); }

  /** How dark the scene is now (0–1). */
  get night(): number { return nightAt(this.minute, this.tuning.night); }

  /** The hour and period the match starts with: the director's `timeOfDay` option. */
  get first(): ClockTick { return this.tick(); }

  /**
   * Moves the clock by `dt` real seconds. For the holder: the tick to send, when the period
   * changed or `syncSeconds` passed with a new minute, else null.
   */
  advance(dt: number): ClockTick | null {
    if (!moving(this.setting, this.seconds)) return null;
    this.seconds += Math.max(0, dt);
    this.sinceSent += Math.max(0, dt);
    const now = this.tick();
    const due = now.period !== this.sent.period || (this.sinceSent >= this.tuning.syncSeconds && now.minute !== this.sent.minute)
      || (!moving(this.setting, this.seconds) && now.minute !== this.sent.minute);
    if (!due) return null;
    this.sent = now;
    this.sinceSent = 0;
    return now;
  }

  /** A guest: the host said this hour; the clock goes on from there. */
  sync(minute: number): void {
    // A cycle comes round again: take the time of that hour nearest to now, never a day back.
    const base = secondsAt(this.setting, minute);
    if (this.setting.type === 'cycle') {
      const day = this.setting.minutes * 60;
      const turns = Math.round((this.seconds - base) / day);
      this.seconds = base + Math.max(0, turns) * day;
    } else this.seconds = base;
  }

  private tick(): ClockTick {
    const minute = Math.floor(this.minute);
    return { minute, period: periodOf(minute, this.tuning.periods) };
  }
}
