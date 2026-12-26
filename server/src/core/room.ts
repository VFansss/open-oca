// One room of the relay (ADR-0013 decisions 1–4): the host and its guests, each on a socket.
// It forwards guest → host and host → one guest, applies the per-link limits, closes when the
// host leaves, when idle or too old, and reports counts and events to the monitor. Pure: the
// adapter gives it the sockets, the clock and somewhere to report and to save its state.

import type { ServerConfig } from './config';
import { noCounts, type Counts, type MonitorEvent, type MonitorEventKind, type RoomReport } from './events';

export type { RoomReport } from './events';
import { Bucket } from './limits';
import { parseGuestFrame, parseHostFrame, type CloseReason, type LinkPath, type Listing, type ServerFrame } from './protocol';

/** A connection as the adapter sees it. */
export interface Socket {
  send(text: string): void;
  close(code: number, reason: string): void;
}

/** What a room must keep to come back after its adapter dropped it from memory. */
export interface RoomState {
  readonly code: string;
  readonly hostKey: string;
  readonly createdAt: number;
  readonly nextLink: number;
}

/** What a connection is; kept beside its socket by the adapter. */
export interface ConnInfo {
  readonly role: 'host' | 'guest';
  /** The guest's link id (`g1`, …); null for the host. */
  readonly link: string | null;
  /** The guest's path once the host has said it (ADR-0013 decision 3); null before. */
  readonly path: LinkPath | null;
}

/** What the room needs from its adapter. */
export interface RoomPort {
  now(): number;
  /** Counts and events since the last report, and the room as it is now. */
  report(r: RoomReport): void;
  /** The state changed (a new link id): keep it. */
  save(state: RoomState): void;
  /** A connection's info changed: keep it beside its socket. */
  tag(socket: Socket, info: ConnInfo): void;
  /** The room is over: every socket is closed. */
  ended(): void;
  /** The host made the room public with this listing, or private (null): for the hub's list (GDD 6 rule 3c). */
  list(listing: Listing | null): void;
}

/** WebSocket close codes: normal, and a policy refusal. */
const NORMAL = 1000, POLICY = 1008;
/** Frames over the rate tolerated before the link is closed. */
const STRIKES = 20;

interface Conn extends ConnInfo { bucket: Bucket; strikes: number }

export class Room {
  private readonly conns = new Map<Socket, Conn>();
  private state: RoomState;
  private lastActivity: number;
  private lastReport: number;
  private counts: Counts = noCounts();
  private events: MonitorEvent[] = [];
  private over = false;
  /** When the last listing went to the hub; the one waiting for its turn (undefined: none). */
  private lastList = -Infinity;
  private waitingList: Listing | null | undefined = undefined;

  /**
   * A room, new or brought back. `sockets` are the connections still open when the adapter
   * brings it back (each with its info); a new room has none.
   */
  constructor(state: RoomState, private readonly cfg: ServerConfig, private readonly port: RoomPort, sockets: readonly [Socket, ConnInfo][] = []) {
    const now = port.now();
    this.state = state;
    this.lastActivity = now;
    this.lastReport = now;
    for (const [s, info] of sockets) this.conns.set(s, this.conn(info, now));
  }

  /** Starts a new room: saved, and counted as opened. */
  static open(state: RoomState, cfg: ServerConfig, port: RoomPort): Room {
    const room = new Room(state, cfg, port);
    port.save(state);
    room.event('room_open');
    return room;
  }

  get code(): string { return this.state.code; }
  get ended(): boolean { return this.over; }
  get host(): Socket | null { return [...this.conns].find(([, c]) => c.role === 'host')?.[0] ?? null; }

  /**
   * A new connection: the host when `key` is the room's, else a guest. Refused (closed with a
   * reason) for another relay version, a second host, a guest before the host, or a full room.
   */
  connect(socket: Socket, key: string | null, version: number): void {
    const now = this.port.now();
    this.counts.requests++;
    if (this.over) return this.refuse(socket, 'not_found');
    if (version !== this.cfg.relayVersion) return this.refuse(socket, 'version');
    const host = this.host;
    if (key !== null) {
      if (key !== this.state.hostKey || host) return this.refuse(socket, 'not_found');
      this.add(socket, { role: 'host', link: null, path: null }, now);
      this.send(socket, { r: 'hello', v: this.cfg.relayVersion, role: 'host' });
      // The first report at once: "Play online" counts the room from now, not a report period later.
      this.flush();
      return;
    }
    if (!host) return this.refuse(socket, 'not_found');
    if (this.guestCount() >= this.cfg.limits.guestsPerRoom) { this.limit('guests'); return this.refuse(socket, 'full'); }
    const link = `g${this.state.nextLink}`;
    this.state = { ...this.state, nextLink: this.state.nextLink + 1 };
    this.port.save(this.state);
    this.add(socket, { role: 'guest', link, path: null }, now);
    this.send(socket, { r: 'hello', v: this.cfg.relayVersion, role: 'guest', link });
    this.send(host, { r: 'join', link });
    this.event('guest_join');
  }

  /** A frame from `socket`. */
  message(socket: Socket, text: string): void {
    const now = this.port.now();
    const c = this.conns.get(socket);
    this.counts.requests++;
    if (!c) return;
    this.lastActivity = now;
    if (text.length > this.cfg.limits.messageMaxBytes) { this.limit('size'); return this.drop(socket, 'limit'); }
    if (!c.bucket.take(now)) {
      this.limit('rate');
      if (++c.strikes >= STRIKES) this.drop(socket, 'limit');
      return;
    }
    if (c.role === 'host') this.fromHost(socket, text); else this.fromGuest(socket, c, text);
    if (now - this.lastReport >= this.cfg.monitor.reportMs) this.flush();
  }

  /** `socket` closed. The host leaving ends the room. */
  disconnect(socket: Socket): void {
    const c = this.conns.get(socket);
    if (!c) return;
    this.conns.delete(socket);
    if (c.role === 'host') return this.end('host_left');
    const host = this.host;
    if (host) this.send(host, { r: 'gone', link: c.link! });
    this.event('guest_leave');
  }

  /** Closed from the monitor (ADR-0015 decision 17): everyone in it is told. */
  remove(): void {
    this.end('removed');
  }

  /** Called now and then (an alarm, a timer): closes an idle or old room, reports. */
  tick(): void {
    if (this.over) return;
    const now = this.port.now();
    if (now - this.state.createdAt >= this.cfg.limits.roomMaxMs) return this.end('expired');
    if (now - this.lastActivity >= this.cfg.limits.roomIdleMs) return this.end('idle');
    if (now - this.lastReport >= this.cfg.monitor.reportMs) this.flush();
    this.passList(now);
  }

  /** When the room next needs a tick: a report due, a listing waiting, the idle limit, or the age limit. */
  nextTick(): number {
    const l = this.cfg.limits;
    let next = Math.min(this.state.createdAt + l.roomMaxMs, this.lastActivity + l.roomIdleMs);
    if (this.pending) next = Math.min(next, this.lastReport + this.cfg.monitor.reportMs);
    if (this.waitingList !== undefined) next = Math.min(next, this.lastList + this.cfg.lobby.listMinMs);
    return next;
  }

  /** True when counts or events wait for the next report. */
  get pending(): boolean {
    return this.events.length > 0 || this.counts.requests > 0;
  }

  /** Reports now, and the room as it is. */
  flush(): void {
    const now = this.port.now();
    this.port.report({ room: this.state.code, at: now, counts: this.counts, events: this.events, live: this.over ? null : this.live() });
    this.counts = noCounts();
    this.events = [];
    this.lastReport = now;
  }

  private fromHost(socket: Socket, text: string): void {
    const f = parseHostFrame(text);
    if (!f) { this.event('error', 'bad_frame'); return this.drop(socket, 'bad_frame'); }
    if (f.r === 'note') return this.event(f.kind, f.players === undefined ? undefined : String(f.players));
    if (f.r === 'list') { this.waitingList = f.listing; return this.passList(this.port.now()); }
    const target = this.guest(f.link);
    if (!target) return; // the guest has just left: nothing to deliver
    const [gs, gc] = target;
    switch (f.r) {
      case 'm': return this.relay(gs, { r: 'm', m: f.m });
      case 'sig': return this.relay(gs, { r: 'sig', s: f.s });
      case 'direct': return this.relay(gs, { r: 'direct' });
      case 'drop': gs.close(NORMAL, 'dropped'); return this.disconnect(gs);
      case 'path': return this.setPath(gs, gc, f.path);
    }
  }

  private fromGuest(socket: Socket, c: Conn, text: string): void {
    const f = parseGuestFrame(text);
    if (!f) { this.event('error', 'bad_frame'); return this.drop(socket, 'bad_frame'); }
    const host = this.host;
    if (!host) return;
    const link = c.link!;
    if (f.r === 'm') this.relay(host, { r: 'm', link, m: f.m });
    else if (f.r === 'sig') this.relay(host, { r: 'sig', link, s: f.s });
    else this.relay(host, { r: 'direct', link });
  }

  /**
   * Passes the waiting listing to the hub when its turn has come: at most one every
   * `list_min_seconds`, so a host cannot keep the hub busy; the latest one wins.
   */
  private passList(now: number): void {
    if (this.waitingList === undefined || now - this.lastList < this.cfg.lobby.listMinMs) return;
    this.port.list(this.waitingList);
    this.waitingList = undefined;
    this.lastList = now;
  }

  /** The host says a guest's link is direct, stays on the relay, or fell back to it. */
  private setPath(socket: Socket, c: Conn, path: LinkPath): void {
    if (c.path === path) return;
    const was = c.path;
    const next = { ...c, path };
    this.conns.set(socket, next);
    this.port.tag(socket, { role: next.role, link: next.link, path });
    this.event(path === 'direct' ? 'path_direct' : was === 'direct' ? 'path_fallback' : 'path_relay');
  }

  private relay(to: Socket, frame: ServerFrame): void {
    const text = JSON.stringify(frame);
    this.counts.relayed++;
    this.counts.bytes += text.length;
    to.send(text);
  }

  private end(reason: CloseReason): void {
    if (this.over) return;
    this.over = true;
    for (const s of [...this.conns.keys()]) this.refuse(s, reason);
    this.conns.clear();
    this.event('room_close', reason);
    this.flush();
    this.port.ended();
  }

  private add(socket: Socket, info: ConnInfo, now: number): void {
    this.conns.set(socket, this.conn(info, now));
    this.port.tag(socket, info);
  }

  private conn(info: ConnInfo, now: number): Conn {
    return { ...info, bucket: new Bucket(this.cfg.limits.messagesPerSecond, this.cfg.limits.burst, now), strikes: 0 };
  }

  /** Closes a connection that broke a rule, and forgets it as if it had left. */
  private drop(socket: Socket, reason: CloseReason): void {
    this.refuse(socket, reason);
    this.disconnect(socket);
  }

  private refuse(socket: Socket, reason: CloseReason): void {
    this.send(socket, { r: 'closed', reason });
    socket.close(reason === 'host_left' || reason === 'expired' || reason === 'idle' || reason === 'removed' ? NORMAL : POLICY, reason);
  }

  private send(socket: Socket, frame: ServerFrame): void {
    socket.send(JSON.stringify(frame));
  }

  private guest(link: string): [Socket, Conn] | null {
    for (const e of this.conns) if (e[1].link === link) return e;
    return null;
  }

  private guestCount(): number {
    let n = 0;
    for (const c of this.conns.values()) if (c.role === 'guest') n++;
    return n;
  }

  private live() {
    let guests = 0, direct = 0;
    for (const c of this.conns.values()) if (c.role === 'guest') { guests++; if (c.path === 'direct') direct++; }
    return { guests, direct, relay: guests - direct };
  }

  private limit(kind: string): void { this.event('limit', kind); }

  private event(kind: MonitorEventKind, detail?: string): void {
    this.events.push(detail === undefined ? { at: this.port.now(), kind } : { at: this.port.now(), kind, detail });
  }
}
