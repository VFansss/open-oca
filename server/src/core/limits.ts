// The server's limits per network and per link (ADR-0013 decision 4). An IP is a key in these
// counters, in memory and only for its window; it is never stored or reported.

import type { Limits } from './config';

/** Which limit stopped a request. */
export type LimitKind = 'rooms_per_hour' | 'open_rooms' | 'connections' | 'rate' | 'size' | 'guests' | 'daily';

const HOUR = 3_600_000, MINUTE = 60_000;

/**
 * The network an address belongs to, the key of every limit: an IPv4 address, or the first 64
 * bits of an IPv6 one, since one home or one phone can use every address inside them.
 */
export function networkOf(ip: string): string {
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (v4) return v4[1];
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('%')[0].toLowerCase().split('::');
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${all.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** Times in a sliding window, per key. */
export class Window {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly ms: number) {}

  /** How many hits `key` has in the window ending at `now`. */
  count(key: string, now: number): number {
    const list = (this.hits.get(key) ?? []).filter(t => t > now - this.ms);
    if (list.length) this.hits.set(key, list); else this.hits.delete(key);
    return list.length;
  }

  add(key: string, now: number): void {
    const list = this.hits.get(key) ?? [];
    list.push(now);
    this.hits.set(key, list);
  }

  /** Drops keys with nothing left in the window, so the map does not grow. */
  sweep(now: number): void {
    for (const key of [...this.hits.keys()]) this.count(key, now);
  }
}

/**
 * The limits per network: rooms created in an hour, rooms open at once, connections in a
 * minute. On Node one gate sees everything; on Cloudflare the adapter uses the platform's
 * rate limiter for the same windows.
 */
export class Gate {
  private readonly rooms = new Window(HOUR);
  private readonly connections = new Window(MINUTE);
  private readonly open = new Map<string, number>();
  /** Who created each open room, to count it down when it closes. Memory only. */
  private readonly owners = new Map<string, string>();

  constructor(private readonly limits: Limits) {}

  /** May `ip` create room `code` now? Null when yes (and it is counted), else the limit. */
  room(ip: string, code: string, now: number): LimitKind | null {
    if (this.rooms.count(ip, now) >= this.limits.roomsPerIpPerHour) return 'rooms_per_hour';
    if ((this.open.get(ip) ?? 0) >= this.limits.openRoomsPerIp) return 'open_rooms';
    this.rooms.add(ip, now);
    this.open.set(ip, (this.open.get(ip) ?? 0) + 1);
    this.owners.set(code, ip);
    return null;
  }

  /** Room `code` has closed: its creator may open another. */
  roomClosed(code: string): void {
    const ip = this.owners.get(code);
    if (ip === undefined) return;
    this.owners.delete(code);
    const n = (this.open.get(ip) ?? 0) - 1;
    if (n > 0) this.open.set(ip, n); else this.open.delete(ip);
  }

  /** May `ip` open a connection now? Null when yes (and it is counted), else the limit. */
  connect(ip: string, now: number): LimitKind | null {
    if (this.connections.count(ip, now) >= this.limits.connectionsPerIpPerMinute) return 'connections';
    this.connections.add(ip, now);
    return null;
  }

  /** Forgets the windows that have run out. */
  sweep(now: number): void {
    this.rooms.sweep(now);
    this.connections.sweep(now);
  }
}

/** A link's messages: `burst` at once, then `perSecond` (a token bucket). */
export class Bucket {
  private tokens: number;
  private at: number;

  constructor(private readonly perSecond: number, private readonly burst: number, now: number) {
    this.tokens = burst;
    this.at = now;
  }

  /** Takes one message at `now`; false when the link is over its rate. */
  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.perSecond);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
