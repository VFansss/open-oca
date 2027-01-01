// The ghost challenges the server keeps (ADR-0015 decisions 6–9 and 15–17): the questions, the
// leaderboard and who has started, for `days` days, on the monitor's SQL port. It trusts nothing
// it receives: scores are counted here, a GUID is kept only as a hash, an attempt is taken in
// one write. After each `await` the state is read again, so two calls at once cannot both pass.

import type { GhostSettings } from './config';
import type { RandomBytes } from './hub';
import { networkOf, Window } from './limits';
import type { Monitor, Sql } from './monitor';
import { fits, rightOnes, type GhostChallenge, type GhostQuestion, type GhostRefusal, type GhostRequest, type GhostRow, type GhostRun, type GhostView } from './ghost-protocol';
import { newRoomCode } from './protocol';

/** SHA-256 of a text, in hex (`crypto.subtle` on both platforms). */
export type Digest = (text: string) => Promise<string>;

/** What an operation gives: its answer, or why not. */
export type GhostResult =
  | { readonly ok: 'new'; readonly code: string; readonly expires: number }
  | { readonly ok: 'view'; readonly view: GhostView }
  | { readonly ok: 'start'; readonly runs: readonly GhostRun[] }
  | { readonly refused: GhostRefusal };

/** A challenge in the monitor's list (decision 16). */
export interface GhostSummary {
  readonly code: string;
  readonly by: string;
  readonly game: string;
  readonly setup: string;
  readonly questions: number;
  readonly created: number;
  readonly expires: number;
  readonly started: number;
  readonly finished: number;
}

/** A challenge opened in the monitor: everything kept of it but the GUIDs' hashes. */
export interface GhostDetail extends GhostChallenge {
  readonly code: string;
  readonly created: number;
  readonly expires: number;
  readonly runs: readonly {
    /** What the monitor deletes it by; it says nothing of the player. */
    readonly id: string;
    readonly name: string; readonly figure: string; readonly by: boolean; readonly done: boolean; readonly hidden: boolean;
    readonly started: number; readonly ended: number | null;
    /** The time from start to finish by the server's clock, beside the one declared; null for who launched it. */
    readonly elapsed: number | null;
    readonly ok: string; readonly moves: string; readonly ms: readonly number[];
  }[];
}

const DAY = 86_400_000, MINUTE = 60_000;
/** How much longer than the server's clock a declared time may be: rounding and a slow last request. */
const CLOCK_MARGIN_MS = 5000;

type Row = Record<string, unknown>;

export class Ghosts {
  /** Requests a network made in the last minute; in memory, like the rooms' (ADR-0013 decision 4). */
  private readonly calls = new Window(MINUTE);

  /** `pepper`: a secret that is not in the database, so its copy says nothing about who called. */
  constructor(
    private readonly sql: Sql, private readonly cfg: GhostSettings, private readonly monitor: Monitor,
    private readonly now: () => number, private readonly random: RandomBytes, private readonly digest: Digest, private readonly pepper: string,
  ) {
    sql.exec('CREATE TABLE IF NOT EXISTS ghosts (code TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL, game TEXT NOT NULL, setup TEXT NOT NULL, questions TEXT NOT NULL, checksum TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS ghost_runs (code TEXT NOT NULL, player TEXT NOT NULL, launcher INTEGER NOT NULL, name TEXT NOT NULL, figure TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER, ok TEXT, moves TEXT, ms TEXT, hidden INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (code, player))');
    // Existing databases created before `hidden` existed gain the column in place.
    const cols = sql.exec('PRAGMA table_info(ghost_runs)').map(c => String(c.name));
    if (!cols.includes('hidden')) sql.exec('ALTER TABLE ghost_runs ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');
    // Whose ghost the monitor deleted: only the hash, so that their one attempt stays used (decision 17).
    sql.exec('CREATE TABLE IF NOT EXISTS ghost_removed (code TEXT NOT NULL, player TEXT NOT NULL, PRIMARY KEY (code, player))');
    sql.exec('CREATE INDEX IF NOT EXISTS ghosts_by_expiry ON ghosts (expires)');
    // How many a network created or started today: a hash that changes every day, deleted the day after.
    sql.exec('CREATE TABLE IF NOT EXISTS ghost_quota (day INTEGER NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, key))');
  }

  /** One request, from address `ip`. */
  async handle(r: GhostRequest, ip: string): Promise<GhostResult> {
    const net = networkOf(ip), now = this.now();
    this.monitor.add({ requests: 1 }, now);
    if (this.calls.count(net, now) >= this.cfg.callsPerIpPerMinute) return this.refuse('rate');
    this.calls.add(net, now);
    const result = await (r.op === 'new' ? this.create(r.body, net) : r.op === 'start' ? this.start(r.code, r.body, net)
      : r.op === 'finish' ? this.finish(r.code, r.body) : this.read(r.code, r.op === 'board' ? r.body.guid : null));
    return 'refused' in result ? this.refuse(result.refused) : result;
  }

  /** A request turned away before it got here (its size, its shape): counted like the others. */
  refuse(why: GhostRefusal): { readonly refused: GhostRefusal } {
    // Counters only: a flood of refusals must not push the real events out of the recent list.
    this.monitor.add({ ghost_refused: 1, [`ghost_refused.${why}`]: 1 });
    return { refused: why };
  }

  /** Deletes the challenges past their time, with everybody's answers. Gives how many. */
  sweep(): number {
    const now = this.now();
    this.calls.sweep(now);
    this.sql.exec('DELETE FROM ghost_quota WHERE day < ?', dayOf(now));
    const n = Number(this.sql.exec('SELECT COUNT(*) AS n FROM ghosts WHERE expires <= ?', now)[0].n);
    if (n === 0) return 0;
    for (const t of ['ghost_runs', 'ghost_removed']) this.sql.exec(`DELETE FROM ${t} WHERE code IN (SELECT code FROM ghosts WHERE expires <= ?)`, now);
    this.sql.exec('DELETE FROM ghosts WHERE expires <= ?', now);
    this.monitor.record({ at: now, kind: 'ghost_expired', detail: String(n) });
    return n;
  }

  /** When the next challenge expires, or null: the Cloudflare hub sets its alarm on it. */
  nextExpiry(): number | null {
    const at = this.sql.exec('SELECT MIN(expires) AS at FROM ghosts')[0]?.at;
    return at === null || at === undefined ? null : Number(at);
  }

  /** How many challenges are alive. */
  alive(): number {
    return Number(this.sql.exec('SELECT COUNT(*) AS n FROM ghosts WHERE expires > ?', this.now())[0].n);
  }

  /** The challenges alive, newest first, for the monitor. */
  list(limit: number): GhostSummary[] {
    return this.sql.exec(
      `SELECT g.code, g.game, g.setup, g.questions, g.created, g.expires, COUNT(r.player) AS started, COUNT(r.ended) AS finished, MAX(CASE WHEN r.launcher = 1 THEN r.name END) AS by_name
       FROM ghosts g LEFT JOIN ghost_runs r ON r.code = g.code WHERE g.expires > ? GROUP BY g.code ORDER BY g.created DESC, g.code LIMIT ?`, this.now(), limit,
    ).map(g => ({
      code: String(g.code), by: String(g.by_name ?? ''), game: String(g.game), setup: String(g.setup), questions: (JSON.parse(String(g.questions)) as unknown[]).length,
      created: Number(g.created), expires: Number(g.expires), started: Number(g.started), finished: Number(g.finished),
    }));
  }

  /** One challenge with all its ghosts, for the monitor; null when it is not there. */
  detail(code: string): GhostDetail | null {
    const g = this.challenge(code);
    if (!g) return null;
    return {
      ...g, runs: this.runs(code).map(r => {
        const ended = r.ended === null ? null : Number(r.ended), by = Number(r.launcher) === 1;
        return {
          id: runId(r), name: String(r.name), figure: String(r.figure), by, done: ended !== null, hidden: Number(r.hidden) === 1, started: Number(r.started), ended,
          elapsed: ended === null || by ? null : ended - Number(r.started), ok: String(r.ok ?? ''), moves: String(r.moves ?? ''), ms: timesOf(r),
        };
      }),
    };
  }

  /** The monitor deletes a challenge, with everybody's answers (decision 17). False when it is not there. */
  remove(code: string): boolean {
    if (!this.challenge(code)) return false;
    for (const t of ['ghost_runs', 'ghost_removed', 'ghosts']) this.sql.exec(`DELETE FROM ${t} WHERE code = ?`, code);
    this.monitor.record({ at: this.now(), kind: 'ghost_deleted', detail: 'challenge' });
    return true;
  }

  /**
   * The monitor hides or shows one ghost of a challenge (including the launcher): a hidden ghost
   * stays in the database so the attempt stays used, but leaves the leaderboard and the ghosts
   * sent to players who start.
   */
  setRunHidden(code: string, id: string, hidden: boolean): boolean {
    const run = this.challenge(code) && this.runs(code).find(r => runId(r) === id);
    if (!run) return false;
    this.sql.exec('UPDATE ghost_runs SET hidden = ? WHERE code = ? AND player = ?', hidden ? 1 : 0, code, String(run.player));
    this.monitor.record({ at: this.now(), kind: hidden ? 'ghost_hidden' : 'ghost_shown', detail: 'ghost' });
    return true;
  }

  /**
   * The monitor deletes one ghost of a challenge: name, answers and times. Its player has still used
   * the attempt. The launcher's goes only with the challenge, which carries their name.
   */
  removeRun(code: string, id: string): 'deleted' | 'not_found' | 'launcher' {
    const run = this.challenge(code) && this.runs(code).find(r => runId(r) === id);
    if (!run) return 'not_found';
    if (Number(run.launcher) === 1) return 'launcher';
    this.sql.exec('INSERT INTO ghost_removed (code, player) VALUES (?, ?)', code, String(run.player));
    this.sql.exec('DELETE FROM ghost_runs WHERE code = ? AND player = ?', code, String(run.player));
    this.monitor.record({ at: this.now(), kind: 'ghost_deleted', detail: 'ghost' });
    return 'deleted';
  }

  // ── The operations ───────────────────────────────────────────────────────────────

  /** Decision 6: a challenge played by who launches it gets its code. */
  private async create(b: Extract<GhostRequest, { op: 'new' }>['body'], net: string): Promise<GhostResult> {
    if (this.monitor.busy()) return { refused: 'daily' };
    const quota = await this.quotaKey('new', net);
    for (;;) {
      const code = newRoomCode(this.random(this.cfg.codeLength));
      const player = await this.playerKey(code, b.guid);
      // From here to the end nothing waits: what is checked is still true when it is written.
      if (this.sql.exec('SELECT code FROM ghosts WHERE code = ?', code).length > 0) continue;
      const now = this.now(), expires = now + this.cfg.lifeMs;
      if (Number(this.sql.exec('SELECT COUNT(*) AS n FROM ghosts')[0].n) >= this.cfg.maxTotal) return { refused: 'total' };
      if (!this.spend(quota, this.cfg.newPerIpPerDay)) return { refused: 'per_day' };
      this.sql.exec('INSERT INTO ghosts (code, created, expires, game, setup, questions, checksum) VALUES (?, ?, ?, ?, ?, ?, ?)', code, now, expires, b.game, b.setup, JSON.stringify(b.questions), b.check);
      this.sql.exec('INSERT INTO ghost_runs (code, player, launcher, name, figure, started, ended, ok, moves, ms) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)',
        code, player, b.name, b.figure, now, now, rightOnes(b.questions, b.moves), b.moves, JSON.stringify(b.ms));
      this.monitor.record({ at: now, kind: 'ghost_new' });
      return { ok: 'new', code, expires };
    }
  }

  /** Decision 8: the attempt is taken now, once per GUID; who starts gets the ghosts to run against. */
  private async start(code: string, b: Extract<GhostRequest, { op: 'start' }>['body'], net: string): Promise<GhostResult> {
    const [player, quota] = [await this.playerKey(code, b.guid), await this.quotaKey('start', net)];
    if (!this.challenge(code)) return { refused: 'not_found' };
    const runs = this.runs(code);
    if (runs.some(r => r.player === player) || this.sql.exec('SELECT player FROM ghost_removed WHERE code = ? AND player = ?', code, player).length > 0) return { refused: 'already_played' };
    if (runs.length >= this.cfg.playersMax) return { refused: 'full' };
    if (!this.spend(quota, this.cfg.startsPerIpPerDay)) return { refused: 'per_day' };
    const now = this.now();
    this.sql.exec('INSERT INTO ghost_runs (code, player, launcher, name, figure, started) VALUES (?, ?, 0, ?, ?, ?)', code, player, b.name, b.figure, now);
    this.monitor.record({ at: now, kind: 'ghost_start' });
    return {
      ok: 'start', runs: runs.filter(r => r.ended !== null && Number(r.hidden) === 0).map(r => ({
        name: String(r.name), figure: String(r.figure), ok: String(r.ok), ms: timesOf(r), at: Number(r.ended), ...(Number(r.launcher) === 1 ? { by: true as const } : {}),
      })),
    };
  }

  /** Decisions 7 and 15: the result of an attempt started here, once. The same one again (its answer was lost on the way) gets the same leaderboard. */
  private async finish(code: string, b: Extract<GhostRequest, { op: 'finish' }>['body']): Promise<GhostResult> {
    const player = await this.playerKey(code, b.guid);
    const g = this.challenge(code);
    if (!g) return { refused: 'not_found' };
    const run = this.sql.exec('SELECT * FROM ghost_runs WHERE code = ? AND player = ?', code, player)[0];
    if (!run) return { refused: 'not_started' };
    const ms = JSON.stringify(b.ms);
    if (run.ended !== null) return run.moves === b.moves && run.ms === ms ? { ok: 'view', view: this.view(g, player) } : { refused: 'already_played' };
    if (!fits(g.questions, b)) return { refused: 'bad_request' };
    const now = this.now();
    if (b.ms.reduce((x, y) => x + y, 0) > now - Number(run.started) + CLOCK_MARGIN_MS) return { refused: 'time' };
    this.sql.exec('UPDATE ghost_runs SET ended = ?, ok = ?, moves = ?, ms = ? WHERE code = ? AND player = ? AND ended IS NULL', now, rightOnes(g.questions, b.moves), b.moves, ms, code, player);
    this.monitor.record({ at: now, kind: 'ghost_finish' });
    return { ok: 'view', view: this.view(g, player) };
  }

  private async read(code: string, guid: string | null): Promise<GhostResult> {
    const player = guid === null ? null : await this.playerKey(code, guid);
    const g = this.challenge(code);
    return g ? { ok: 'view', view: this.view(g, player) } : { refused: 'not_found' };
  }

  // ── Internals ────────────────────────────────────────────────────────────────────

  /** The leaderboard for `player`: everybody's choices only when this player has finished (decision 7). */
  private view(g: GhostChallenge & { readonly code: string; readonly created: number; readonly expires: number }, player: string | null): GhostView {
    const runs = this.runs(g.code);
    const open = player !== null && runs.some(r => r.player === player && r.ended !== null);
    const board = runs.filter(r => Number(r.hidden) === 0).map((r): GhostRow => {
      const done = r.ended !== null, ok = String(r.ok ?? ''), ms = timesOf(r);
      return {
        name: String(r.name), figure: String(r.figure), done, score: ok.replaceAll('0', '').length, ms: ms.reduce((a, b) => a + b, 0), at: Number(done ? r.ended : r.started),
        ...(Number(r.launcher) === 1 ? { by: true as const } : {}), ...(player !== null && r.player === player ? { you: true as const } : {}),
        ...(open && done ? { answers: { ok, moves: String(r.moves), ms } } : {}),
      };
    });
    return { ...g, board };
  }

  /** A challenge still alive, or null: past its time it is gone, swept or not. */
  private challenge(code: string): (GhostChallenge & { readonly code: string; readonly created: number; readonly expires: number }) | null {
    const g = this.sql.exec('SELECT * FROM ghosts WHERE code = ? AND expires > ?', code, this.now())[0];
    return g ? {
      code, created: Number(g.created), expires: Number(g.expires), game: String(g.game), setup: String(g.setup),
      questions: JSON.parse(String(g.questions)) as GhostQuestion[], check: String(g.checksum),
    } : null;
  }

  private runs(code: string): Row[] {
    return this.sql.exec('SELECT rowid AS id, * FROM ghost_runs WHERE code = ? ORDER BY launcher DESC, started, player', code);
  }

  /** A player as the database knows them: a hash tied to the challenge, so a copy lets nobody play as them nor follow them across challenges. */
  private playerKey(code: string, guid: string): Promise<string> {
    return this.digest(`player|${code}|${guid}`);
  }

  private quotaKey(what: 'new' | 'start', net: string): Promise<string> {
    return this.digest(`quota|${this.pepper}|${dayOf(this.now())}|${what}|${net}`);
  }

  /** Takes one of the `max` a day of a network; false when they are over. */
  private spend(key: string, max: number): boolean {
    const day = dayOf(this.now());
    if (Number(this.sql.exec('SELECT n FROM ghost_quota WHERE day = ? AND key = ?', day, key)[0]?.n ?? 0) >= max) return false;
    this.sql.exec('INSERT INTO ghost_quota (day, key, n) VALUES (?, ?, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1', day, key);
    return true;
  }
}

/** A row's number and when it began: SQLite may give a deleted row's number to the next one. */
const runId = (r: Row): string => `${Number(r.id)}-${Number(r.started)}`;
const dayOf = (t: number): number => Math.floor(t / DAY);
const timesOf = (r: Row): number[] => (r.ms === null || r.ms === undefined ? [] : JSON.parse(String(r.ms)) as number[]);
