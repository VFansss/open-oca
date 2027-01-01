// The messages of a match over the network (design/gdd/network.md, GDD 6;
// docs/architecture/adr-0009-network-p2p-lockstep.md). Plain JSON objects, one per
// data-channel message, checked on arrival: a peer's bytes are never trusted.

import * as z from 'zod/mini';
import type { Action, MatchRecord, RecordedAction } from '../director';

// ADR-0002, Decision 3: Zod runs without generated code (the pack's schema sets it too).
z.config({ jitless: true });

/**
 * The protocol's version: a peer speaking another one is refused (GDD 6, rule 9). Version 2
 * (2026-12-13): guests join the room, not a seat, and take a seat themselves (rule 4b).
 * Version 3 (2026-12-13): the hello's comeback token, the seat's `standIn` (rule 8d).
 * Version 4 (2026-12-14): the room's `setup` (the lobby's choice, rule 4c) and `starting` (the
 * start countdown, rule 5b). Version 5 (2026-12-20): the room's `pack` (rule 3d), each seat's
 * `look`, and the guest's `look` message (GDD 31 rule 6b). Version 6 (2026-12-22): the record's log
 * has `actorPresence` where it had `directorPresence` (GDD 35 rule 32): same messages, but a guest
 * of version 5 would replay another log and fall out of sync, so it is refused up front.
 * Version 7 (2026-12-25): the hand of cards (GDD 36): a guest of version 6 does not know its
 * effects and log entries. The `banned` reason (GDD 28 rule 11, 2026-12-26) came without a new
 * version: a guest of another game version is refused before it could hear of it.
 * Version 8 (2026-12-28): the `hold` effect and its `actorHeld` and `actorMissed` entries (GDD 35 rule 6b).
 */
export const PROTOCOL_VERSION = 8;

/** Why the host turned a guest away, or closed the room. */
export type RefuseReason = 'version' | 'game_version' | 'seat_taken' | 'bad_message' | 'not_your_turn' | 'room_closed' | 'banned';

/** What a guest sends the host. */
export type GuestMessage =
  /**
   * `token`: this browser's secret for this room (rule 8d). A guest who left a seat in play and
   * comes back with the same token sits on it again at once. Never shown to anyone else.
   */
  | { readonly t: 'hello'; readonly v: number; readonly gameVersion: string; readonly name: string; readonly token?: string }
  /** Asks for a seat of the room: a free one, or one whose guest left (rule 4b). */
  | { readonly t: 'sit'; readonly seat: string }
  /** Gives its seat back, before the match. */
  | { readonly t: 'stand' }
  /** Its seat's new colour (index in the theme's list) and/or figure (`pack:<id>` or `arch:<n>`), in the room only. */
  | { readonly t: 'look'; readonly color?: number; readonly figure?: string }
  | { readonly t: 'act'; readonly action: Action }
  | { readonly t: 'bye' };

/** What the host sends a guest. */
export type HostMessage =
  /**
   * The seat the guest plays (null: it watches) and the match so far: its record, to replay
   * (ADR-0001), and the hash it must reach.
   */
  | { readonly t: 'welcome'; readonly v: number; readonly seat: string | null; readonly record: MatchRecord; readonly hash: string }
  /**
   * The room: who this guest is, the seats, the guests without a seat, whether a match is on, the
   * lobby's choice (rule 4c) and the seconds left before the match starts, while it counts down (rule 5b).
   */
  | {
    readonly t: 'room'; readonly you: string; readonly seats: readonly RoomSeat[]; readonly present: readonly RoomGuest[]; readonly inMatch: boolean;
    readonly pack: RoomPack; readonly setup: RoomSetup | null; readonly starting: number | null;
  }
  /** The actions accepted since the last batch, and the chain hash after them. */
  | { readonly t: 'actions'; readonly actions: readonly RecordedAction[]; readonly hash: string }
  | { readonly t: 'refused'; readonly reason: RefuseReason }
  | { readonly t: 'bye'; readonly reason: RefuseReason };

/** A seat of the room, as everyone sees it (GDD 31; GDD 6 rule 4). */
export interface RoomSeat {
  readonly id: string;
  readonly name: string;
  /** `local`: a player on the host's device; `guest`: a guest's; `empty`: free. */
  readonly kind: 'local' | 'ai' | 'guest' | 'empty';
  /** The guest who has the seat, for `guest`. */
  readonly guest: string | null;
  /** True when its guest left: the seat waits for someone to take it back. */
  readonly away: boolean;
  /** The matches its player has won in this room (only for boasting). */
  readonly wins: number;
  /** True when the seat is in the match on the table (and its player was not removed). */
  readonly playing: boolean;
  /** True when its guest left and the host's AI plays it until someone sits on it (rule 8d). */
  readonly standIn: boolean;
  /** Its colour and figure (GDD 31 rule 6b); null for an empty seat. */
  readonly look: RoomLook | null;
  /**
   * True when a guest can take it now: in the room a free seat; mid-match a seat in play its
   * guest left, or a free one while the Ruleset has room for one more player (late join, GDD 1 rule 18).
   */
  readonly open: boolean;
}

/** A seat's look: its colour's index in the theme's list, and its figure (`pack:<id>` or `arch:<n>`). */
export interface RoomLook {
  readonly color: number;
  readonly figure: string;
}

/**
 * The pack the room plays (rule 3d): a guest plays it only with a pack of the same hash; the
 * name and version say which one to load when it has none.
 */
export interface RoomPack {
  readonly id: string;
  readonly version: string;
  readonly hash: string;
  readonly name: string;
}

/** The lobby's choice as the guests see it (rule 4c): ids in the pack both sides play. */
export interface RoomSetup {
  readonly pack: string;
  readonly ruleset: string;
  readonly theme: string;
  /** The playlist the host plays, or null for one match. */
  readonly playlist: string | null;
}

/** The longest start countdown a room may announce, in seconds. */
export const STARTING_MAX = 60;

/** A guest in the room without a seat (GDD 6 rule 4b): in the bar at the top. */
export interface RoomGuest {
  readonly id: string;
  readonly name: string;
  readonly wins: number;
}

/** Player names as the lobby allows them (GDD 13): 1 to 24 characters. */
const NAME_MAX = 24;
const id = z.string().check(z.minLength(1), z.maxLength(40));
/** The comeback token: long enough not to be guessed, short enough to stay cheap. */
export const TOKEN_MIN = 16;
const token = z.string().check(z.minLength(TOKEN_MIN), z.maxLength(64));
const nat = z.int().check(z.minimum(0));
/** A figure reference (GDD 31 rule 6b), as `parseLook` of seat-look.ts reads it. */
const figure = z.string().check(z.regex(/^(pack:[a-z0-9_-]{1,40}|arch:\d{1,2})$/));
const color = z.int().check(z.minimum(0), z.maximum(63));

/** The only actions a guest may send: its own roll, choice and OK. Commands belong to the host. */
const GuestAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('roll'), by: id }),
  z.strictObject({ type: z.literal('ack'), by: id }),
  z.strictObject({ type: z.literal('choose'), by: id, option: z.int().check(z.minimum(0), z.maximum(99)), target: z.optional(id) }),
]);

const Guest = z.discriminatedUnion('t', [
  z.strictObject({ t: z.literal('hello'), v: nat, gameVersion: z.string().check(z.maxLength(40)), name: z.string().check(z.maxLength(200)), token: z.optional(token) }),
  z.strictObject({ t: z.literal('sit'), seat: id }),
  z.strictObject({ t: z.literal('stand') }),
  z.strictObject({ t: z.literal('look'), color: z.optional(color), figure: z.optional(figure) }),
  z.strictObject({ t: z.literal('act'), action: GuestAction }),
  z.strictObject({ t: z.literal('bye') }),
]);

const Recorded = z.looseObject({ atSeq: nat, action: z.looseObject({ type: z.string() }) });
const Reason = z.enum(['version', 'game_version', 'seat_taken', 'bad_message', 'not_your_turn', 'room_closed', 'banned']);
const Seat = z.strictObject({
  id, name: z.string(), kind: z.enum(['local', 'ai', 'guest', 'empty']), guest: z.nullable(id), away: z.boolean(), wins: nat, playing: z.boolean(), standIn: z.boolean(), open: z.boolean(),
  look: z.nullable(z.strictObject({ color, figure })),
});
const Pack = z.strictObject({ id, version: z.string().check(z.minLength(1), z.maxLength(40)), hash: z.string().check(z.regex(/^[0-9a-f]{8,64}$/)), name: z.string().check(z.minLength(1), z.maxLength(80)) });

// The host is trusted with the match (GDD 6, rule 2), not with its bytes: the shape is checked
// here, the content by replay() and the chain hash.
const Host = z.discriminatedUnion('t', [
  z.looseObject({ t: z.literal('welcome'), v: nat, seat: z.nullable(id), hash: z.string(), record: z.looseObject({ format: z.literal(2), actions: z.array(Recorded) }) }),
  z.looseObject({
    t: z.literal('room'), you: id, seats: z.array(Seat), present: z.array(z.strictObject({ id, name: z.string(), wins: nat })), inMatch: z.boolean(), pack: Pack,
    setup: z.nullable(z.strictObject({ pack: id, ruleset: id, theme: id, playlist: z.nullable(id) })),
    starting: z.nullable(z.number().check(z.minimum(0), z.maximum(STARTING_MAX))),
  }),
  z.looseObject({ t: z.literal('actions'), actions: z.array(Recorded), hash: z.string() }),
  z.looseObject({ t: z.literal('refused'), reason: Reason }),
  z.looseObject({ t: z.literal('bye'), reason: Reason }),
]);

/** A guest's message, or null when it is not one. */
export function parseGuestMessage(data: unknown): GuestMessage | null {
  const r = Guest.safeParse(data);
  return r.success ? (r.data as GuestMessage) : null;
}

/** A host's message, or null when it is not one. */
export function parseHostMessage(data: unknown): HostMessage | null {
  const r = Host.safeParse(data);
  return r.success ? (r.data as unknown as HostMessage) : null;
}

/** A guest's name as the room uses it: trimmed, control characters dropped, at most 24 characters; empty → `fallback`. */
export function cleanName(name: string, fallback: string): string {
  const s = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX);
  return s || fallback;
}
