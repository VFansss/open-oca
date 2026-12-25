// What a card for nobody in particular did, in numbers (GDD 35 rule 7b): the actor's attribute
// where it went ("Water rises to 5 of 8") with a warning when the team's defeat is near, the
// tiles that changed, the players moved, trapped or freed. Read from the log entries the card's
// loop wrote after its `eventShown`: the director runs ahead of the screen, so when the card
// shows they are already there.

import type { GameEvent } from '../game/director';

/** How near the team is to losing, on a line: nothing, near (`lose_warning_steps`), or one step away. */
export type OutcomeDanger = 'none' | 'near' | 'last' | 'lost';

/** One line under the card's text. */
export interface OutcomeLine {
  readonly text: string;
  readonly danger: OutcomeDanger;
}

/** What the lines need from the match and the language. */
export interface OutcomeContext {
  /** The team's defeat (GDD 35 rule 25): the actor's attribute and the value that loses; null without one. */
  readonly lose: { readonly actor: string; readonly attribute: string; readonly atLeast: number } | null;
  /** The actor whose card this is, or null (the director's card in a pvp Mode). */
  readonly actor: string | null;
  /** The value of the defeat's attribute now, after the card. */
  readonly loseValue: number | null;
  /** From how many steps away the line warns (data/config.json `hud.lose_warning_steps`). */
  readonly warnSteps: number;
  /** An attribute's label, in the player's language. */
  attributeLabel(attribute: string): string;
  /** An attribute's max, or null without one. */
  attributeMax(attribute: string): number | null;
  /** A player's name. */
  name(playerId: string): string;
  t(key: string, params?: Record<string, string | number>): string;
}

/** The most lines a card shows: more would not fit a phone. */
export const MAX_OUTCOME_LINES = 6;

/**
 * The entries of the card shown at `log[at]`: those of its loop after it, up to the loop's end
 * or its next card. Entries of other loops (one launched meanwhile) are not the card's.
 */
export function cardEntries(log: readonly GameEvent[], at: number): GameEvent[] {
  const shown = log[at];
  if (!shown) return [];
  const out: GameEvent[] = [];
  for (let i = at + 1; i < log.length; i++) {
    const e = log[i];
    if (e.loopId !== shown.loopId) continue;
    if (e.type === 'loopEnded' || e.type === 'eventShown') break;
    out.push(e);
  }
  return out;
}

/** The lines of a card's outcome, from its entries (`cardEntries`). Empty when nothing changed that it can say. */
export function cardOutcome(entries: readonly GameEvent[], ctx: OutcomeContext): OutcomeLine[] {
  const lines: OutcomeLine[] = [];
  const t = ctx.t;
  const danger = (value: number): OutcomeDanger => {
    if (!ctx.lose) return 'none';
    const left = ctx.lose.atLeast - value;
    return left <= 0 ? 'lost' : left === 1 ? 'last' : left <= ctx.warnSteps ? 'near' : 'none';
  };
  const withDanger = (text: string, d: OutcomeDanger): OutcomeLine =>
    ({ text: d === 'none' ? text : t('card_outcome_danger', { line: text, warning: t(`card_outcome_${d}`) }), danger: d });
  let loseShown = false;
  for (const e of entries) {
    if (e.type !== 'attribute' || !e.entity.startsWith('actor:') || e.applied === 0) continue;
    const actor = e.entity.slice('actor:'.length);
    const isLose = ctx.lose !== null && ctx.lose.actor === actor && ctx.lose.attribute === e.attribute;
    const max = isLose ? ctx.lose!.atLeast : ctx.attributeMax(e.attribute);
    const params = { attribute: ctx.attributeLabel(e.attribute), value: e.value, max: max ?? '' };
    const key = `card_outcome_${e.applied > 0 ? 'up' : 'down'}${max === null ? '_plain' : ''}`;
    lines.push(isLose ? withDanger(t(key, params), danger(e.value)) : { text: t(key, params), danger: 'none' });
    if (isLose) loseShown = true;
  }
  // The defeat's actor played a card that left the water where it was: where it stands, as a reminder.
  if (!loseShown && ctx.lose && ctx.actor === ctx.lose.actor && ctx.loseValue !== null) {
    const params = { attribute: ctx.attributeLabel(ctx.lose.attribute), value: ctx.loseValue, max: ctx.lose.atLeast };
    lines.push(withDanger(t('card_outcome_still', params), danger(ctx.loseValue)));
  }
  // Each tile once, in its last state on this card.
  const tiles = new Map<number, string>();
  for (const e of entries) if (e.type === 'tileState') { tiles.delete(e.tile); tiles.set(e.tile, e.state); }
  for (const state of ['at_risk', 'gone', 'ok']) {
    const list = [...tiles].filter(([, s]) => s === state).map(([i]) => i).sort((a, b) => a - b);
    if (list.length) lines.push({ text: t(`card_outcome_tiles_${state}`, { n: list.length, tiles: list.join(', ') }), danger: 'none' });
  }
  // Each player's whole move on this card: from where it started to where it ended.
  const moves = new Map<string, { from: number; to: number }>();
  for (const e of entries) {
    if (e.type !== 'moved') continue;
    const m = moves.get(e.playerId);
    moves.set(e.playerId, { from: m?.from ?? e.from, to: e.to });
  }
  for (const [id, m] of moves) {
    if (m.from === m.to) continue;
    lines.push({ text: t(m.to < m.from ? 'card_outcome_back' : 'card_outcome_ahead', { name: ctx.name(id), from: m.from, to: m.to }), danger: 'none' });
  }
  for (const e of entries) {
    if (e.type === 'trapped') lines.push({ text: t('card_outcome_trapped', { name: ctx.name(e.playerId), tile: e.index }), danger: 'none' });
    if (e.type === 'released' || e.type === 'trapReleased') lines.push({ text: t('card_outcome_freed', { name: ctx.name(e.playerId) }), danger: 'none' });
  }
  return lines.slice(0, MAX_OUTCOME_LINES);
}
