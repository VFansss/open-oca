// The relay protocol, version 1 (ADR-0013, "Protocollo del relay"): the envelopes between the
// game and the room server. The game's own messages (`m`, protocol 2 of ADR-0009) travel inside
// and the server never reads them. No dependencies: the game imports this file as it is.

/** The relay protocol's version; a client with another one is refused (`version`). */
export const RELAY_VERSION = 1;

/** Why the server closes a room or refuses a connection. */
export type CloseReason = 'host_left' | 'expired' | 'idle' | 'removed' | 'full' | 'not_found' | 'limit' | 'busy' | 'version' | 'bad_frame';

/** The path a guest's link takes: the relay, or a direct WebRTC channel. */
export type LinkPath = 'relay' | 'direct';

/** What the host tells the server about the match, for the monitor only. */
export type NoteKind = 'match_start' | 'match_end' | 'late_join';

/**
 * A public room as the lobby list shows it (GDD 6 rule 3c): sent by its host, kept by the hub,
 * given to anyone who asks. No IP, no guest names: only what the host chose to show.
 */
export interface Listing {
  /** The host's name. */
  readonly host: string;
  /** The Ruleset's id: a page with the same pack shows its name in its own language. */
  readonly ruleset: string;
  /** "Mode · Ruleset" in the host's language, for a page without that pack. */
  readonly title: string;
  /** Seats a newcomer can take now (free, left by a guest, or a late join). */
  readonly free: number;
  /** Seats taken. */
  readonly players: number;
  /** True when a match is on the table. */
  readonly inMatch: boolean;
  /**
   * The pack the room plays (protocol 5): a page shows the rooms of its own packs, or the pack's
   * name and version. Absent from an older host's listing.
   */
  readonly pack?: ListingPack;
}

/** A listed room's pack: its id, version, the hash of its files and its name in the host's language. */
export interface ListingPack {
  readonly id: string;
  readonly version: string;
  readonly hash: string;
  readonly name: string;
}

/** A listing as `GET /lobbies` gives it: with the room's code and when it was last said. */
export interface LobbyRoom extends Listing {
  readonly code: string;
  readonly at: number;
}

/**
 * `GET /lobbies`: the public rooms, and how many are playing on the whole server now (every
 * room, private ones too: only counts). The game's "Play online" reads it first (GDD 6 rule 3c).
 */
export interface LobbiesAnswer {
  readonly rooms: readonly LobbyRoom[];
  /** Open rooms, and players in them: each room's host and its guests. */
  readonly playing: { readonly rooms: number; readonly players: number };
}

/** Frames the host sends. */
export type HostFrame =
  | { r: 'm'; link: string; m: unknown }
  | { r: 'sig'; link: string; s: unknown }
  | { r: 'direct'; link: string }
  | { r: 'drop'; link: string }
  | { r: 'path'; link: string; path: LinkPath }
  | { r: 'note'; kind: NoteKind; players?: number }
  /** The room public with this listing, or private (null). */
  | { r: 'list'; listing: Listing | null };

/** Frames a guest sends. */
export type GuestFrame =
  | { r: 'm'; m: unknown }
  | { r: 'sig'; s: unknown }
  | { r: 'direct' };

/** Frames the server sends. */
export type ServerFrame =
  | { r: 'hello'; v: number; role: 'host' | 'guest'; link?: string }
  | { r: 'closed'; reason: CloseReason }
  | { r: 'join'; link: string }
  | { r: 'gone'; link: string }
  | { r: 'm'; link?: string; m: unknown }
  | { r: 'sig'; link?: string; s: unknown }
  | { r: 'direct'; link?: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const LINK = /^g[1-9][0-9]{0,5}$/;
const isLink = (v: unknown): v is string => typeof v === 'string' && LINK.test(v);
const NOTES: readonly NoteKind[] = ['match_start', 'match_end', 'late_join'];

/** Parses a frame from the host; null when it is not one. */
export function parseHostFrame(text: string): HostFrame | null {
  const f = parseJson(text);
  if (!f) return null;
  switch (f.r) {
    case 'm': return isLink(f.link) && 'm' in f ? { r: 'm', link: f.link, m: f.m } : null;
    case 'sig': return isLink(f.link) && 's' in f ? { r: 'sig', link: f.link, s: f.s } : null;
    case 'direct': return isLink(f.link) ? { r: 'direct', link: f.link } : null;
    case 'drop': return isLink(f.link) ? { r: 'drop', link: f.link } : null;
    case 'path': return isLink(f.link) && (f.path === 'relay' || f.path === 'direct') ? { r: 'path', link: f.link, path: f.path } : null;
    case 'note': {
      if (!NOTES.includes(f.kind as NoteKind)) return null;
      if (f.players === undefined) return { r: 'note', kind: f.kind as NoteKind };
      return Number.isInteger(f.players) && (f.players as number) >= 0 && (f.players as number) <= 64
        ? { r: 'note', kind: f.kind as NoteKind, players: f.players as number } : null;
    }
    case 'list': {
      if (f.listing === null) return { r: 'list', listing: null };
      const listing = parseListing(f.listing);
      return listing ? { r: 'list', listing } : null;
    }
    default: return null;
  }
}

/** The most seats a room has (GDD 31): a listing's counts are within it. */
const SEATS_MAX = 12;
const LISTING_KEYS = ['host', 'ruleset', 'title', 'free', 'players', 'inMatch', 'pack'];
const PACK_KEYS = ['id', 'version', 'hash', 'name'];
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max;
const seats = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= SEATS_MAX;

/** A listing, checked field by field; null when it is not one. */
export function parseListing(v: unknown): Listing | null {
  if (!isObject(v) || Object.keys(v).some(k => !LISTING_KEYS.includes(k))) return null;
  if (!text(v.host, 24) || !text(v.ruleset, 40) || !text(v.title, 80) || !seats(v.free) || !seats(v.players) || typeof v.inMatch !== 'boolean') return null;
  const listing = { host: v.host, ruleset: v.ruleset, title: v.title, free: v.free as number, players: v.players as number, inMatch: v.inMatch };
  if (v.pack === undefined) return listing;
  const pack = parsePack(v.pack);
  return pack ? { ...listing, pack } : null;
}

/** A listing's pack, or null when it is not one. */
function parsePack(v: unknown): ListingPack | null {
  if (!isObject(v) || Object.keys(v).some(k => !PACK_KEYS.includes(k))) return null;
  if (!text(v.id, 40) || !text(v.version, 20) || !text(v.name, 80) || typeof v.hash !== 'string' || !/^[0-9a-f]{8,64}$/.test(v.hash)) return null;
  return { id: v.id, version: v.version, hash: v.hash, name: v.name };
}

/** Parses a frame from a guest; null when it is not one. */
export function parseGuestFrame(text: string): GuestFrame | null {
  const f = parseJson(text);
  if (!f) return null;
  switch (f.r) {
    case 'm': return 'm' in f ? { r: 'm', m: f.m } : null;
    case 'sig': return 's' in f ? { r: 'sig', s: f.s } : null;
    case 'direct': return { r: 'direct' };
    default: return null;
  }
}

/** Parses a frame from the server (the game's side); null when it is not one. */
export function parseServerFrame(text: string): ServerFrame | null {
  const f = parseJson(text);
  if (!f) return null;
  const link = f.link === undefined ? undefined : isLink(f.link) ? f.link : null;
  if (link === null) return null;
  switch (f.r) {
    case 'hello': return typeof f.v === 'number' && (f.role === 'host' || f.role === 'guest') ? { r: 'hello', v: f.v, role: f.role, link } : null;
    case 'closed': return typeof f.reason === 'string' ? { r: 'closed', reason: f.reason as CloseReason } : null;
    case 'join': case 'gone': return link ? { r: f.r, link } : null;
    case 'm': return 'm' in f ? { r: 'm', link, m: f.m } : null;
    case 'sig': return 's' in f ? { r: 'sig', link, s: f.s } : null;
    case 'direct': return { r: 'direct', link };
    default: return null;
  }
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text);
    return isObject(v) && typeof v.r === 'string' ? v : null;
  } catch {
    return null;
  }
}

/** The room code's alphabet: no 0/O, 1/I/L, so a code read aloud or typed is not mistaken. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** A new room code of `length` symbols from `bytes` random bytes (one per symbol). */
export function newRoomCode(bytes: Uint8Array): string {
  let code = '';
  // 256 is not a multiple of the alphabet: the small bias does not matter for a room code.
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return code;
}

/**
 * A room code as typed or pasted: any case, with or without the dash, or inside a link
 * (`…#room=K7Q2MF`). Null when it is not one of `length` symbols from the alphabet.
 */
export function normalizeRoomCode(input: string, length: number): string | null {
  const hash = /#room=([^&\s]+)/i.exec(input);
  const raw = (hash ? hash[1] : input).toUpperCase().replace(/[\s-]/g, '');
  if (raw.length !== length) return null;
  for (const ch of raw) if (!CODE_ALPHABET.includes(ch)) return null;
  return raw;
}

/** The code as shown: two halves with a dash (`K7Q-2MF`). */
export function formatRoomCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)}-${code.slice(half)}`;
}
