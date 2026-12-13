// The lobby's "Ora del giorno" (design/gdd/lighting-time-of-day.md, GDD 19 rules 3–5): the
// Ruleset's clock shown as text when it fixes one, else a kind chooser with its hours and
// real minutes. Draws and reads the controls only; the setup is the caller's.

import type { ClockSetting } from '../game/pack';
import type { Translator } from '../game/i18n';
import type { Tunable } from '../config';
import { html, type SafeHtml } from './safe-html';

/** The kinds the chooser offers: `ui` is no clock, the interface's sun and moon. */
export type ClockKind = 'ui' | ClockSetting['type'];
const KINDS: readonly ClockKind[] = ['ui', 'fixed', 'span', 'cycle'];

/** What the lobby shows of the clock. */
export interface ClockView {
  /** The Ruleset's clock (shown, not chosen), or null when the lobby chooses. */
  readonly fixed: ClockSetting | null;
  /** The lobby's choice, null for the interface's. */
  readonly chosen: ClockSetting | null;
  /** The real minutes a span or a cycle may take. */
  readonly minutes: Tunable;
}

/** A clock in words: "Always 21:00", "17:00 → 22:00 in 20 min", "From 08:00, 24 h in 24 min". */
export function describeClock(c: ClockSetting | null, t: Translator['t']): string {
  if (c === null) return t('clock_ui');
  if (c.type === 'fixed') return t('clock_fixed_desc', { at: c.at });
  if (c.type === 'span') return t('clock_span_desc', { from: c.from, to: c.to, minutes: c.minutes });
  return t('clock_cycle_desc', { from: c.from, minutes: c.minutes });
}

/** The lobby rows of the clock. */
export function clockRows(v: ClockView, t: Translator['t']): SafeHtml {
  if (v.fixed) return html`<p class="row clockrow"><span>${t('lobby_clock')}</span><b class="clockfixed">${describeClock(v.fixed, t)}</b></p>`;
  const kind: ClockKind = v.chosen?.type ?? 'ui';
  const c = v.chosen;
  const time = (cls: string, label: string, value: string) =>
    html`<label class="clockfield"><span>${label}</span><input type="time" class="${cls}" value="${value}" step="60" required></label>`;
  const mins = (value: number) =>
    html`<label class="clockfield"><span>${t('clock_minutes')}</span><input type="number" class="clock-minutes" value="${value}" min="${v.minutes.min}" max="${v.minutes.max}" step="${v.minutes.step}" inputmode="numeric"></label>`;
  const fields = !c ? ''
    : c.type === 'fixed' ? time('clock-at', t('clock_at'), c.at)
    : c.type === 'span' ? html`${time('clock-from', t('clock_from'), c.from)}${time('clock-to', t('clock_to'), c.to)}${mins(c.minutes)}`
    : html`${time('clock-from', t('clock_from'), c.from)}${mins(c.minutes)}`;
  return html`<label class="row clockrow"><span>${t('lobby_clock')}</span><select class="clockkind">${KINDS.map(k => html`<option value="${k}"${k === kind ? ' selected' : ''}>${t(`clock_${k}`)}</option>`)}</select></label>
    ${c ? html`<div class="row clockfields">${fields}</div>` : ''}`;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Wires the rows: a new kind asks for its starting clock (`onKind`); a changed field gives
 * the edited clock (`onClock`), or nothing when a field is left wrong (the old value stays).
 */
export function wireClock(root: HTMLElement, v: ClockView, onKind: (k: ClockKind) => void, onClock: (c: ClockSetting) => void): void {
  root.querySelector<HTMLSelectElement>('.clockkind')?.addEventListener('change', e => onKind((e.target as HTMLSelectElement).value as ClockKind));
  const c = v.chosen;
  if (!c) return;
  const read = (cls: string, old: string): string => {
    const x = root.querySelector<HTMLInputElement>(`.${cls}`)?.value ?? old;
    return HHMM.test(x) ? x : old;
  };
  const minutes = (old: number): number => {
    const x = Number(root.querySelector<HTMLInputElement>('.clock-minutes')?.value);
    return Number.isFinite(x) ? Math.min(v.minutes.max, Math.max(v.minutes.min, Math.round(x))) : old;
  };
  const changed = (): void => {
    if (c.type === 'fixed') onClock({ type: 'fixed', at: read('clock-at', c.at) });
    else if (c.type === 'span') onClock({ type: 'span', from: read('clock-from', c.from), to: read('clock-to', c.to), minutes: minutes(c.minutes) });
    else onClock({ type: 'cycle', from: read('clock-from', c.from), minutes: minutes(c.minutes) });
  };
  root.querySelectorAll<HTMLInputElement>('.clockfields input').forEach(i => i.addEventListener('change', changed));
}
