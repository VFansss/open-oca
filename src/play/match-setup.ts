// The lobby's settings: one object every option goes into (design/gdd/systems-index.md,
// system 31 and request 7, first cut 2026-12-06). Plain data and pure functions, so the
// lobby screen only draws it and the tests check it without a page.

import type { AiLevel, PlayerSetup } from '../game/director';
import { parseClock, type ClockSetting } from '../game/pack';
import { parseLook, type SeatLook } from './seat-look';

/** The lobby's "Random" theme (GDD 31 rule 8), its default: each match wears one of the Ruleset's. No theme's id looks like it. */
export const RANDOM_THEME = '*';

/** What sits on a seat: a human here, an AI, a human on another device (GDD 6), or nobody. */
export type SeatKind = 'human' | 'ai' | 'online' | 'empty';

/** One seat of the lobby. */
export interface SeatSetup {
  readonly kind: SeatKind;
  readonly name: string;
  /** True when a player typed the name; else it is its character's (GDD 31 rule 3b, `settleNames`). */
  readonly named?: boolean;
  readonly aiLevel: AiLevel;
  /** For an `online` seat: the id of the room's guest who has it (GDD 6 rule 4b). */
  readonly guest?: string;
  /** Its colour and figure (GDD 31 rule 6b, seat-look.ts); absent, the seat's default. */
  readonly look?: SeatLook;
}

/**
 * How fast this screen plays the turns of the others (presentation-pacing rule 5, decision of
 * 2026-12-25): off shows everything, turbo leaves their cards out, hyper (Turbo 2) shows only
 * their moves. A human's own turn is the same at every speed.
 */
export type Speed = 'off' | 'turbo' | 'hyper';

/** The speeds the turbo button cycles through, in order. */
export const SPEEDS: readonly Speed[] = ['off', 'turbo', 'hyper'];

/**
 * GDD 19 rules 3–4: the clock a match keeps. The Ruleset's when it fixes one (the lobby only
 * shows it), else the lobby's choice; null follows the interface's sun and moon.
 */
export function matchClock(s: MatchSetup, fixed: ClockSetting | null): ClockSetting | null {
  return fixed ?? s.clock;
}

/** The next speed of the turbo button: off → turbo → hyper → off. */
export function nextSpeed(s: Speed): Speed {
  return SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length];
}

/** Everything the lobby decides before a match. New options are added here. */
export interface MatchSetup {
  readonly seats: readonly SeatSetup[];
  /** Turbo for this screen only: it never changes the match or the other players. */
  readonly turbo: Speed;
  /** The pack theme's id, or `RANDOM_THEME`. */
  readonly theme: string;
  /** The Ruleset's id (GDD 14 rule 28); its Mode comes with it. */
  readonly ruleset: string;
  /**
   * GDD 19 rule 4: the clock the lobby chose, used when the Ruleset fixes none; null follows
   * the interface's sun and moon, as before the clock existed.
   */
  readonly clock: ClockSetting | null;
  /** GDD 14 rule 30: the playlist the lobby plays, or null for a single match. */
  readonly playlist: string | null;
}

/** The seat names and limits the lobby works with (from config.json). */
export interface SetupLimits {
  /** Default names, one per seat: their count is the number of seats. */
  readonly names: readonly string[];
  /** The fewest players a match may start with. */
  readonly minPlayers: number;
  /** The most players, when the Ruleset narrows them (GDD 14 rule 28). */
  readonly maxPlayers?: number;
  /** How many humans, when the Ruleset narrows them (GDD 14 rule 28). */
  readonly humans?: readonly [number, number];
}

/** The starting setup: one human on the first seat, then `aiCount` AIs, the rest empty. */
export function defaultSetup(limits: SetupLimits, aiCount: number, theme: string, ruleset = ''): MatchSetup {
  const ai = Math.max(0, Math.min(limits.names.length - 1, aiCount));
  return {
    seats: limits.names.map((name, i) => ({ kind: i === 0 ? 'human' : i <= ai ? 'ai' : 'empty', name, aiLevel: 'normal' })),
    turbo: 'off',
    theme,
    ruleset,
    clock: null,
    playlist: null,
  };
}

/**
 * The seat `i` switched between a player on this device and the AI (GDD 31 rule 3, decision of
 * 2026-12-20). An empty seat, or a guest's, does not switch: the host frees a guest (`freeGuest`).
 */
export function toggleSeatKind(s: MatchSetup, i: number): MatchSetup {
  const seat = s.seats[i];
  if (seat?.kind !== 'human' && seat?.kind !== 'ai') return s;
  return withSeat(s, i, { ...seat, kind: seat.kind === 'human' ? 'ai' : 'human' });
}

/** The seat `i` emptied (the lobby's ✕); the first seat, the device's own, is never empty, nor is a guest's here. */
export function clearSeat(s: MatchSetup, i: number): MatchSetup {
  const seat = s.seats[i];
  if (i === 0 || (seat?.kind !== 'human' && seat?.kind !== 'ai')) return s;
  return withSeat(s, i, { ...seat, kind: 'empty' });
}

/** The first empty seat, or -1 when every seat is taken. */
export function firstEmptySeat(s: MatchSetup): number {
  return s.seats.findIndex(x => x.kind === 'empty');
}

/** True when the lobby can add a player: a seat is empty and the Ruleset has room for one more (GDD 14 rule 28). */
export function canAddSeat(s: MatchSetup, limits: SetupLimits): boolean {
  return firstEmptySeat(s) >= 0 && s.seats.filter(x => x.kind !== 'empty').length < (limits.maxPlayers ?? Infinity);
}

/** "Add a player": the first empty seat becomes an AI, with its lobby name, level and look (the pill makes it local). */
export function addSeat(s: MatchSetup, limits: SetupLimits): MatchSetup {
  if (!canAddSeat(s, limits)) return s;
  const i = firstEmptySeat(s);
  return withSeat(s, i, { ...s.seats[i], kind: 'ai' });
}

/**
 * The room's guest `guest`, named `name`, on seat `i` (GDD 6 rule 4b): a seat it had before
 * is freed, unless `keep` says it is in the match on the table.
 */
export function seatGuest(s: MatchSetup, limits: SetupLimits, i: number, guest: string, name: string, keep: (i: number) => boolean = () => false): MatchSetup {
  const freed = { ...s, seats: s.seats.map((x, k) => x.guest === guest && !keep(k) ? emptySeat(limits, k, x) : x) };
  return withSeat(freed, i, { kind: 'online', name, aiLevel: s.seats[i].aiLevel, guest, look: s.seats[i].look });
}

/** The seats of `guest` empty again, with their lobby names, except those `keep` says are in the match. */
export function freeGuest(s: MatchSetup, limits: SetupLimits, guest: string, keep: (i: number) => boolean = () => false): MatchSetup {
  return { ...s, seats: s.seats.map((x, k) => x.guest === guest && !keep(k) ? emptySeat(limits, k, x) : x) };
}

function emptySeat(limits: SetupLimits, i: number, x: SeatSetup): SeatSetup {
  return { kind: 'empty', name: limits.names[i], aiLevel: x.aiLevel, look: x.look };
}

/**
 * The setup of a ghost challenge (GDD 33 rule 1): the first seat alone, a player's. The others
 * are only put aside: the next match of another Ruleset has them again.
 */
export function soloSetup(s: MatchSetup): MatchSetup {
  return { ...s, seats: s.seats.map(({ guest: _guest, ...x }, i) => ({ ...x, kind: i === 0 ? 'human' as const : 'empty' as const })) };
}

/** The setup with every online seat empty: a local lobby's (GDD 31 rule 1b). */
export function withoutOnline(s: MatchSetup): MatchSetup {
  return { ...s, seats: s.seats.map(({ guest: _guest, ...x }) => x.kind === 'online' ? { ...x, kind: 'empty' as const } : x) };
}

/** The seat `i` with a new name; a blank name falls back to the default one, its character's. */
export function renameSeat(s: MatchSetup, limits: SetupLimits, i: number, name: string): MatchSetup {
  const clean = name.trim().slice(0, NAME_CHARS);
  const { named: _named, ...seat } = s.seats[i];
  return withSeat(s, i, { ...seat, name: clean || limits.names[i], ...(clean && i > 0 ? { named: true } : {}) });
}

/** The most characters a seat's name has. */
const NAME_CHARS = 16;

/** A character's name as a seat's: whole words up to `NAME_CHARS`, or its first characters. */
function seatName(character: string): string {
  const name = character.trim();
  if (name.length <= NAME_CHARS) return name;
  const words = name.slice(0, NAME_CHARS + 1).lastIndexOf(' ');
  return name.slice(0, words > 0 ? words : NAME_CHARS).trim();
}

/**
 * GDD 31 rule 3b: every AI and every other player on this device has its character's name, until
 * somebody types one. The first seat is the player's own, a guest's seat has the guest's name.
 * `characterOf` names the figure seat `i` wears: call it after `settleLooks`.
 */
export function settleNames(s: MatchSetup, characterOf: (i: number) => string): MatchSetup {
  const seats = s.seats.map((x, i): SeatSetup => {
    if (i === 0 || x.named || (x.kind !== 'ai' && x.kind !== 'human')) return x;
    const name = seatName(characterOf(i));
    return name === '' || name === x.name ? x : { ...x, name };
  });
  return seats.every((x, i) => x === s.seats[i]) ? s : { ...s, seats };
}

/** The theme a match on "Random" wears: one of `ids`, not `last` when there is another; `random` gives 0–1. */
export function pickTheme(ids: readonly string[], last: string, random: () => number): string {
  const others = ids.filter(id => id !== last);
  const from = others.length > 0 ? others : ids;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))] ?? last;
}

/** The seat `i` with a new AI level. */
export function setAiLevel(s: MatchSetup, i: number, aiLevel: AiLevel): MatchSetup {
  return withSeat(s, i, { ...s.seats[i], aiLevel });
}

/** True when the setup can start: players within the limits, and at least one human (within the Ruleset's, when it has some). */
export function canStart(s: MatchSetup, limits: SetupLimits): boolean {
  const taken = s.seats.filter(x => x.kind !== 'empty');
  // A guest online is a human player (GDD 6): the Ruleset's human limits count it.
  const humans = taken.filter(x => x.kind === 'human' || x.kind === 'online').length;
  const [hMin, hMax] = limits.humans ?? [1, Infinity];
  return taken.length >= limits.minPlayers && taken.length <= (limits.maxPlayers ?? Infinity) && humans >= Math.max(1, hMin) && humans <= hMax;
}

/**
 * The players the director gets, with the seat index each came from (for its colour
 * and pawn). Ids are `p` + seat index, so a seat keeps its id whatever is empty.
 */
export function playersOf(s: MatchSetup): Array<PlayerSetup & { readonly seat: number }> {
  return s.seats.flatMap((x, i) => x.kind === 'empty' ? [] : [{
    id: `p${i}`, name: x.name, controller: x.kind === 'ai' ? 'ai' : 'human', aiLevel: x.aiLevel, seat: i,
  }]);
}

/** True when a seat is played from another device: the match is hosted online (GDD 6). */
export function isOnline(s: MatchSetup): boolean {
  return s.seats.some(x => x.kind === 'online');
}

/** The ids `playersOf` gives the online seats. */
export function onlineIds(s: MatchSetup): string[] {
  return s.seats.flatMap((x, i) => x.kind === 'online' ? [`p${i}`] : []);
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

const KINDS: readonly SeatKind[] = ['human', 'ai', 'online', 'empty'];
const LEVELS: readonly AiLevel[] = ['easy', 'normal', 'hard'];

/**
 * The pack's themes in lobby order: the one named like the pack first, as its default,
 * then the others by id (GDD 32, rule 1).
 */
export function themeOrder(ids: Iterable<string>, packId: string): string[] {
  const sorted = [...ids].sort();
  return sorted.includes(packId) ? [packId, ...sorted.filter(id => id !== packId)] : sorted;
}

/** The version of the lobby saved in the settings; one without it is from before 2026-12-25. */
export const LOBBY_VERSION = 2;
/** The seats' names and the day-and-night cycle the lobby gave by itself before version 2. */
const OLD_NAMES: readonly string[] = ['Bruna', 'Ottavio', 'Gemma', 'Lapo', 'Nives'];
const OLD_CYCLE = { type: 'cycle', from: '08:00', minutes: 24 } as const;

/**
 * A lobby saved before version 2, as version 2 says it: what was the default of then takes the
 * default of now (the theme, which nobody could tell apart from a choice; the cycle's minutes,
 * now `cycle`'s; the seats' names), what a player typed or chose stays.
 */
export function upgradeLobby(saved: unknown, cycle: ClockSetting): unknown {
  if (typeof saved !== 'object' || saved === null || (saved as { v?: unknown }).v === LOBBY_VERSION) return saved;
  const s = saved as { seats?: unknown; clock?: unknown };
  const clock = parseClock(s.clock);
  const wasDefault = clock?.type === 'cycle' && clock.from === OLD_CYCLE.from && clock.minutes === OLD_CYCLE.minutes;
  const seats = Array.isArray(s.seats) ? s.seats.map((x: unknown) => {
    const name = typeof x === 'object' && x !== null ? (x as { name?: unknown }).name : undefined;
    return typeof name === 'string' && name.trim() !== '' && !OLD_NAMES.includes(name) ? { ...(x as object), named: true } : x;
  }) : s.seats;
  return { ...s, seats, theme: RANDOM_THEME, clock: wasDefault ? cycle : s.clock, v: LOBBY_VERSION };
}

/**
 * The lobby saved in the settings (design/gdd/settings.md, Edge Cases), checked seat by
 * seat against `base`: extra seats are dropped, missing ones and wrong fields take the
 * base's, the first seat is never empty, a theme the pack lacks becomes the base's, and a
 * Ruleset it lacks its first (`rulesets` lists the default first).
 */
export function restoreSetup(saved: unknown, base: MatchSetup, limits: SetupLimits, themes: readonly string[], rulesets: readonly string[] = [base.ruleset], playlists: readonly string[] = []): MatchSetup {
  if (typeof saved !== 'object' || saved === null) return base;
  const s = saved as { seats?: unknown; theme?: unknown; ruleset?: unknown; clock?: unknown; playlist?: unknown };
  const list = Array.isArray(s.seats) ? s.seats : [];
  const seats = base.seats.map((def, i): SeatSetup => {
    const x = list[i] as Partial<Record<keyof SeatSetup, unknown>> | undefined;
    if (typeof x !== 'object' || x === null) return def;
    let kind = KINDS.includes(x.kind as SeatKind) ? x.kind as SeatKind : def.kind;
    if (i === 0 && (kind === 'empty' || kind === 'online')) kind = 'human';
    // A guest's seat is not kept: the guest belonged to a room that is gone (GDD 6 rule 4b).
    if (kind === 'online') kind = 'empty';
    const name = typeof x.name === 'string' ? x.name.trim().slice(0, NAME_CHARS) : '';
    const aiLevel = LEVELS.includes(x.aiLevel as AiLevel) ? x.aiLevel as AiLevel : def.aiLevel;
    const look = parseLook(x.look); // checked against the pack by settleLooks (GDD 31 rule 6b)
    return { kind, name: name || limits.names[i], aiLevel, ...(x.named === true && name && i > 0 ? { named: true } : {}), ...(look ? { look } : {}) };
  });
  const theme = typeof s.theme === 'string' && (themes.includes(s.theme) || s.theme === RANDOM_THEME) ? s.theme : base.theme;
  // GDD 14, Edge Cases: a Ruleset the pack no longer has falls back to the default one.
  const ruleset = typeof s.ruleset === 'string' && rulesets.includes(s.ruleset) ? s.ruleset : (rulesets[0] ?? base.ruleset);
  const clock = parseClock(s.clock);
  // A playlist the pack no longer has is dropped: a single match.
  const playlist = typeof s.playlist === 'string' && playlists.includes(s.playlist) ? s.playlist : null;
  return { ...base, seats, theme, ruleset, clock, playlist };
}

function withSeat(s: MatchSetup, i: number, seat: SeatSetup): MatchSetup {
  return { ...s, seats: s.seats.map((x, k) => (k === i ? seat : x)) };
}
