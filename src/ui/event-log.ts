// The event log (GDD 21 rule 7b, playtest of 2026-12-14): on a wide screen the lines the
// toasts showed go into a panel at the top right, newest first, like a chat log. Pure: no
// DOM. The HUD draws the lines; this module turns a described event into segments (the
// players' names apart, so they can be drawn bold in their colour) and keeps the list.

import type { GameEvent } from '../game/director';
import type { Translator } from '../game/i18n';
import type { Pack } from '../game/pack';
import type { NameOf, ReadText } from './describe';
import { categoryName, questionOf, signed } from './describe';

/** How the log looks: off (the toasts come back), a strong panel, a light one, a faint one. */
export type LogLook = 'off' | 'strong' | 'light' | 'faint';

/** The toggle's order: off → strong → light → faint → off. */
export const LOG_LOOKS: readonly LogLook[] = ['off', 'strong', 'light', 'faint'];

/** The look after this one, as the toggle cycles. */
export function nextLogLook(look: LogLook): LogLook {
  return LOG_LOOKS[(LOG_LOOKS.indexOf(look) + 1) % LOG_LOOKS.length];
}

/** A piece of a line: plain text, a player's name, or a change of an attribute. */
export type Segment =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'player'; readonly id: string; readonly text: string }
  | { readonly kind: 'delta'; readonly value: number; readonly text: string };

/**
 * One line of the log, in its full form and its short one (playtest of 2026-12-15). `sub`
 * lines (an attribute's change) sit under the line that caused them.
 */
export interface LogLine {
  readonly id: number;
  readonly segments: readonly Segment[];
  readonly short: readonly Segment[];
  readonly sub: boolean;
}

const OPEN = '\u0001';
const CLOSE = '\u0002';

/**
 * A `NameOf` that marks each name, for `describe`: the marked line is then split by
 * `segments` into text and names, whatever the language puts around them.
 */
export function markedName(id: string): string {
  return `${OPEN}${id}${CLOSE}`;
}

/** A marked line split into text and players' names; each name is read with `name`. */
export function segments(marked: string, name: NameOf): Segment[] {
  const out: Segment[] = [];
  let rest = marked;
  while (rest.length > 0) {
    const a = rest.indexOf(OPEN);
    const b = a < 0 ? -1 : rest.indexOf(CLOSE, a + 1);
    if (a < 0 || b < 0) { out.push({ kind: 'text', text: rest }); break; }
    if (a > 0) out.push({ kind: 'text', text: rest.slice(0, a) });
    const id = rest.slice(a + 1, b);
    out.push({ kind: 'player', id, text: name(id) });
    rest = rest.slice(b + 1);
  }
  return out;
}

/** The first `+20` or `-20` in the text pieces drawn as a change, good or bad by its sign. */
export function markDelta(parts: readonly Segment[], value: number): Segment[] {
  const needle = signed(value);
  const out: Segment[] = [];
  let done = false;
  for (const p of parts) {
    const at = p.kind === 'text' && !done ? p.text.indexOf(needle) : -1;
    if (at < 0) { out.push(p); continue; }
    const text = (p as { text: string }).text;
    if (at > 0) out.push({ kind: 'text', text: text.slice(0, at) });
    out.push({ kind: 'delta', value, text: needle });
    if (at + needle.length < text.length) out.push({ kind: 'text', text: text.slice(at + needle.length) });
    done = true;
  }
  return out;
}

/** The segments of an event's marked line: an attribute's change gets its delta marked. */
export function logSegments(e: GameEvent, marked: string, name: NameOf): Segment[] {
  const parts = segments(marked, name);
  return e.type === 'attribute' ? markDelta(parts, e.applied) : parts;
}

/**
 * The line of a card drawn, for the log only (the card itself is on screen; the toasts say
 * nothing): "Bruna — Bankruptcy: Coal", with the group's label, so a bankruptcy or a
 * director's event reads in the log; "Santa Claus: Sleigh ride" for a card for everyone.
 * A question reads "Gemma — History: <question>" (GDD 34). Null for any other event, or a card
 * the pack does not have.
 */
export function cardLine(e: GameEvent, name: NameOf, pack: Pack, tr: Translator, read: ReadText, groupLabel: (group: string) => string, short = false): string | null {
  if (e.type !== 'eventShown') return null;
  const k = (key: string): string => short ? `${key}_short` : key;
  for (const [group, list] of pack.events) {
    const ev = list.find(x => x.id === e.eventId);
    if (!ev) continue;
    if (ev.cards) return null; // the same hand every turn: the card played has its line
    const title = read(ev.title);
    return e.targets.length === 1
      ? tr.t(k('log_card'), { name: name(e.targets[0]), group: groupLabel(group), title })
      : tr.t(k('log_card_all'), { group: groupLabel(group), title });
  }
  // A question (GDD 34): "Gemma — History: In which year…", the question asked, in the log.
  const q = questionOf(pack, e.eventId);
  if (q && e.targets.length === 1) {
    return tr.t(k('log_question'), { name: name(e.targets[0]), category: categoryName(pack, q.category, read), text: read(q.text) });
  }
  return null;
}

/** The lines of a match, newest first, at most `max` of them. */
export class EventLog {
  #lines: LogLine[] = [];
  #next = 1;

  /** @param max how many lines are kept (config `hud.log_max_lines`); the oldest go first. */
  constructor(private readonly max: number) {}

  /** The lines, newest first. */
  get lines(): readonly LogLine[] { return this.#lines; }

  /**
   * Adds a line and drops the oldest past the cap; returns where it went. A line goes on top;
   * a `sub` line goes under the top line and the sub lines it already has, so a change reads
   * under the line that caused it. `short` is the line's short form, the full one if not given.
   */
  push(segs: readonly Segment[], sub = false, short: readonly Segment[] = segs): number {
    const line: LogLine = { id: this.#next++, segments: segs, short, sub };
    let at = 0;
    if (sub && this.#lines.length > 0) {
      at = 1;
      while (at < this.#lines.length && this.#lines[at].sub) at++;
    }
    this.#lines.splice(at, 0, line);
    if (this.#lines.length > this.max) this.#lines.length = this.max;
    return at;
  }

  /** Empties the log, at a new match. */
  clear(): void {
    this.#lines = [];
  }
}
