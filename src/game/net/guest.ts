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
//   'playing'    the replica follows the host              desync, refused, bye
//   'desync'     the replica left the host's log           a new welcome
//   'refused'    the host turned the guest away            never
//   'closed'     the host closed the room                  never

import type { Action, Director, MatchRecord } from '../director';
import { parseHostMessage, PROTOCOL_VERSION, type GuestMessage, type RefuseReason, type RoomSeat } from './protocol';

/** Where the guest's messages go. */
export interface GuestOutbox {
  send(msg: GuestMessage): void;
}

export type GuestState = 'joining' | 'room' | 'playing' | 'desync' | 'refused' | 'closed';

/** The guest of a room. */
export class GuestSession {
  state: GuestState = 'joining';
  /** The seat the host gave this guest. */
  seat: string | null = null;
  /** The room before the match. */
  seats: readonly RoomSeat[] = [];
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

  /** Says hello with the player's name: the first message on a new channel. */
  hello(name: string): void {
    this.out.send({ t: 'hello', v: PROTOCOL_VERSION, gameVersion: this.gameVersion, name });
  }

  /** This guest's input for the host. False when it is not this seat's turn, or an input is on its way. */
  act(action: Action): boolean {
    const d = this.director;
    if (this.state !== 'playing' || !d || this.pending || action.type === 'timeout' || action.type === 'command') return false;
    if (action.by !== this.seat || d.actor?.id !== this.seat) return false;
    this.pending = true;
    this.out.send({ t: 'act', action });
    return true;
  }

  /** A message from the host, as it came off the wire. */
  receive(data: unknown): void {
    const msg = parseHostMessage(data);
    if (!msg || this.state === 'refused' || this.state === 'closed') return;
    switch (msg.t) {
      case 'room': this.seat = msg.seat; this.seats = msg.seats; if (this.state === 'joining') this.state = 'room'; return;
      case 'welcome': this.welcome(msg.seat, msg.record, msg.hash); return;
      case 'actions': this.apply(msg.actions, msg.hash); return;
      case 'refused':
        // A refused input only frees the next one; a refused hello ends the visit.
        if (msg.reason === 'not_your_turn') { this.pending = false; return; }
        this.reason = msg.reason; this.state = 'refused'; return;
      case 'bye': this.reason = msg.reason; this.state = 'closed'; return;
    }
  }

  private welcome(seat: string, record: MatchRecord, hash: string): void {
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
