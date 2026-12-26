// The monitor (ADR-0013 decision 5): counters per hour for `days` days, the last events, and
// the live view of the rooms open now. It stores through a SQL port, SQLite on both adapters
// (a Durable Object's storage, `node:sqlite`), so it is the same code on Cloudflare and Node.

import type { MonitorSettings } from './config';
import type { Counts, MonitorEvent, MonitorEventKind, RoomReport } from './events';

/** The one thing the monitor needs from a database. */
export interface Sql {
  exec(sql: string, ...params: (string | number | null)[]): Record<string, unknown>[];
  /** The bytes the database takes, when the platform says so. */
  size?(): number;
}

/** A room open now, from its last report. */
export interface OpenRoom {
  readonly room: string;
  readonly guests: number;
  readonly direct: number;
  readonly relay: number;
  /** When it last reported. */
  readonly at: number;
}

/** A range of the summary: today (by hour), the last 7 or 30 days (by day). UTC. */
export type Range = 'day' | '7d' | '30d';

/** Counters by metric name: `requests`, `relayed`, `bytes`, an event kind, `limit.rate`, … */
export type Totals = Record<string, number>;

/** The summary of a range: totals, and one bucket per hour (`day`) or per day. */
export interface Summary {
  readonly range: Range;
  readonly from: number;
  readonly to: number;
  readonly totals: Totals;
  readonly series: readonly { readonly at: number; readonly totals: Totals }[];
}

/** The rooms as they are now. */
export interface Live {
  readonly at: number;
  readonly rooms: number;
  readonly guests: number;
  readonly direct: number;
  readonly relay: number;
  /** Requests counted today (UTC), the provider's limit, the server's own ceiling. */
  readonly requestsToday: number;
  readonly providerLimit: number;
  readonly softLimit: number;
  /** The bytes the server's database takes; null when unknown. */
  readonly storage: number | null;
}

const HOUR = 3_600_000, DAY = 24 * HOUR;

const dayStart = (t: number): number => Math.floor(t / DAY) * DAY;
const hourOf = (t: number): number => Math.floor(t / HOUR);

export class Monitor {
  constructor(private readonly sql: Sql, private readonly cfg: MonitorSettings, private readonly now: () => number) {
    // The live view is stored too: on Cloudflare the hub is evicted when idle, and memory with it.
    sql.exec('CREATE TABLE IF NOT EXISTS live (room TEXT PRIMARY KEY, guests INTEGER NOT NULL, direct INTEGER NOT NULL, relay INTEGER NOT NULL, at INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS hourly (hour INTEGER NOT NULL, metric TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY (hour, metric))');
    sql.exec('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, detail TEXT)');
  }

  /** A room's report: its counts and events into the hour, its live view. */
  ingest(r: RoomReport): void {
    this.add(r.counts, r.at);
    for (const e of r.events) this.record(e);
    if (r.live) {
      this.sql.exec('INSERT INTO live (room, guests, direct, relay, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (room) DO UPDATE SET guests = excluded.guests, direct = excluded.direct, relay = excluded.relay, at = excluded.at',
        r.room, r.live.guests, r.live.direct, r.live.relay, r.at);
    } else {
      this.sql.exec('DELETE FROM live WHERE room = ?', r.room);
    }
  }

  /** Adds counters to the hour of `at` (the server's own requests, a report's counts). */
  add(counts: Partial<Counts> | Totals, at = this.now()): void {
    for (const [metric, n] of Object.entries(counts)) if (typeof n === 'number' && n) this.bump(metric, n, at);
  }

  /** Keeps one event: counted in its hour, and in the recent list. */
  record(e: MonitorEvent): void {
    this.bump(e.kind, 1, e.at);
    if (e.detail !== undefined && (e.kind === 'limit' || e.kind === 'room_close' || e.kind === 'error')) this.bump(`${e.kind}.${e.detail}`, 1, e.at);
    this.sql.exec('INSERT INTO events (at, kind, detail) VALUES (?, ?, ?)', e.at, e.kind, e.detail ?? null);
    this.sql.exec('DELETE FROM events WHERE id <= (SELECT MAX(id) FROM events) - ?', this.cfg.recentEvents);
  }

  /** Requests counted today, UTC: what the provider's daily limit is measured against. */
  requestsToday(): number {
    const from = hourOf(dayStart(this.now()));
    const row = this.sql.exec("SELECT COALESCE(SUM(value), 0) AS n FROM hourly WHERE metric = 'requests' AND hour >= ?", from)[0];
    return Number(row?.n ?? 0);
  }

  /** True when today's requests are past the server's own ceiling: no new rooms. */
  busy(): boolean {
    return this.requestsToday() >= this.cfg.dailySoftLimit;
  }

  /** The rooms open now, one by one, the last heard from first. */
  rooms(): OpenRoom[] {
    this.forgetLost();
    return this.sql.exec('SELECT room, guests, direct, relay, at FROM live ORDER BY at DESC, room').map(r => (
      { room: String(r.room), guests: Number(r.guests), direct: Number(r.direct), relay: Number(r.relay), at: Number(r.at) }));
  }

  /** The rooms open now, from their last reports. */
  live(): Live {
    const now = this.now();
    this.forgetLost();
    const row = this.sql.exec('SELECT COUNT(*) AS rooms, COALESCE(SUM(guests), 0) AS guests, COALESCE(SUM(direct), 0) AS direct, COALESCE(SUM(relay), 0) AS relay FROM live')[0] ?? {};
    const rooms = Number(row.rooms ?? 0), guests = Number(row.guests ?? 0), direct = Number(row.direct ?? 0), relay = Number(row.relay ?? 0);
    return { at: now, rooms, guests, direct, relay, requestsToday: this.requestsToday(), providerLimit: this.cfg.providerDailyRequests, softLimit: this.cfg.dailySoftLimit, storage: this.sql.size?.() ?? null };
  }

  /** Today by hour, or the last 7 or 30 days by day (today included). */
  summary(range: Range): Summary {
    const now = this.now();
    const days = range === 'day' ? 1 : range === '7d' ? 7 : 30;
    const from = dayStart(now) - (days - 1) * DAY;
    const step = range === 'day' ? HOUR : DAY;
    const rows = this.sql.exec('SELECT hour, metric, value FROM hourly WHERE hour >= ? ORDER BY hour', hourOf(from));
    const totals: Totals = {};
    const buckets = new Map<number, Totals>();
    for (let at = from; at <= now; at += step) buckets.set(at, {});
    for (const row of rows) {
      const metric = String(row.metric), value = Number(row.value);
      const at = from + Math.floor((Number(row.hour) * HOUR - from) / step) * step;
      totals[metric] = (totals[metric] ?? 0) + value;
      const b = buckets.get(at);
      if (b) b[metric] = (b[metric] ?? 0) + value;
    }
    return { range, from, to: now, totals, series: [...buckets].map(([at, t]) => ({ at, totals: t })) };
  }

  /** The last `n` events, newest first. */
  recent(n = 100): MonitorEvent[] {
    return this.sql.exec('SELECT at, kind, detail FROM events ORDER BY id DESC LIMIT ?', n).map(r => (
      r.detail === null ? { at: Number(r.at), kind: r.kind as MonitorEventKind } : { at: Number(r.at), kind: r.kind as MonitorEventKind, detail: String(r.detail) }));
  }

  /** Forgets the hours older than `days` days. */
  prune(): void {
    this.sql.exec('DELETE FROM hourly WHERE hour < ?', hourOf(dayStart(this.now()) - this.cfg.days * DAY));
  }

  /** A quiet room sends no report and is still open; one not heard from for longer than a room can live ended without saying so (a crash). */
  private forgetLost(): void {
    this.sql.exec('DELETE FROM live WHERE at < ?', this.now() - this.cfg.liveMs);
  }

  private bump(metric: string, n: number, at: number): void {
    this.sql.exec('INSERT INTO hourly (hour, metric, value) VALUES (?, ?, ?) ON CONFLICT (hour, metric) DO UPDATE SET value = value + excluded.value', hourOf(at), metric, n);
  }
}
