// The public rooms, as the game reads them (GDD 6 rule 3c): `GET /lobbies` on the room server.
// "Play online" reads them at once: the answer says whether the server is up and how many play.
// "Public rooms" shows that answer while it is fresh; "Refresh" always reads again. Nothing reads
// by itself after that: every read is a request on the server's daily budget.

import { parseListing, type Listing, type ListingPack, type LobbyRoom } from '../../server/src/core/protocol';
import type { HookSeat } from '../game/net';
import type { RelayError } from './relay';

/** A public room's listing (the server's protocol, for the rest of the game). */
export type { Listing } from '../../server/src/core/protocol';

/** What a read gives: the rooms and how many play, or why not. */
export type LobbiesResult =
  | { readonly rooms: readonly LobbyRoom[]; readonly playing: { readonly rooms: number; readonly players: number } }
  | { readonly error: RelayError };

/** A result with the time it was read. */
export type LobbiesRead = LobbiesResult & { readonly at: number };

const CODE = /^[2-9A-HJKMNP-Z]{4,12}$/;
const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** Reads the public rooms from server `base`. */
export async function fetchLobbies(base: string, fetchFn: typeof fetch = fetch): Promise<LobbiesResult> {
  if (!base) return { error: 'online_no_server' };
  let res: Response;
  try {
    res = await fetchFn(`${base.replace(/\/+$/, '')}/lobbies`);
  } catch {
    return { error: 'online_unreachable' };
  }
  if (res.status === 429) return { error: 'online_limit' };
  if (res.status !== 200) return { error: 'online_unreachable' };
  const body = await res.json().catch(() => null) as { rooms?: unknown; playing?: { rooms?: unknown; players?: unknown } } | null;
  if (!body || !Array.isArray(body.rooms) || !count(body.playing?.rooms) || !count(body.playing?.players)) return { error: 'online_error' };
  // The server is trusted with the list, not with its bytes: each room is checked.
  const rooms = body.rooms.flatMap((r: unknown) => {
    if (typeof r !== 'object' || r === null) return [];
    const { code, at, ...rest } = r as Record<string, unknown>;
    const l = parseListing(rest);
    return l && typeof code === 'string' && CODE.test(code) && count(at) ? [{ ...l, code, at }] : [];
  });
  return { rooms, playing: { rooms: body.playing!.rooms as number, players: body.playing!.players as number } };
}

/** The last read, kept for `maxAgeMs`; one read at a time. */
export class LobbyCache {
  private read: LobbiesRead | null = null;
  private inFlight: Promise<LobbiesRead> | null = null;

  constructor(private readonly maxAgeMs: number, private readonly now: () => number, private readonly load: () => Promise<LobbiesResult>) {}

  /** The last answer, without reading; null before the first. */
  get last(): LobbiesRead | null { return this.read; }

  /** "Play online": reads now, unless an answer is fresh. */
  prefetch(): Promise<LobbiesRead> { return this.get(); }

  /** "Public rooms": the fresh answer, or a new read. An error is never fresh. */
  get(): Promise<LobbiesRead> {
    const r = this.read;
    if (r && !('error' in r) && this.now() - r.at <= this.maxAgeMs) return Promise.resolve(r);
    return this.refresh();
  }

  /** "Refresh": always reads (or waits for the read under way). */
  refresh(): Promise<LobbiesRead> {
    this.inFlight ??= this.load().then(res => {
      this.read = { ...res, at: this.now() };
      this.inFlight = null;
      return this.read;
    });
    return this.inFlight;
  }
}

/** What a public room's host shows in the list. */
export interface ListingInput {
  readonly seats: readonly HookSeat[];
  /** The host's name, as the guests see it. */
  readonly host: string;
  readonly ruleset: string;
  /** "Mode · Ruleset" in the host's language. */
  readonly title: string;
  readonly inMatch: boolean;
  /** The pack the room plays (protocol 5). */
  readonly pack: ListingPack;
}

const cut = (s: string, n: number): string => s.trim().slice(0, n) || '?';

/**
 * The listing of a public room (GDD 6 rule 3c): the seats a newcomer can take now (free, left
 * by a guest, or a late join: the room's `open`), the seats taken, within the server's limits.
 */
export function listingOf(i: ListingInput): Listing {
  const taken = i.seats.filter(s => i.inMatch ? s.playing : s.kind !== 'empty').length;
  return {
    host: cut(i.host, 24), ruleset: cut(i.ruleset, 40), title: cut(i.title, 80),
    free: Math.min(12, i.seats.filter(s => s.open).length), players: Math.min(12, taken), inMatch: i.inMatch,
    pack: { id: i.pack.id, version: i.pack.version.slice(0, 20), hash: i.pack.hash, name: cut(i.pack.name, 80) },
  };
}

/**
 * The listed rooms this page can play (protocol 5): those whose pack is one of `hashes`; with
 * `mine` false, every room. A room of an older host, without a pack, is never "mine".
 */
export function roomsFor<R extends Listing>(rooms: readonly R[], hashes: ReadonlySet<string>, mine: boolean): R[] {
  return mine ? rooms.filter(r => r.pack !== undefined && hashes.has(r.pack.hash)) : [...rooms];
}
