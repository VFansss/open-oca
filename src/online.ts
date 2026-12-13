// A match over the network on this page (GDD 6, ADR-0005): the sessions of src/game/net
// joined to WebRTC links (src/play/peer.ts). The host keeps one link per online seat;
// the guest one link to the host. main.ts draws the screens from what these report.

import type { Action, Director, MatchRecord } from './game/director';
import { GuestSession, HostSession, type HostMessage, type RefuseReason } from './game/net';
import { guestAnswer, hostOffer, type HostOffer, type IceSettings, type PeerLink } from './play/peer';
import { inviteLink } from './play/signal-code';
import type { RoomStatus } from './ui/online-screens';

/** One online seat's connection, as the host sees it. */
interface SeatLink {
  offer: HostOffer | null;
  /** Counts the invites made for the seat: an old invite's link, once replaced, is ignored. */
  round: number;
  status: Exclude<RoomStatus, 'local'>;
  badReply: boolean;
}

/** The host of an online room. */
export class OnlineHost {
  readonly session: HostSession;
  private readonly links = new Map<string, SeatLink>();

  constructor(
    gameVersion: string,
    seats: readonly { id: string; name: string; online: boolean }[],
    private readonly ice: IceSettings,
    private readonly pageUrl: string,
    /** Called whenever something the room shows has changed. */
    private readonly onChange: () => void,
  ) {
    this.session = new HostSession(gameVersion, seats, { send: (seat, msg) => this.send(seat, msg) });
    for (const s of seats) if (s.online) this.links.set(s.id, { offer: null, round: 0, status: 'preparing', badReply: false });
  }

  /** Makes an invite for every online seat. */
  inviteAll(): void {
    for (const id of this.links.keys()) void this.invite(id);
  }

  /** A seat's status and invite link, for the room screen. */
  seat(id: string): { status: RoomStatus; link: string | null; badReply: boolean } {
    const l = this.links.get(id);
    if (!l) return { status: 'local', link: null, badReply: false };
    const s = this.session.seats.find(x => x.id === id)!;
    const status = s.state === 'connected' ? 'connected' : l.status;
    return { status, link: l.offer ? inviteLink(this.pageUrl, l.offer.code) : null, badReply: l.badReply };
  }

  /** Makes a new invite for `id`: the first one, or after its guest left. */
  async invite(id: string): Promise<void> {
    const l = this.links.get(id)!;
    const round = ++l.round;
    l.offer?.link.close();
    l.offer = null;
    l.status = 'preparing';
    l.badReply = false;
    this.onChange();
    const offer = await hostOffer(this.ice);
    if (round !== l.round) { offer.link.close(); return; }
    l.offer = offer;
    l.status = 'invite';
    this.wire(id, offer.link, round);
    this.onChange();
  }

  /** The guest's reply code for seat `id`, pasted by the host. */
  async reply(id: string, code: string): Promise<void> {
    const l = this.links.get(id);
    if (!l?.offer) return;
    const ok = await l.offer.accept(code);
    l.badReply = !ok;
    if (ok) l.status = 'connecting';
    this.onChange();
  }

  /** Sends the guests the actions since the last call; call after every step. */
  flush(): void { this.session.flush(); }

  /** Ends the room: guests are told, links closed. */
  close(): void {
    this.session.close();
    for (const l of this.links.values()) { l.round++; l.offer?.link.close(); }
  }

  private wire(id: string, link: PeerLink, round: number): void {
    link.onMessage = data => {
      if (round !== this.links.get(id)!.round) return;
      this.session.receive(id, data);
      // A guest's action may have moved the match: the others hear of it now, not at the next frame.
      this.session.flush();
      this.onChange();
    };
    link.onClose = () => {
      const l = this.links.get(id)!;
      if (round !== l.round) return;
      l.status = 'away';
      this.session.left(id);
      this.onChange();
    };
  }

  private send(seat: string, msg: HostMessage): void {
    this.links.get(seat)?.offer?.link.send(msg);
  }
}

/** Why the guest's screen shows an error: a ui_strings key. */
export function guestError(state: GuestSession['state'], reason: RefuseReason | null, lost: boolean): string | null {
  if (state === 'refused') return reason === 'seat_taken' ? 'join_refused_seat' : reason === 'version' || reason === 'game_version' ? 'join_refused_version' : 'join_lost';
  if (state === 'closed') return 'join_closed';
  if (state === 'desync') return 'join_desync';
  return lost ? 'join_lost' : null;
}

/** The guest of an online room, from an invite code. */
export class OnlineGuest {
  readonly session: GuestSession;
  /** The reply code to send the host, once written. */
  reply: string | null = null;
  /** True when the invite code is not one. */
  badInvite = false;
  /** True once the link to the host is gone. */
  lost = false;
  private link: PeerLink | null = null;

  constructor(
    gameVersion: string,
    replay: (record: MatchRecord) => Director,
    private readonly name: () => string,
    onMatch: (d: Director) => void,
    private readonly onChange: () => void,
  ) {
    this.session = new GuestSession(gameVersion, replay, { send: msg => this.link?.send(msg) }, onMatch);
  }

  /** Reads the invite and writes the reply. */
  async join(invite: string, ice: IceSettings): Promise<void> {
    const r = await guestAnswer(invite, ice);
    if (!r) { this.badInvite = true; this.onChange(); return; }
    this.link = r.link;
    this.reply = r.code;
    r.link.onOpen = () => { this.session.hello(this.name()); this.onChange(); };
    r.link.onMessage = data => { this.session.receive(data); this.onChange(); };
    r.link.onClose = () => { this.lost = true; this.onChange(); };
    this.onChange();
  }

  /** This guest's input, for the host. */
  act(action: Action): boolean { return this.session.act(action); }

  /** Leaves the room. */
  close(): void {
    this.link?.send({ t: 'bye' });
    this.link?.close();
  }
}
