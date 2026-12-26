// The server's front door (ADR-0013): creating a room and opening a connection pass the limits
// per network and the daily ceiling; the rooms' reports reach the monitor. One hub for the
// whole server: on Node in the process, on Cloudflare in one Durable Object.

import type { ServerConfig } from './config';
import type { Ghosts } from './ghosts';
import { Gate, networkOf, type LimitKind } from './limits';
import type { Lobby } from './lobby';
import { noCounts } from './events';
import type { Monitor, OpenRoom } from './monitor';
import { newRoomCode, type Listing, type LobbiesAnswer } from './protocol';
import type { RoomReport, RoomState } from './room';

/** Where the hub gets random bytes (`crypto.getRandomValues` on both platforms). */
export type RandomBytes = (n: number) => Uint8Array;

const KEY_BYTES = 16;
const hex = (b: Uint8Array): string => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

export class Hub {
  private readonly gate: Gate;

  constructor(
    private readonly cfg: ServerConfig, readonly monitor: Monitor, private readonly random: RandomBytes, private readonly now: () => number,
    private readonly lobby: Lobby, readonly ghosts: Ghosts,
  ) {
    this.gate = new Gate(cfg.limits);
  }

  /**
   * A new room for `ip`: its state (code, host key), or the limit that refused it. `taken`
   * says whether a code is in use, for the rare clash.
   */
  createRoom(ip: string, taken: (code: string) => boolean = () => false): RoomState | { refused: LimitKind } {
    const now = this.now();
    // The ceiling is checked before this request is counted: `dailySoftLimit` rooms' worth, not one fewer.
    const busy = this.monitor.busy();
    this.monitor.add({ requests: 1 }, now);
    if (busy) return this.refuse('daily', now);
    let code = newRoomCode(this.random(this.cfg.codeLength));
    while (taken(code)) code = newRoomCode(this.random(this.cfg.codeLength));
    const limit = this.gate.room(networkOf(ip), code, now);
    if (limit) return this.refuse(limit, now);
    return { code, hostKey: hex(this.random(KEY_BYTES)), createdAt: now, nextLink: 1 };
  }

  /** May `ip` open a connection now? Null when yes, else the limit. */
  connect(ip: string): LimitKind | null {
    const now = this.now();
    const limit = this.gate.connect(networkOf(ip), now);
    if (limit) this.monitor.record({ at: now, kind: 'limit', detail: limit });
    return limit;
  }

  /** A room's report; a closed room frees its creator's slot and leaves the public list. */
  report(r: RoomReport): void {
    this.monitor.ingest(r);
    if (r.live === null) { this.gate.roomClosed(r.room); this.lobby.remove(r.room); }
  }

  /** Room `code` public with `listing`, or private (GDD 6 rule 3c). Counted as a request: it is one. */
  list(code: string, listing: Listing | null): void {
    this.monitor.add({ requests: 1 }, this.now());
    this.lobby.put(code, listing);
  }

  /** `GET /lobbies`: the public rooms someone can come into, and how many play now. Counted as a request. */
  lobbies(): LobbiesAnswer {
    this.monitor.add({ requests: 1 }, this.now());
    const live = this.monitor.live();
    return { rooms: this.lobby.rooms(), playing: { rooms: live.rooms, players: live.rooms + live.guests } };
  }

  /** Every open room for the monitor (ADR-0015 decision 16), with what a public one shows in the lobby. */
  rooms(): (OpenRoom & { readonly listing: Listing | null })[] {
    const listings = this.lobby.all();
    return this.monitor.rooms().map(r => ({ ...r, listing: listings.get(r.room) ?? null }));
  }

  /**
   * Takes room `code` off the monitor and the public list when nothing answers for it any more (its
   * server stopped without saying so). False when it was on neither.
   */
  forgetRoom(code: string): boolean {
    if (!this.monitor.rooms().some(r => r.room === code) && !this.lobby.all().has(code)) return false;
    const at = this.now();
    this.report({ room: code, at, counts: noCounts(), events: [{ at, kind: 'room_close', detail: 'removed' }], live: null });
    return true;
  }

  /** Housekeeping: old hours, expired windows, expired challenges. */
  sweep(): void {
    this.monitor.prune();
    this.ghosts.sweep();
    this.gate.sweep(this.now());
  }

  private refuse(limit: LimitKind, at: number): { refused: LimitKind } {
    this.monitor.record({ at, kind: 'limit', detail: limit });
    return { refused: limit };
  }
}
