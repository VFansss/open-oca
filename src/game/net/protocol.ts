// The messages of a match over the network (design/gdd/network.md, GDD 6;
// docs/architecture/adr-0009-network-p2p-lockstep.md). Plain JSON objects, one per
// data-channel message, checked on arrival: a peer's bytes are never trusted.

import * as z from 'zod/mini';
import type { Action, MatchRecord, RecordedAction } from '../director';

// ADR-0002, Decision 3: Zod runs without generated code (the pack's schema sets it too).
z.config({ jitless: true });

/** The protocol's version: a peer speaking another one is refused (GDD 6, rule 9). */
export const PROTOCOL_VERSION = 1;

/** Why the host turned a guest away, or closed the room. */
export type RefuseReason = 'version' | 'game_version' | 'seat_taken' | 'bad_message' | 'not_your_turn' | 'room_closed';

/** What a guest sends the host. */
export type GuestMessage =
  | { readonly t: 'hello'; readonly v: number; readonly gameVersion: string; readonly name: string }
  | { readonly t: 'act'; readonly action: Action }
  | { readonly t: 'bye' };

/** What the host sends a guest. */
export type HostMessage =
  /** The seat the guest plays and the match so far: its record, to replay (ADR-0001), and the hash it must reach. */
  | { readonly t: 'welcome'; readonly v: number; readonly seat: string; readonly record: MatchRecord; readonly hash: string }
  /** The room before the match: the seats' names and who is connected. */
  | { readonly t: 'room'; readonly seat: string; readonly seats: readonly RoomSeat[] }
  /** The actions accepted since the last batch, and the chain hash after them. */
  | { readonly t: 'actions'; readonly actions: readonly RecordedAction[]; readonly hash: string }
  | { readonly t: 'refused'; readonly reason: RefuseReason }
  | { readonly t: 'bye'; readonly reason: RefuseReason };

/** A seat as the room shows it. */
export interface RoomSeat {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  readonly connected: boolean;
}

/** Player names as the lobby allows them (GDD 13): 1 to 24 characters. */
const NAME_MAX = 24;
const id = z.string().check(z.minLength(1), z.maxLength(40));
const nat = z.int().check(z.minimum(0));

/** The only actions a guest may send: its own roll, choice and OK. Commands belong to the host. */
const GuestAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('roll'), by: id }),
  z.strictObject({ type: z.literal('ack'), by: id }),
  z.strictObject({ type: z.literal('choose'), by: id, option: z.int().check(z.minimum(0), z.maximum(99)) }),
]);

const Guest = z.discriminatedUnion('t', [
  z.strictObject({ t: z.literal('hello'), v: nat, gameVersion: z.string().check(z.maxLength(40)), name: z.string().check(z.maxLength(200)) }),
  z.strictObject({ t: z.literal('act'), action: GuestAction }),
  z.strictObject({ t: z.literal('bye') }),
]);

const Recorded = z.looseObject({ atSeq: nat, action: z.looseObject({ type: z.string() }) });
const Reason = z.enum(['version', 'game_version', 'seat_taken', 'bad_message', 'not_your_turn', 'room_closed']);

// The host is trusted with the match (GDD 6, rule 2), not with its bytes: the shape is checked
// here, the content by replay() and the chain hash.
const Host = z.discriminatedUnion('t', [
  z.looseObject({ t: z.literal('welcome'), v: nat, seat: id, hash: z.string(), record: z.looseObject({ format: z.literal(2), actions: z.array(Recorded) }) }),
  z.looseObject({ t: z.literal('room'), seat: id, seats: z.array(z.strictObject({ id, name: z.string(), online: z.boolean(), connected: z.boolean() })) }),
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
