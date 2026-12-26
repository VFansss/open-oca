// The game's side of the room server (GDD 6 rules 1 and 3, ADR-0013): it creates a room, opens
// the WebSocket of the relay, and gives the host one PeerLink per guest and a guest one PeerLink
// to the host, so the sessions of src/game/net run on it as they ran on WebRTC. The envelopes
// are the server's own (server/src/core/protocol.ts), imported as they are.

import serverConfig from '../../server/config.json';
import { formatRoomCode, normalizeRoomCode, parseServerFrame, RELAY_VERSION, type LinkPath, type Listing, type NoteKind } from '../../server/src/core/protocol';
import { NetLog } from './net-log';

/** One link between the host and a guest, as the sessions use it. */
export interface PeerLink {
  /** Sends one message (dropped once the link is closed). */
  send(msg: unknown): void;
  close(): void;
  readonly open: boolean;
  /** Each message as it arrived. */
  onMessage: (data: unknown) => void;
  onOpen: () => void;
  /** The link closed: the guest left, or the room is gone. */
  onClose: () => void;
}

/** The part of a browser WebSocket the relay uses; tests give a fake. */
export interface SocketLike {
  send(text: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: { code: number; reason: string }) => void) | null;
  onerror: (() => void) | null;
}

/** Opens a socket to `url`. */
export type OpenSocket = (url: string) => SocketLike;

/** Why the relay is not (or no longer) there, as a ui_strings key. */
export const RELAY_ERRORS = [
  'online_no_server', 'online_unreachable', 'online_busy', 'online_limit', 'online_version', 'online_expired', 'online_removed', 'online_error',
  'join_not_found', 'join_full', 'join_closed', 'join_lost',
] as const;
export type RelayError = typeof RELAY_ERRORS[number];

const browserSocket: OpenSocket = url => new WebSocket(url) as unknown as SocketLike;

/** The server's close reason as the screen says it. */
export function relayError(reason: string, wasOpen: boolean): RelayError {
  switch (reason) {
    case 'host_left': return 'join_closed';
    case 'expired': case 'idle': return 'online_expired';
    case 'removed': return 'online_removed';
    case 'full': return 'join_full';
    case 'not_found': return 'join_not_found';
    case 'limit': return 'online_limit';
    case 'busy': return 'online_busy';
    case 'version': return 'online_version';
    case 'bad_frame': return 'online_error';
    default: return wasOpen ? 'join_lost' : 'online_unreachable';
  }
}

export { formatRoomCode };
export type { NoteKind };

/** How many symbols a room code has: the server's own setting. */
export const ROOM_CODE_LENGTH: number = serverConfig.code_length;

/** A room code as typed or pasted (a code, with or without its dash, or a link); null if not one. */
export function roomCodeFrom(text: string): string | null {
  return normalizeRoomCode(text.trim(), ROOM_CODE_LENGTH);
}

/** The link to room `code`: this page with `#room=<code>`. */
export function roomLink(pageUrl: string, code: string): string {
  return `${pageUrl.split('#')[0]}#room=${code}`;
}

/**
 * What a page's hash asks: a room to join, an invite of the old peer-to-peer kind (`#join=`,
 * which no longer works), or nothing.
 */
export function hashRoom(hash: string): { code: string } | 'old' | null {
  if (/^#join=/.test(hash)) return 'old';
  if (!/^#room=/i.test(hash)) return null;
  const code = roomCodeFrom(hash);
  return code ? { code } : null;
}

/** The port of the room server on a machine of our own (server/'s Bun adapter, `PORT`). */
export const LOCAL_RELAY_PORT = 8787;

/**
 * Where the room server is (ADR-0013): `?relay=` (checks, a server elsewhere), else
 * data/config.json's `network.relay_url`; with neither, a page served over plain http (this
 * machine, a home network, Tailscale: `build.py dev` and `serve`) finds it on the same host at
 * LOCAL_RELAY_PORT. Over https or from a file, with nothing set: empty, online is not set up.
 */
export function relayBase(override: string | null, configured: string, page: { protocol: string; hostname: string }): string {
  if (override) return override;
  if (configured) return configured;
  return page.protocol === 'http:' ? `http://${page.hostname}:${LOCAL_RELAY_PORT}` : '';
}

/** The WebSocket address of room `code` on the server at `base` (`https://…` or `http://…`). */
export function roomSocketUrl(base: string, code: string, hostKey?: string): string {
  const ws = base.replace(/\/+$/, '').replace(/^http/, 'ws');
  return `${ws}/rooms/${code}?v=${RELAY_VERSION}${hostKey ? `&key=${encodeURIComponent(hostKey)}` : ''}`;
}

/** Asks the server at `base` for a new room: its code and the host's key, or why not. */
export async function createRoom(base: string, fetchFn: typeof fetch = fetch): Promise<{ code: string; hostKey: string } | { error: RelayError }> {
  let res: Response;
  try {
    res = await fetchFn(`${base.replace(/\/+$/, '')}/rooms`, { method: 'POST' });
  } catch {
    return { error: 'online_unreachable' };
  }
  if (res.status === 503) return { error: 'online_busy' };
  if (res.status === 429) return { error: 'online_limit' };
  if (res.status !== 201) return { error: 'online_unreachable' };
  const body = await res.json().catch(() => null) as { code?: unknown; hostKey?: unknown } | null;
  return typeof body?.code === 'string' && typeof body.hostKey === 'string' ? { code: body.code, hostKey: body.hostKey } : { error: 'online_error' };
}

/** A socket to the relay with its diary: who opened, what came, why it closed. */
abstract class RelaySocket {
  /** Why the socket is closed, once it is. */
  error: RelayError | null = null;
  readonly log: NetLog;
  protected readonly ws: SocketLike;
  protected opened = false;
  private closedBy: string | null = null;

  constructor(url: string, open: OpenSocket, now: () => number) {
    this.log = new NetLog(now);
    this.log.add(`relay: connecting to ${url.replace(/&key=[^&]*/, '&key=…')}`);
    this.ws = open(url);
    this.ws.onopen = () => { this.opened = true; this.log.add('relay: open'); };
    this.ws.onmessage = e => {
      const f = typeof e.data === 'string' ? parseServerFrame(e.data) : null;
      if (!f) { this.log.add('relay: a frame that is not one'); return; }
      if (f.r === 'closed') { this.closedBy = f.reason; this.log.add(`relay: closed by the server (${f.reason})`); return; }
      this.frame(f);
    };
    this.ws.onerror = () => this.log.add('relay: error');
    this.ws.onclose = e => {
      this.error = relayError(this.closedBy ?? '', this.opened);
      this.log.add(`relay: socket closed (${e.code}${e.reason ? ` ${e.reason}` : ''})`);
      this.ended();
    };
  }

  /** Sends one envelope. */
  protected put(frame: unknown): void {
    try { this.ws.send(JSON.stringify(frame)); } catch { /* closing: the close event says why */ }
  }

  /** Closes the socket from this side. */
  close(): void {
    try { this.ws.close(); } catch { /* already closed */ }
  }

  protected abstract frame(f: NonNullable<ReturnType<typeof parseServerFrame>>): void;
  protected abstract ended(): void;
}

/** A guest's link as the host's relay socket carries it. */
class RelayPeer implements PeerLink {
  onMessage: (data: unknown) => void = () => {};
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  open = true;

  constructor(private readonly link: string, private readonly host: RelayHost) {}

  send(msg: unknown): void { if (this.open) this.host.toGuest(this.link, msg); }

  close(): void {
    if (!this.open) return;
    this.host.drop(this.link);
    this.gone();
  }

  /** The guest left, or the room closed. */
  gone(): void {
    if (!this.open) return;
    this.open = false;
    this.onClose();
  }
}

/** The host's socket: a room of its own, one link per guest who comes. */
export class RelayHost extends RelaySocket {
  /** A guest came: its link id (the session's guest id) and its link. */
  onGuest: (link: string, peer: PeerLink) => void = () => {};
  /** The relay greeted the host: the room is open. */
  onOpen: () => void = () => {};
  /** The room is gone; `error` says why. */
  onClosed: () => void = () => {};
  private readonly peers = new Map<string, RelayPeer>();

  constructor(base: string, code: string, hostKey: string, open: OpenSocket = browserSocket, now: () => number = () => performance.now()) {
    super(roomSocketUrl(base, code, hostKey), open, now);
  }

  /** Tells the server about the match, for its monitor only (GDD 6 rule 13). */
  note(kind: NoteKind, players?: number): void {
    this.put(players === undefined ? { r: 'note', kind } : { r: 'note', kind, players });
  }

  /** Makes the room public with `listing`, or private (null): the server's list (GDD 6 rule 3c). */
  list(listing: Listing | null): void {
    this.put({ r: 'list', listing });
  }

  /** Tells the server which path a guest's link takes (ADR-0013 decision 3). */
  path(link: string, path: LinkPath): void {
    this.put({ r: 'path', link, path });
  }

  /** @internal A message for guest `link`. */
  toGuest(link: string, msg: unknown): void { this.put({ r: 'm', link, m: msg }); }

  /** @internal Closes guest `link`'s connection. */
  drop(link: string): void { this.put({ r: 'drop', link }); }

  protected frame(f: NonNullable<ReturnType<typeof parseServerFrame>>): void {
    if (f.r === 'hello') { this.log.add('relay: room open'); this.onOpen(); return; }
    if (f.r === 'join') {
      const peer = new RelayPeer(f.link, this);
      this.peers.set(f.link, peer);
      this.log.add(`guest ${f.link}: came in`);
      this.onGuest(f.link, peer);
      peer.onOpen();
      return;
    }
    if (f.r !== 'gone' && f.r !== 'm') return; // sig and direct: the direct path (ADR-0013 decision 3), not yet
    const peer = f.link ? this.peers.get(f.link) : undefined;
    if (!peer || !f.link) return;
    if (f.r === 'gone') { this.peers.delete(f.link); this.log.add(`guest ${f.link}: left`); peer.gone(); }
    else peer.onMessage(f.m);
  }

  protected ended(): void {
    for (const p of this.peers.values()) p.gone();
    this.peers.clear();
    this.onClosed();
  }
}

/** A guest's socket: its one link to the host. */
export class RelayGuest extends RelaySocket implements PeerLink {
  onMessage: (data: unknown) => void = () => {};
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  /** This guest's link id, once the relay has said it. */
  link: string | null = null;
  private live = false;

  constructor(base: string, code: string, open: OpenSocket = browserSocket, now: () => number = () => performance.now()) {
    super(roomSocketUrl(base, code), open, now);
  }

  get open(): boolean { return this.live; }

  send(msg: unknown): void { if (this.live) this.put({ r: 'm', m: msg }); }

  protected frame(f: NonNullable<ReturnType<typeof parseServerFrame>>): void {
    if (f.r === 'hello') {
      this.link = f.link ?? null;
      this.live = true;
      this.log.add(`relay: in the room as ${this.link}`);
      this.onOpen();
    } else if (f.r === 'm') this.onMessage(f.m);
  }

  protected ended(): void {
    this.live = false;
    this.onClose();
  }
}
