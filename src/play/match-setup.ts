// The lobby's settings: one object every option goes into (design/gdd/systems-index.md,
// system 31 and request 7, first cut 2026-12-06). Plain data and pure functions, so the
// lobby screen only draws it and the tests check it without a page.

import type { AiLevel, PlayerSetup } from '../game/director';

/** What sits on a seat. */
export type SeatKind = 'human' | 'ai' | 'empty';

/** One seat of the lobby. */
export interface SeatSetup {
  readonly kind: SeatKind;
  readonly name: string;
  readonly aiLevel: AiLevel;
}

/** Everything the lobby decides before a match. New options are added here. */
export interface MatchSetup {
  readonly seats: readonly SeatSetup[];
  /** Turbo for this screen only: it never changes the match or the other players. */
  readonly turbo: boolean;
  /** The pack theme's id. */
  readonly theme: string;
}

/** The seat names and limits the lobby works with (from config.json). */
export interface SetupLimits {
  /** Default names, one per seat: their count is the number of seats. */
  readonly names: readonly string[];
  /** The fewest players a match may start with. */
  readonly minPlayers: number;
}

/** The kinds a seat cycles through when its button is pressed. The first seat is never empty. */
const CYCLE: readonly SeatKind[] = ['human', 'ai', 'empty'];

/** The starting setup: one human on the first seat, then `aiCount` AIs, the rest empty. */
export function defaultSetup(limits: SetupLimits, aiCount: number, theme: string): MatchSetup {
  const ai = Math.max(0, Math.min(limits.names.length - 1, aiCount));
  return {
    seats: limits.names.map((name, i) => ({ kind: i === 0 ? 'human' : i <= ai ? 'ai' : 'empty', name, aiLevel: 'normal' })),
    turbo: false,
    theme,
  };
}

/** The seat `i` with its next kind: human → AI → empty → human; the first seat skips empty. */
export function cycleSeat(s: MatchSetup, i: number): MatchSetup {
  const seat = s.seats[i];
  let next = CYCLE[(CYCLE.indexOf(seat.kind) + 1) % CYCLE.length];
  if (i === 0 && next === 'empty') next = 'human';
  return withSeat(s, i, { ...seat, kind: next });
}

/** The seat `i` with a new name; a blank name falls back to the default one. */
export function renameSeat(s: MatchSetup, limits: SetupLimits, i: number, name: string): MatchSetup {
  const clean = name.trim().slice(0, 16);
  return withSeat(s, i, { ...s.seats[i], name: clean || limits.names[i] });
}

/** The seat `i` with a new AI level. */
export function setAiLevel(s: MatchSetup, i: number, aiLevel: AiLevel): MatchSetup {
  return withSeat(s, i, { ...s.seats[i], aiLevel });
}

/** True when the setup can start: enough players and at least one human. */
export function canStart(s: MatchSetup, limits: SetupLimits): boolean {
  const taken = s.seats.filter(x => x.kind !== 'empty');
  return taken.length >= limits.minPlayers && taken.some(x => x.kind === 'human');
}

/**
 * The players the director gets, with the seat index each came from (for its colour
 * and pawn). Ids are `p` + seat index, so a seat keeps its id whatever is empty.
 */
export function playersOf(s: MatchSetup): Array<PlayerSetup & { readonly seat: number }> {
  return s.seats.flatMap((x, i) => x.kind === 'empty' ? [] : [{
    id: `p${i}`, name: x.name, controller: x.kind, aiLevel: x.aiLevel, seat: i,
  }]);
}

/**
 * The seed of a new match (GDD 31, rule 10): the one a check asks for (`?seed=`), the
 * fixed config seed in a manual check, otherwise a fresh random one, so no two matches
 * play the same dice and events.
 */
export function matchSeed(asked: number | null, manual: boolean, fixed: number, random: () => number): number {
  if (asked !== null) return asked >>> 0;
  return manual ? fixed >>> 0 : random() >>> 0;
}

function withSeat(s: MatchSetup, i: number, seat: SeatSetup): MatchSetup {
  return { ...s, seats: s.seats.map((x, k) => (k === i ? seat : x)) };
}
