// The host's side of a match over the network (GDD 6): the room, then lockstep. Guests
// join the room, not a seat (rule 4b, 2026-12-13): each one sits on a free seat, or the
// host seats it; the seats themselves are the lobby's, kept by the page and read through
// `RoomHooks`. The host runs the only Director that decides; it hands each guest the match
// record when the match starts or the guest comes in, and after every step the actions
// accepted since. Synchronous and transport-free: the caller delivers what `receive` gets
// and carries what the outbox sends. A guest is known by the id of its link.
//
// ── Guest states ───────────────────────────────────────────────────────────────
//   state         meaning                                   leaves when
//   ────────────  ────────────────────────────────────────  ──────────────────────────
//   (none)        a link is open, no hello yet               a valid hello arrives
//   'connected'   in the room: in the bar, or on a seat      its channel closes, or bye
//   'away'        left mid-match from a seat in play;        someone takes the seat (it
//                 the seat waits for it                      too, with its token), the host
//                                                            removes the seat, or the match ends
//
// A seat whose guest is away can be played by the host's AI until someone sits on it, or
// removed from the match by the host (rule 8d): a `kick` command, its turns skipped from then on.
//
// A guest who sits mid-match on a seat not in play comes in late (GDD 1 rule 18): the page
// adds its player to the match with a `join` command before the welcome goes out.

import type { Action, Director } from '../director';
import { cleanName, parseGuestMessage, PROTOCOL_VERSION, type HostMessage, type RefuseReason, type RoomGuest, type RoomLook, type RoomPack, type RoomSeat, type RoomSetup } from './protocol';

/** Where the host's messages go: the transport, or a test's loopback. */
export interface HostOutbox {
  send(guest: string, msg: HostMessage): void;
  /** Closes the link of a guest who must not stay, once what was sent has gone. */
  drop?(guest: string): void;
}

/** A seat as the page knows it: the session adds whether its AI stands in. */
export type HookSeat = Omit<RoomSeat, 'standIn'>;

/** The room's seats, as the page keeps them (the lobby's setup). */
export interface RoomHooks {
  /** Every seat of the room now, in lobby order. */
  seats(): HookSeat[];
  /** Gives `seat` to `guest` when it can be had: free, or left by its guest. True when given. */
  sit(guest: string, seat: string): boolean;
  /** Frees the seat of `guest`, if it has one. */
  stand(guest: string): void;
  /** Empties `seat`, in the match or not: its player was removed from the match (rule 8d). */
  release(seat: string): void;
  /** The matches `guest` has won in this room. */
  wins(guest: string): number;
  /** The name of a guest who gave none: the `n`-th to come in. */
  defaultName(n: number): string;
  /** The lobby's choice, told to the guests with the room (rule 4c); left out, none is told. */
  setup?(): RoomSetup | null;
  /** The pack the room plays (rule 3d), told with every room. */
  pack(): RoomPack;
  /**
   * Changes the look of `guest`'s seat (GDD 31 rule 6b): refused (false) when it has no seat or
   * the colour or figure is another seat's or not offered. Left out, looks are not chosen online.
   */
  look?(guest: string, change: Partial<RoomLook>): boolean;
}

/** A guest of the room as the host knows it. */
export interface HostGuest {
  readonly id: string;
  name: string;
  state: 'connected' | 'away';
  /** Its comeback token (rule 8d), or null when it sent none. */
  readonly token: string | null;
}

/** What the host knows of the room and the match. */
export class HostSession {
  readonly guests: HostGuest[] = [];
  private director: Director | null = null;
  /** The log length already sent to the guests. */
  private sent = 0;
  private count = 0;
  private readonly standIns = new Set<string>();
  /** The tokens of who was banned: as long as the room lives, they do not come back in (GDD 28 rule 11). */
  private readonly banned = new Set<string>();
  /** The seconds left before the match starts, while the host counts down (rule 5b). */
  private starting: number | null = null;

  /** @param gameVersion the host's game version: a guest on another refuses determinism (ADR-0001). */
  constructor(
    private readonly gameVersion: string,
    private readonly out: HostOutbox,
    private readonly hooks: RoomHooks,
  ) {}

  /** The match, once started; null in the lobby. */
  get match(): Director | null { return this.director; }

  /** The seats in play the host's AI plays for a guest who left (rule 8d). */
  get standingIn(): ReadonlySet<string> { return this.standIns; }

  /** The room's seats, each with whether the AI stands in for it. */
  seats(): RoomSeat[] {
    return this.hooks.seats().map(s => ({ ...s, standIn: this.standIns.has(s.id) }));
  }

  /** The guests in the room without a seat: the bar at the top of the lobby (rule 4b). */
  present(): RoomGuest[] {
    const seated = new Set(this.hooks.seats().map(s => s.guest));
    return this.guests.filter(g => g.state === 'connected' && !seated.has(g.id)).map(g => ({ id: g.id, name: g.name, wins: this.hooks.wins(g.id) }));
  }

  /** The seat `guest` has, or null. */
  seatOf(guest: string): RoomSeat | null {
    return this.seats().find(s => s.guest === guest) ?? null;
  }

  /**
   * Lets the host's AI play `seat` (on) until someone sits on it, or stops it (rule 8d). Only a
   * seat in play whose guest left. True when done.
   */
  standIn(seat: string, on: boolean): boolean {
    const s = this.seats().find(x => x.id === seat);
    if (!this.director || !s?.playing || !s.away) return false;
    if (on) this.standIns.add(seat); else this.standIns.delete(seat);
    this.roomChanged();
    return true;
  }

  /**
   * Removes a guest's seat from the match (rule 8d): a `kick` command, so its turns are skipped
   * from then on and every replica does the same. A guest who left is gone; one still here
   * watches. The seats of this device and the AIs are the host's lobby's, not removed here.
   */
  kick(seat: string): boolean {
    const d = this.director, s = this.seats().find(x => x.id === seat);
    if (!d || !s?.playing || s.kind !== 'guest') return false;
    if (!d.act({ type: 'command', by: 'host', command: { kind: 'kick', playerId: seat } })) return false;
    this.standIns.delete(seat);
    this.hooks.release(seat);
    const g = this.guests.find(x => x.id === s.guest);
    if (g?.state === 'away') this.guests.splice(this.guests.indexOf(g), 1);
    else if (g) this.welcome(g);
    this.roomChanged();
    return true;
  }

  /**
   * Bans a guest from the room (GDD 28 rule 11): off its seat (in a match, as `kick` does), told
   * why, its link closed; the same browser is refused until the room ends. Who left may be banned too.
   */
  ban(guest: string): boolean {
    const g = this.guests.find(x => x.id === guest);
    if (!g) return false;
    const s = this.seatOf(guest);
    if (g.token !== null) this.banned.add(g.token);
    this.guests.splice(this.guests.indexOf(g), 1);
    if (!s?.playing || !this.kick(s.id)) this.hooks.stand(guest);
    if (g.state === 'connected') { this.out.send(guest, { t: 'bye', reason: 'banned' }); this.out.drop?.(guest); }
    this.roomChanged();
    return true;
  }

  /** A message from the guest on link `guest`, as it came off the wire. Anything malformed is refused, never applied. */
  receive(guest: string, data: unknown): void {
    const msg = parseGuestMessage(data);
    if (!msg) { this.out.send(guest, { t: 'refused', reason: 'bad_message' }); return; }
    if (msg.t === 'hello') { this.hello(guest, msg.v, msg.gameVersion, msg.name, msg.token ?? null); return; }
    const g = this.guests.find(x => x.id === guest && x.state === 'connected');
    if (!g) return;
    switch (msg.t) {
      case 'bye': this.left(guest); return;
      case 'sit': this.sit(g, msg.seat); return;
      case 'stand': if (!this.director) { this.hooks.stand(g.id); this.roomChanged(); } return;
      // A look changes in the room only: the match on the table keeps the one it started with.
      case 'look': if (!this.director && this.hooks.look?.(g.id, { color: msg.color, figure: msg.figure })) this.roomChanged(); return;
      case 'act': this.act(g, msg.action); return;
    }
  }

  /**
   * The guest's channel closed. Mid-match, a guest on a seat in play leaves it waiting for it
   * (rule 8); otherwise the guest is gone and its seat, if any, is free again.
   */
  left(guest: string): void {
    const g = this.guests.find(x => x.id === guest);
    if (!g || g.state !== 'connected') return;
    if (this.director && this.seatOf(guest)?.playing) g.state = 'away';
    else { this.hooks.stand(guest); this.guests.splice(this.guests.indexOf(g), 1); }
    this.roomChanged();
  }

  /** Puts `guest` (in the bar) on `seat`, as the host chose (rule 4b). Mid-match it is welcomed on it. */
  seat(guest: string, seat: string): boolean {
    const g = this.guests.find(x => x.id === guest && x.state === 'connected');
    return g ? this.sit(g, seat) : false;
  }

  /** Starts lockstep on `director` (already started): every guest gets its welcome, on its seat or watching. */
  start(director: Director): void {
    this.director = director;
    // The countdown ends with the match it announced; the room after the welcomes says so.
    this.starting = null;
    this.sent = director.log.length;
    for (const g of this.guests) if (g.state === 'connected') this.welcome(g);
    this.roomChanged();
  }

  /** Back to the lobby after a match: guests who left are gone, their seats free; everyone hears the room. */
  endMatch(): void {
    this.director = null;
    this.standIns.clear();
    for (const g of this.guests.filter(x => x.state === 'away')) { this.hooks.stand(g.id); this.guests.splice(this.guests.indexOf(g), 1); }
    this.roomChanged();
  }

  /** Sends the guests the actions accepted since the last call. Call it after every step of the match. */
  flush(): void {
    const d = this.director;
    if (!d || d.log.length === this.sent) return;
    const actions = d.log.slice(this.sent).flatMap(e => e.type === 'action' ? [{ atSeq: e.seq, action: e.action }] : []);
    this.sent = d.log.length;
    if (actions.length === 0) return;
    const msg: HostMessage = { t: 'actions', actions, hash: d.hash };
    for (const g of this.guests) if (g.state === 'connected') this.out.send(g.id, msg);
  }

  /**
   * Starts the countdown to the match (rule 5b) with the `seconds` left, or ends it (null): every
   * guest is told at once. The page counts and starts the match.
   */
  countdown(seconds: number | null): void {
    this.starting = seconds;
    this.roomChanged();
  }

  /** Tells every guest the room as it is now: call it after any change of the seats or the lobby's choice. */
  roomChanged(): void {
    const seats = this.seats(), present = this.present(), inMatch = this.director !== null;
    const setup = this.hooks.setup?.() ?? null, starting = this.starting, pack = this.hooks.pack();
    for (const g of this.guests) if (g.state === 'connected') this.out.send(g.id, { t: 'room', you: g.id, seats, present, inMatch, pack, setup, starting });
  }

  /** Closes the room: every guest is told, nothing more is sent. */
  close(): void {
    for (const g of this.guests) if (g.state === 'connected') this.out.send(g.id, { t: 'bye', reason: 'room_closed' });
    for (const g of this.guests) g.state = 'away';
  }

  private hello(guest: string, v: number, gameVersion: string, name: string, token: string | null): void {
    const refuse = (reason: RefuseReason): void => this.out.send(guest, { t: 'refused', reason });
    if (v !== PROTOCOL_VERSION) return refuse('version');
    if (gameVersion !== this.gameVersion) return refuse('game_version');
    if (token !== null && this.banned.has(token)) { refuse('banned'); this.out.drop?.(guest); return; }
    if (this.guests.some(g => g.id === guest)) return refuse('bad_message');
    const g: HostGuest = { id: guest, name: cleanName(name, this.hooks.defaultName(++this.count)), state: 'connected', token };
    this.guests.push(g);
    if (this.comeBack(g)) return;
    // In the room, the guest sees the room; mid-match it watches until it takes a seat.
    if (this.director) this.welcome(g);
    this.roomChanged();
  }

  /**
   * A guest whose token is that of a guest on a seat in play sits on it again at once (rule 8d).
   * The old link may still look open (the server has not seen it close): it leaves first.
   */
  private comeBack(g: HostGuest): boolean {
    if (!this.director || g.token === null) return false;
    const old = this.guests.find(x => x !== g && x.token === g.token && this.seatOf(x.id)?.playing);
    if (!old) return false;
    if (old.state === 'connected') this.left(old.id);
    return this.sit(g, this.seatOf(old.id)!.id);
  }

  private sit(g: HostGuest, seat: string): boolean {
    const before = this.seatOf(g.id);
    // A guest on a seat in play stays on it until the match ends (rule 8). Which seats can be had
    // mid-match (one left by its guest, or a free one for a late join, GDD 1 rule 18) is the page's.
    if (this.director && before?.playing) {
      this.out.send(g.id, { t: 'refused', reason: 'seat_taken' });
      return false;
    }
    const was = this.hooks.seats().find(s => s.id === seat)?.guest ?? null;
    if (!this.hooks.sit(g.id, seat)) { this.out.send(g.id, { t: 'refused', reason: 'seat_taken' }); return false; }
    // Someone plays it now: the AI no longer stands in.
    this.standIns.delete(seat);
    // The guest who had left that seat is gone for good.
    const old = this.guests.find(x => x.id === was && x.state === 'away');
    if (old) this.guests.splice(this.guests.indexOf(old), 1);
    if (this.director) this.welcome(g);
    this.roomChanged();
    return true;
  }

  private welcome(g: HostGuest): void {
    const d = this.director!;
    // Everyone else first gets what the record will hold, so no batch repeats an action it has.
    this.flush();
    const s = this.seatOf(g.id);
    // The record holds every action so far: the guest replays it and must reach this hash.
    this.out.send(g.id, { t: 'welcome', v: PROTOCOL_VERSION, seat: s?.playing ? s.id : null, record: d.record(this.gameVersion), hash: d.hash });
  }

  private act(g: HostGuest, action: Action): void {
    // GDD 6, rule 7: a guest acts only for its own seat in play; the director checks the rest.
    const s = this.seatOf(g.id);
    if (!s?.playing || !('by' in action) || action.by !== s.id || !this.director?.act(action)) this.out.send(g.id, { t: 'refused', reason: 'not_your_turn' });
  }
}
