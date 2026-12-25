// Which events of the log leave the card on screen open (design/gdd/presentation-pacing.md,
// GDD 30 rule 6b). Pure: no DOM.

import type { GameEvent } from '../game/director';

/** Log entries that belong to the card on screen. */
const CARD_EVENTS: ReadonlySet<GameEvent['type']> = new Set(['eventDrawn', 'eventShown', 'action', 'chose', 'answered', 'triggerFired', 'launched', 'launchDemoted']);

/**
 * Entries that come from outside the turn, at any moment: the clock's hour (GDD 19 rule 7) and a
 * late player (GDD 1 rule 18). They say nothing about the card, so they never close it: a card
 * closed by the clock left the match still for its whole reading time (playtest of 2026-12-25).
 */
const ASIDE_EVENTS: ReadonlySet<GameEvent['type']> = new Set(['timeOfDay', 'joined']);

/** True when an event of this type closes the card on screen: anything else the turn does. */
export function closesCard(type: GameEvent['type']): boolean {
  return !CARD_EVENTS.has(type) && !ASIDE_EVENTS.has(type);
}
