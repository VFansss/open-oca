// The relay protocol, version 1 (ADR-0013, "Protocollo del relay"): the envelopes between the
// game and the room server. The game's own messages (`m`, protocol 2 of ADR-0009) travel inside
// and the server never reads them. No dependencies: the game imports this file as it is.

/** The relay protocol's version; a client with another one is refused (`version`). */
export const RELAY_VERSION = 1;

/** Why the server closes a room or refuses a connection. */
export type CloseReason = 'host_left' | 'expired' | 'idle' | 'full' | 'not_found' | 'limit' | 'busy' | 'version' | 'bad_frame';

/** The path a guest's link takes: the relay, or a direct WebRTC channel. */
export type LinkPath = 'relay' | 'direct';

/** What the host tells the server about the match, for the monitor only. */
export type NoteKind = 'match_start' | 'match_end' | 'late_join';

/** Frames the host sends. */
export type HostFrame =
  | { r: 'm'; link: string; m: unknown }
  | { r: 'sig'; link: string; s: unknown }
  | { r: 'direct'; link: string }
  | { r: 'drop'; link: string }
  | { r: 'path'; link: string; path: LinkPath }
  | { r: 'note'; kind: NoteKind; players?: number };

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
    default: return null;
  }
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
