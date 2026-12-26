// Shared fakes for the core's tests: sockets that record what they get, a clock to move by
// hand, an in-memory SQLite, and the configuration from server/config.json.
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import raw from '../../config.json';
import { mapServerConfig, type ServerConfig } from '../../src/core/config';
import type { GhostNew, GhostQuestion } from '../../src/core/ghost-protocol';
import { Ghosts } from '../../src/core/ghosts';
import { Hub } from '../../src/core/hub';
import { Lobby } from '../../src/core/lobby';
import { Monitor, type Sql } from '../../src/core/monitor';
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

/** A hub with everything it needs on one in-memory database, a clock to move and fixed random bytes. */
export function makeHub(cfg: ServerConfig = CONFIG, random = counterBytes()) {
  const clock = new Clock(), sql = memorySql();
  const monitor = new Monitor(sql, cfg.monitor, clock.now);
  const lobby = new Lobby(sql, cfg.lobby, clock.now);
  const ghosts = new Ghosts(sql, cfg.ghosts, monitor, clock.now, random, digest, 'pepper');
  return { clock, sql, monitor, lobby, ghosts, hub: new Hub(cfg, monitor, random, clock.now, lobby, ghosts) };
}

/** SHA-256 in hex, as the adapters give it. */
export const digest = async (text: string): Promise<string> => createHash('sha256').update(text).digest('hex');

/** The `n`-th player's GUID. */
export const guid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Five questions; the right answer is shown at place 0, 1, 2, 3, 0. */
export const QUESTIONS: readonly GhostQuestion[] = [[0, 1, 2, 3], [3, 0, 1, 2], [2, 3, 0, 1], [1, 2, 3, 0], [0, 1, 2, 3]].map((order, i) => ({ id: `history-${i + 1}`, order }));
/** The moves that get them all right. */
export const ALL_RIGHT = '01230';

/** The body of `POST /ghosts`, as the game sends it. */
export function newGhost(change: Partial<GhostNew> = {}): GhostNew {
  return {
    guid: guid(1), name: 'Anna', figure: 'goose', game: '1.4', setup: 'openoca@1.0.0:quiz:quiz-challenge:openoca:p1~0a1b2c3d',
    questions: QUESTIONS, check: '0123456789abcdef', moves: ALL_RIGHT, ms: [1000, 2000, 3000, 4000, 5000], ...change,
  };
}
