// The guest's side of a match over the network (GDD 6). The guest decides nothing:
// it replays the host's record into a Director of its own, applies each batch of
// actions at the seq the host logged it, and checks it reaches the host's chain hash
// (ADR-0001). Its player's input goes to the host, which answers with the next batch.
//
// ── States ─────────────────────────────────────────────────────────────────────
//   state        meaning                                   leaves when
//   ───────────  ────────────────────────────────────────  ───────────────────────────
//   'joining'    hello sent, no answer yet                 room, welcome or refused
//   'room'       in the room, the match not started        welcome
//   'playing'    the replica follows the host, on a seat   desync, refused, bye, or a room
//                or watching (seat null)                   with no match (back to the lobby)
//   'desync'     the replica left the host's log           a new welcome
//   'refused'    the host turned the guest away            never
//   'closed'     the host closed the room                  never

import type { Action, Director, MatchRecord } from '../director';
import { parseHostMessage, PROTOCOL_VERSION, type GuestMessage, type RefuseReason, type RoomGuest, type RoomLook, type RoomPack, type RoomSeat, type RoomSetup } from './protocol';

/** Where the guest's messages go. */
export interface GuestOutbox {
  send(msg: GuestMessage): void;
}

export type GuestState = 'joining' | 'room' | 'playing' | 'desync' | 'refused' | 'closed';

/** The guest of a room. */
export class GuestSession {
  state: GuestState = 'joining';
  /** The seat this guest plays in the match on the table; null when it watches or is in the room. */
  seat: string | null = null;
  /** This guest's id in the room. */
  you: string | null = null;
  /** The room's seats, and the guests without one (rule 4b). */
  seats: readonly RoomSeat[] = [];
  present: readonly RoomGuest[] = [];
  /** The pack the room plays (rule 3d); null until the room comes. */
  pack: RoomPack | null = null;
  /** The lobby's choice the host told (rule 4c); null until the room comes, or when it tells none. */
  setup: RoomSetup | null = null;
  /** The seconds left before the match, as the host last told them; null when it is not counting down (rule 5b). */
  starting: number | null = null;
  /**
   * True while the host is on a match, its results included: a guest back in the room before it
   * waits for the host to come back to the lobby (BUG-009).
   */
  hostInMatch = false;
  /** Why the host refused or closed, when it did. */
  reason: RefuseReason | null = null;
  private director: Director | null = null;
  /** True between sending an action and the batch that answers it: one input at a time. */
  private pending = false;

  /**
   * @param replay builds the match from the host's record (the game's `replay` with the pack here);
   *   it throws when this pack or game cannot play that record.
   * @param onMatch called with each new replica: the first welcome, and each one after a reconnection or a desync.
   */
  constructor(
    private readonly gameVersion: string,
    private readonly replay: (record: MatchRecord) => Director,
    private readonly out: GuestOutbox,
    private readonly onMatch: (d: Director) => void,
  ) {}

  /** The replica, once welcomed. */
  get match(): Director | null { return this.director; }

  /**
   * Says hello with the player's name: the first message on a new channel. `token` is this
   * browser's secret for the room: coming back with it puts the guest on the seat it left (rule 8d).
   */
  hello(name: string, token?: string): void {
    this.out.send({ t: 'hello', v: PROTOCOL_VERSION, gameVersion: this.gameVersion, name, ...(token ? { token } : {}) });
  }

  /** Asks the host for a seat of the room (rule 4b): a free one, or one left by its guest mid-match. */
  sit(seat: string): void {
    if (this.state === 'room' || this.state === 'playing') this.out.send({ t: 'sit', seat });
  }

  /** Asks for a new colour and/or figure for this guest's seat, in the room (GDD 31 rule 6b). */
  look(change: Partial<RoomLook>): void {
    if (this.state === 'room' && this.roomSeat) this.out.send({ t: 'look', ...(change.color !== undefined ? { color: change.color } : {}), ...(change.figure !== undefined ? { figure: change.figure } : {}) });
  }

  /** Gives the seat back, before the match. */
  stand(): void {
    if (this.state === 'room') this.out.send({ t: 'stand' });
  }

  /** The room's seat this guest has, or null. */
  get roomSeat(): RoomSeat | null {
    return this.seats.find(s => s.guest === this.you && this.you !== null) ?? null;
  }

  /** This guest's input for the host. False when it is not this seat's turn, or an input is on its way. */
  act(action: Action): boolean {
    const d = this.director;
    if (this.state !== 'playing' || !d || this.pending || action.type === 'timeout' || action.type === 'command') return false;
    if (this.seat === null || action.by !== this.seat || d.actor?.id !== this.seat) return false;
    this.pending = true;
    this.out.send({ t: 'act', action });
    return true;
  }

  /** A message from the host, as it came off the wire. */
  receive(data: unknown): void {
    const msg = parseHostMessage(data);
    if (!msg || this.state === 'refused' || this.state === 'closed') return;
    switch (msg.t) {
      case 'room':
        this.you = msg.you; this.seats = msg.seats; this.present = msg.present;
        this.setup = msg.setup; this.starting = msg.starting; this.hostInMatch = msg.inMatch; this.pack = msg.pack;
        if (this.state === 'joining') this.state = 'room';
        // The host went back to the lobby: the match is over for everyone.
        if (!msg.inMatch && (this.state === 'playing' || this.state === 'desync')) { this.state = 'room'; this.seat = null; this.director = null; }
        return;
      case 'welcome': this.welcome(msg.seat, msg.record, msg.hash); return;
      case 'actions': this.apply(msg.actions, msg.hash); return;
      case 'refused':
        // A refused input only frees the next one; a seat someone else took leaves the guest
        // where it was; a refused hello ends the visit.
        if (msg.reason === 'not_your_turn') { this.pending = false; return; }
        if (msg.reason === 'seat_taken' && this.state !== 'joining') return;
        this.reason = msg.reason; this.state = 'refused'; return;
      case 'bye': this.reason = msg.reason; this.state = 'closed'; return;
    }
  }

  private welcome(seat: string | null, record: MatchRecord, hash: string): void {
    this.seat = seat;
    this.pending = false;
    let d: Director;
    try { d = this.replay(record); } catch { this.state = 'desync'; return; }
    this.director = d;
    this.state = d.hash === hash ? 'playing' : 'desync';
    this.onMatch(d);
  }

  private apply(actions: readonly { atSeq: number; action: Action }[], hash: string): void {
    const d = this.director;
    if (this.state !== 'playing' || !d) return;
    this.pending = false;
    for (const r of actions) {
      // The action must land on the seq the host logged it at, and be accepted.
      if (d.log.length !== r.atSeq || !d.act(r.action)) { this.state = 'desync'; return; }
    }
    if (d.hash !== hash) this.state = 'desync';
  }
}
