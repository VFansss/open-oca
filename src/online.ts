// A match over the network on this page (GDD 6, ADR-0009): the sessions of src/game/net
// joined to WebRTC links (src/play/peer.ts). The host keeps one link per guest of the room;
// the guest one link to the host. main.ts draws the screens from what these report.

import type { Action, Director, MatchRecord } from './game/director';
import { GuestSession, HostSession, type HostMessage, type RefuseReason, type RoomHooks } from './game/net';
import { guestAnswer, hostOffer, type HostOffer, type IceSettings, type PeerLink } from './play/peer';
import { inviteLink } from './play/signal-code';

/** Where an invite's connection is, before its guest says hello. */
export type InviteStatus = 'preparing' | 'invite' | 'connecting' | 'failed';

/** An invite as the host's room shows it. */
export interface InviteView {
  readonly id: string;
  readonly status: InviteStatus;
  /** The invite link, once written. */
  readonly link: string | null;
  /** The last reply pasted was not one. */
  readonly badReply: boolean;
  /** Why the connection failed, a ui_strings key (status `failed`), else null (GDD 6 rule 12). */
  readonly failure: string | null;
  /** The connection's diary, in the debug mode only. */
  readonly log: string | null;
}

/** One link to a guest, from its invite on. Its id is the guest's id in the room. */
interface GuestLink {
  offer: HostOffer | null;
  status: InviteStatus | 'open' | 'closed';
  badReply: boolean;
}

/**
 * The host of an online room (GDD 6 rule 4b): each invite is a new link; whoever opens it and
 * says hello is a guest of the room, without a seat until it takes one.
 */
export class OnlineHost {
  readonly session: HostSession;
  private readonly links = new Map<string, GuestLink>();
  private count = 0;

  constructor(
    gameVersion: string,
    hooks: RoomHooks,
    private readonly ice: IceSettings,
    private readonly pageUrl: string,
    /** Called whenever something the room shows has changed. */
    private readonly onChange: () => void,
    /** The debug mode: each invite shows its connection's diary, redrawn as it grows. */
    private readonly debug = false,
  ) {
    this.session = new HostSession(gameVersion, { send: (guest, msg) => this.send(guest, msg) }, hooks);
  }

  /** The invites no guest has answered yet, oldest first. */
  invites(): InviteView[] {
    const out: InviteView[] = [];
    for (const [id, l] of this.links) {
      if (l.status === 'open' || l.status === 'closed' || this.session.guests.some(g => g.id === id)) continue;
      const diag = l.offer?.link.diag ?? null;
      out.push({
        id, status: l.status, link: l.offer ? inviteLink(this.pageUrl, l.offer.code) : null, badReply: l.badReply,
        failure: diag?.failure ?? null, log: this.debug && diag ? diag.log.text() : null,
      });
    }
    return out;
  }

  /** A new invite: a new link, written as a code in an address to send a friend. */
  async invite(): Promise<void> {
    const id = `g${++this.count}`;
    const l: GuestLink = { offer: null, status: 'preparing', badReply: false };
    this.links.set(id, l);
    this.onChange();
    const offer = await hostOffer(this.ice);
    if (l.status === 'closed') { offer.link.close(); return; }
    l.offer = offer;
    l.status = 'invite';
    this.wire(id, offer.link);
    this.onChange();
  }

  /** Drops an invite nobody has answered. */
  cancel(id: string): void {
    const l = this.links.get(id);
    if (!l) return;
    l.status = 'closed';
    l.offer?.link.close();
    this.links.delete(id);
    this.onChange();
  }

  /** The guest's reply code for invite `id`, pasted by the host. */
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
    for (const l of this.links.values()) { l.status = 'closed'; l.offer?.link.close(); }
    this.links.clear();
  }

  private wire(id: string, link: PeerLink): void {
    link.onState = () => { if (this.debug) this.onChange(); };
    link.onMessage = data => {
      const l = this.links.get(id);
      if (!l || l.status === 'closed') return;
      l.status = 'open';
      this.session.receive(id, data);
      // A guest's action may have moved the match: the others hear of it now, not at the next frame.
      this.session.flush();
      this.onChange();
    };
    link.onClose = () => {
      const l = this.links.get(id);
      if (!l || l.status === 'closed') return;
      // A connection that failed before its guest came in stays as an invite that says why (rule 12).
      if (l.status !== 'open' && link.diag.failure) { l.status = 'failed'; this.onChange(); return; }
      l.status = 'closed';
      this.links.delete(id);
      this.session.left(id);
      this.onChange();
    };
  }

  private send(guest: string, msg: HostMessage): void {
    this.links.get(guest)?.offer?.link.send(msg);
  }
}

/**
 * Why the guest's screen shows an error: a ui_strings key. `failure` is why the connection
 * failed before it ever opened (GDD 6 rule 12), shown in place of a plain "lost".
 */
export function guestError(state: GuestSession['state'], reason: RefuseReason | null, lost: boolean, failure: string | null = null): string | null {
  if (state === 'refused') return reason === 'version' || reason === 'game_version' ? 'join_refused_version' : 'join_lost';
  if (state === 'closed') return 'join_closed';
  if (state === 'desync') return 'join_desync';
  return lost ? failure ?? 'join_lost' : null;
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
    /** The debug mode: the screen shows the connection's diary, redrawn as it grows. */
    private readonly debug = false,
  ) {
    this.session = new GuestSession(gameVersion, replay, { send: msg => this.link?.send(msg) }, onMatch);
  }

  /** Reads the invite and writes the reply. */
  async join(invite: string, ice: IceSettings): Promise<void> {
    const r = await guestAnswer(invite, ice);
    if (!r) { this.badInvite = true; this.onChange(); return; }
    this.link = r.link;
    this.reply = r.code;
    r.link.onState = () => { if (this.debug) this.onChange(); };
    r.link.onOpen = () => { this.session.hello(this.name()); this.onChange(); };
    r.link.onMessage = data => { this.session.receive(data); this.onChange(); };
    r.link.onClose = () => { this.lost = true; this.onChange(); };
    this.onChange();
  }

  /** Why the connection failed before it opened (a ui_strings key), or null. */
  get failure(): string | null { return this.link?.diag.failure ?? null; }

  /** The connection's diary, in the debug mode only. */
  get log(): string | null { return this.debug && this.link ? this.link.diag.log.text() : null; }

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
