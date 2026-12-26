// A match over the network on this page (GDD 6, ADR-0009, ADR-0013): the sessions of
// src/game/net joined to the room server (src/play/relay.ts). The host opens a room and keeps
// one link per guest who comes in with its code; the guest one link to the host. main.ts draws
// the screens from what these report.

import type { Action, Director, MatchRecord } from './game/director';
import { GuestSession, HostSession, type HostMessage, type RefuseReason, type RoomHooks } from './game/net';
import { createRoom, formatRoomCode, RelayGuest, RelayHost, roomLink, type NoteKind, type OpenSocket, type PeerLink, type RelayError } from './play/relay';
import type { Listing } from './play/lobbies';

/** Where the room server is, and (for tests) how to reach it. */
export interface RelaySettings {
  /** The server's address, `https://…`. */
  readonly base: string;
  readonly open?: OpenSocket;
  readonly fetch?: typeof fetch;
}

/** Where the host's room is. */
export type RoomStatus = 'creating' | 'open' | 'error';

/** The host's room as its bar shows it. */
export interface RoomView {
  readonly status: RoomStatus;
  /** The code as shown (`K7Q-2MF`), once the room exists. */
  readonly code: string | null;
  /** The link to send a friend, once the room exists. */
  readonly link: string | null;
  /** Why the room is not there, a ui_strings key (status `error`). */
  readonly error: RelayError | null;
  /** The connection's diary, in the debug mode only. */
  readonly log: string | null;
}

/**
 * The host of an online room (GDD 6 rule 4b): it opens a room on the server; whoever comes in
 * with its code and says hello is a guest of the room, without a seat until it takes one.
 */
export class OnlineHost {
  readonly session: HostSession;
  private status: RoomStatus = 'creating';
  private error: RelayError | null = null;
  private code: string | null = null;
  private relay: RelayHost | null = null;
  private readonly links = new Map<string, PeerLink>();
  private closed = false;
  /** The room's listing when public, null when private; what the server has, as JSON. */
  private listing: Listing | null = null;
  private sentListing = 'null';

  constructor(
    gameVersion: string,
    hooks: RoomHooks,
    private readonly server: RelaySettings,
    private readonly pageUrl: string,
    /** Called whenever something the room shows has changed. */
    private readonly onChange: () => void,
    /** The debug mode: the bar shows the connection's diary. */
    private readonly debug = false,
  ) {
    this.session = new HostSession(gameVersion, { send: (guest, msg) => this.send(guest, msg), drop: guest => this.links.get(guest)?.close() }, hooks);
  }

  /** The room as the bar shows it. */
  view(): RoomView {
    return {
      status: this.status,
      code: this.code ? formatRoomCode(this.code) : null,
      link: this.code ? roomLink(this.pageUrl, this.code) : null,
      error: this.error,
      log: this.debug && this.relay ? this.relay.log.text() : null,
    };
  }

  /** The room's code as the server knows it (no dash), once it exists. */
  get roomCode(): string | null { return this.code; }

  /** Opens a room on the server; again after an error, a new room with a new code. */
  async open(): Promise<void> {
    if (this.closed) return;
    const old = this.relay;
    this.relay = null;
    old?.close();
    if (!this.server.base) { this.status = 'error'; this.error = 'online_no_server'; this.onChange(); return; }
    this.status = 'creating';
    this.error = null;
    this.code = null;
    this.onChange();
    const r = await createRoom(this.server.base, this.server.fetch);
    if (this.closed) return;
    if ('error' in r) { this.status = 'error'; this.error = r.error; this.onChange(); return; }
    const relay = new RelayHost(this.server.base, r.code, r.hostKey, this.server.open);
    this.relay = relay;
    relay.onOpen = () => { this.code = r.code; this.status = 'open'; this.sentListing = 'null'; this.pushList(); this.onChange(); };
    relay.onGuest = (id, link) => this.wire(id, link);
    relay.onClosed = () => {
      if (this.relay !== relay || this.closed) return;
      this.status = 'error';
      this.error = relay.error;
      this.onChange();
    };
    this.onChange();
  }

  /**
   * The room public with `listing`, or private (GDD 6 rule 3c). Only a change reaches the
   * server, so it can be called on every frame; a new room (after an error) gets it again.
   */
  list(listing: Listing | null): void {
    this.listing = listing;
    this.pushList();
  }

  private pushList(): void {
    if (this.status !== 'open' || !this.relay) return;
    const json = JSON.stringify(this.listing);
    if (json === this.sentListing) return;
    this.sentListing = json;
    this.relay.list(this.listing);
  }

  /** Tells the server about the match, for its monitor only (GDD 6 rule 13). */
  note(kind: NoteKind, players?: number): void { this.relay?.note(kind, players); }

  /** Sends the guests the actions since the last call; call after every step. */
  flush(): void { this.session.flush(); }

  /** Ends the room: guests are told, the room closed. */
  close(): void {
    this.closed = true;
    this.session.close();
    this.relay?.close();
    this.links.clear();
  }

  private wire(id: string, link: PeerLink): void {
    this.links.set(id, link);
    link.onMessage = data => {
      if (this.links.get(id) !== link) return;
      this.session.receive(id, data);
      // A guest's action may have moved the match: the others hear of it now, not at the next frame.
      this.session.flush();
      this.onChange();
    };
    link.onClose = () => {
      if (this.links.get(id) !== link) return;
      this.links.delete(id);
      this.session.left(id);
      this.onChange();
    };
    this.onChange();
  }

  private send(guest: string, msg: HostMessage): void {
    this.links.get(guest)?.send(msg);
  }
}

/**
 * Why the guest's screen shows an error: a ui_strings key. `relay` is why the room server
 * closed the connection (GDD 6 rule 12), shown in place of a plain "lost".
 */
export function guestError(state: GuestSession['state'], reason: RefuseReason | null, lost: boolean, relay: RelayError | null = null): string | null {
  if (reason === 'banned') return 'join_banned';
  if (state === 'refused') return reason === 'version' || reason === 'game_version' ? 'join_refused_version' : 'join_lost';
  if (state === 'closed') return 'join_closed';
  if (state === 'desync') return 'join_desync';
  return lost ? relay ?? 'join_lost' : null;
}

/** The guest of an online room, from its code. */
export class OnlineGuest {
  readonly session: GuestSession;
  /** True once the link to the host is gone. */
  lost = false;
  private link: RelayGuest | null = null;

  constructor(
    gameVersion: string,
    replay: (record: MatchRecord) => Director,
    private readonly name: () => string,
    onMatch: (d: Director) => void,
    private readonly onChange: () => void,
    /** The debug mode: the screen shows the connection's diary. */
    private readonly debug = false,
    /** This browser's comeback token for a room (GDD 6 rule 8d), by the room's code. */
    private readonly token: (code: string) => string = () => '',
  ) {
    this.session = new GuestSession(gameVersion, replay, { send: msg => this.link?.send(msg) }, onMatch);
  }

  /** Goes into room `code` (as the server knows it, no dash). */
  join(code: string, server: RelaySettings): void {
    const link = new RelayGuest(server.base, code, server.open);
    this.link = link;
    link.onOpen = () => { this.session.hello(this.name(), this.token(code) || undefined); this.onChange(); };
    link.onMessage = data => { this.session.receive(data); this.onChange(); };
    link.onClose = () => { this.lost = true; this.onChange(); };
    this.onChange();
  }

  /** True once the guest went for the room (`join`). */
  get started(): boolean { return this.link !== null; }

  /** Why the room server closed the connection (a ui_strings key), or null. */
  get relayError(): RelayError | null { return this.link?.error ?? null; }

  /** The connection's diary, in the debug mode only. */
  get log(): string | null { return this.debug && this.link ? this.link.log.text() : null; }

  /** Asks for a seat of the room. */
  sit(seat: string): void { this.session.sit(seat); }

  /** Gives the seat back. */
  stand(): void { this.session.stand(); }

  /** This guest's input, for the host. */
  act(action: Action): boolean { return this.session.act(action); }

  /** Leaves the room. */
  close(): void {
    this.link?.send({ t: 'bye' });
    this.link?.close();
  }
}
