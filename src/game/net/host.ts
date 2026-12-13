// The host's side of a match over the network (GDD 6): the room before the match,
// then lockstep. The host runs the only Director that decides; it hands each guest
// the match record when the guest joins (or comes back) and, after every step, the
// actions accepted since. Synchronous and transport-free: the caller delivers what
// `receive` gets and carries what the outbox sends.
//
// ── Seat states ────────────────────────────────────────────────────────────────
//   state         meaning                                   leaves when
//   ────────────  ────────────────────────────────────────  ──────────────────────────
//   'waiting'     no guest has said hello on this seat      a valid hello arrives
//   'connected'   a guest plays the seat                    its channel closes, or bye
//   'away'        the guest left; the seat waits for it     a new hello (reconnection)

import type { Action, Director } from '../director';
import { cleanName, parseGuestMessage, PROTOCOL_VERSION, type HostMessage, type RefuseReason, type RoomSeat } from './protocol';

/** Where the host's messages go: the transport, or a test's loopback. */
export interface HostOutbox {
  send(seat: string, msg: HostMessage): void;
}

/** A seat at the table as the host knows it. */
export interface HostSeat {
  readonly id: string;
  /** The name shown; an online seat takes its guest's. */
  name: string;
  /** True for a seat a guest plays from another device. */
  readonly online: boolean;
  state: 'waiting' | 'connected' | 'away';
}

/** What the host knows of the room and the match. */
export class HostSession {
  readonly seats: HostSeat[];
  private director: Director | null = null;
  /** The log length already sent to the guests. */
  private sent = 0;

  /**
   * @param gameVersion the host's game version: a guest on another refuses determinism (ADR-0001).
   * @param seats every seat in lobby order, with its lobby name; `online` marks the guests' seats.
   */
  constructor(
    private readonly gameVersion: string,
    seats: readonly { id: string; name: string; online: boolean }[],
    private readonly out: HostOutbox,
  ) {
    this.seats = seats.map(s => ({ ...s, state: 'waiting' }));
  }

  /** True once every online seat has a guest: the match can start (GDD 6, rule 4). */
  get ready(): boolean {
    return this.seats.every(s => !s.online || s.state === 'connected');
  }

  /** The match, once started. */
  get match(): Director | null { return this.director; }

  /** The room as a guest sees it. */
  room(): RoomSeat[] {
    return this.seats.map(s => ({ id: s.id, name: s.name, online: s.online, connected: !s.online || s.state === 'connected' }));
  }

  /** A message from the guest on `seat`, as it came off the wire. Anything malformed is refused, never applied. */
  receive(seat: string, data: unknown): void {
    const s = this.seats.find(x => x.id === seat && x.online);
    if (!s) return;
    const msg = parseGuestMessage(data);
    if (!msg) { this.out.send(seat, { t: 'refused', reason: 'bad_message' }); return; }
    if (msg.t === 'bye') { this.left(seat); return; }
    if (msg.t === 'hello') { this.hello(s, msg.v, msg.gameVersion, msg.name); return; }
    if (s.state !== 'connected') return;
    this.act(s, msg.action);
  }

  /** The guest's channel closed: the seat waits for it to come back (GDD 6, rule 7). */
  left(seat: string): void {
    const s = this.seats.find(x => x.id === seat && x.online);
    if (!s || s.state !== 'connected') return;
    s.state = 'away';
    this.broadcastRoom();
  }

  /** Starts lockstep on `director` (already started): every connected guest gets its welcome. */
  start(director: Director): void {
    this.director = director;
    this.sent = director.log.length;
    for (const s of this.seats) if (s.online && s.state === 'connected') this.welcome(s);
  }

  /** Sends the guests the actions accepted since the last call. Call it after every step of the match. */
  flush(): void {
    const d = this.director;
    if (!d || d.log.length === this.sent) return;
    const actions = d.log.slice(this.sent).flatMap(e => e.type === 'action' ? [{ atSeq: e.seq, action: e.action }] : []);
    this.sent = d.log.length;
    if (actions.length === 0) return;
    const msg: HostMessage = { t: 'actions', actions, hash: d.hash };
    for (const s of this.seats) if (s.online && s.state === 'connected') this.out.send(s.id, msg);
  }

  /** Closes the room: every guest is told, nothing more is sent. */
  close(): void {
    for (const s of this.seats) if (s.online && s.state === 'connected') this.out.send(s.id, { t: 'bye', reason: 'room_closed' });
    for (const s of this.seats) if (s.online) s.state = 'away';
  }

  private hello(s: HostSeat, v: number, gameVersion: string, name: string): void {
    const refuse = (reason: RefuseReason): void => this.out.send(s.id, { t: 'refused', reason });
    if (v !== PROTOCOL_VERSION) return refuse('version');
    if (gameVersion !== this.gameVersion) return refuse('game_version');
    if (s.state === 'connected') return refuse('seat_taken');
    // Before the match the guest names its seat; after, the name is in the record and stays.
    if (!this.director) s.name = cleanName(name, s.name);
    s.state = 'connected';
    if (this.director) this.welcome(s);
    else this.broadcastRoom();
  }

  private welcome(s: HostSeat): void {
    const d = this.director!;
    // The record holds every action so far: the guest replays it and must reach this hash.
    this.out.send(s.id, { t: 'welcome', v: PROTOCOL_VERSION, seat: s.id, record: d.record(this.gameVersion), hash: d.hash });
  }

  private act(s: HostSeat, action: Action): void {
    // GDD 6, rule 5: a guest acts only for its own seat; the director checks the rest.
    if (!('by' in action) || action.by !== s.id || !this.director?.act(action)) this.out.send(s.id, { t: 'refused', reason: 'not_your_turn' });
  }

  private broadcastRoom(): void {
    if (this.director) return;
    const seats = this.room();
    for (const s of this.seats) if (s.online && s.state === 'connected') this.out.send(s.id, { t: 'room', seat: s.id, seats });
  }
}
