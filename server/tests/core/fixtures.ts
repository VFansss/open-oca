// Shared fakes for the core's tests: sockets that record what they get, a clock to move by
// hand, an in-memory SQLite, and the configuration from server/config.json.
import { DatabaseSync } from 'node:sqlite';
import raw from '../../config.json';
import { mapServerConfig, type ServerConfig } from '../../src/core/config';
import type { Sql } from '../../src/core/monitor';
import type { Socket } from '../../src/core/room';

export const CONFIG: ServerConfig = mapServerConfig(raw);

/** A socket that keeps the frames it was sent and how it was closed. */
export class FakeSocket implements Socket {
  readonly sent: Record<string, unknown>[] = [];
  closed: { code: number; reason: string } | null = null;
  send(text: string): void { this.sent.push(JSON.parse(text)); }
  close(code: number, reason: string): void { this.closed = { code, reason }; }
  /** The last frame of type `r`. */
  last(r: string): Record<string, unknown> | undefined { return [...this.sent].reverse().find(f => f.r === r); }
}

/** A clock that only moves when told. */
export class Clock {
  constructor(public t = Date.UTC(2026, 11, 13, 10)) {}
  now = (): number => this.t;
  advance(ms: number): void { this.t += ms; }
}

/** SQLite in memory, through the monitor's port. */
export function memorySql(): Sql {
  const db = new DatabaseSync(':memory:');
  return { exec: (sql, ...params) => db.prepare(sql).all(...params) as Record<string, unknown>[] };
}

/** Random bytes from a counter: every code differs, and the tests repeat. */
export function counterBytes(): (n: number) => Uint8Array {
  let i = 0;
  return n => Uint8Array.from({ length: n }, () => i++ % 256);
}
