// The ghost challenge's messages (ADR-0015 decisions 6–10 and 15; GDD 33): what the game sends to
// `/ghosts` and what it gets back, every field checked for shape, length and values. No
// dependencies: the game imports this file as it is.

/** GDD 33 rule 2: a drawn question, and the pack index of the answer shown at each place (0 is the right one). */
export interface GhostQuestion {
  readonly id: string;
  readonly order: readonly number[];
}

/** What somebody answered: a character a question (`0`–`3` the place chosen, `-` out of time) and the milliseconds each took. */
export interface GhostAnswers {
  readonly moves: string;
  readonly ms: readonly number[];
}

/** Who plays: the browser's random GUID, which works as a password and never leaves the server again. */
export interface GhostPlayer {
  readonly guid: string;
  readonly name: string;
  /** The pawn: the pack figure's id, or `arch-<n>` for one of the game's own. */
  readonly figure: string;
}

/** What makes a challenge the same for everyone. */
export interface GhostChallenge {
  /** The game's version, `major.minor` (ADR-0015 decision 11). */
  readonly game: string;
  /** The setup code: pack, Mode, Ruleset, theme (GDD 14 rule 27). */
  readonly setup: string;
  readonly questions: readonly GhostQuestion[];
  /** The fingerprint of those questions in the pack's base language (decision 10). */
  readonly check: string;
}

/** `POST /ghosts`: a challenge played by who launches it. */
export type GhostNew = GhostChallenge & GhostPlayer & GhostAnswers;

/** A request under `/ghosts`, already checked. */
export type GhostRequest =
  | { readonly op: 'new'; readonly body: GhostNew }
  | { readonly op: 'read'; readonly code: string }
  | { readonly op: 'start'; readonly code: string; readonly body: GhostPlayer }
  | { readonly op: 'finish'; readonly code: string; readonly body: GhostAnswers & { readonly guid: string } }
  | { readonly op: 'board'; readonly code: string; readonly body: { readonly guid: string } };

/** A row of the leaderboard. The game ranks them: the server knows no rule. */
export interface GhostRow {
  readonly name: string;
  readonly figure: string;
  /** False: started and never finished. */
  readonly done: boolean;
  /** Right answers, counted by the server from the choices. */
  readonly score: number;
  /** The whole answering time, in milliseconds. */
  readonly ms: number;
  /** When it finished, or started when it has not. */
  readonly at: number;
  /** The row of who launched the challenge. */
  readonly by?: true;
  /** The row of who asks. */
  readonly you?: true;
  /** Question by question; only for someone who has finished (decision 7). */
  readonly answers?: { readonly ok: string; readonly moves: string; readonly ms: readonly number[] };
}

/** `GET /ghosts/<code>`, `…/board` and `…/finish`: a challenge and its leaderboard, in order of arrival. */
export interface GhostView extends GhostChallenge {
  readonly code: string;
  readonly created: number;
  readonly expires: number;
  readonly board: readonly GhostRow[];
}

/** A ghost as who starts gets it: right or wrong and times, never the choices. */
export interface GhostRun {
  readonly name: string;
  readonly figure: string;
  readonly ok: string;
  readonly ms: readonly number[];
  readonly at: number;
  readonly by?: true;
}

/** Why the server refuses. */
export type GhostRefusal =
  /** Never there, or deleted: the same answer, so nobody learns which. */
  | 'not_found'
  | 'already_played' | 'not_started' | 'full'
  /** More answering time than has passed since the start. */
  | 'time'
  /** Too many from this network, today or this minute. */
  | 'per_day' | 'rate'
  /** The server's own ceilings. */
  | 'daily' | 'total'
  | 'bad_request' | 'size';

/** The bounds of a challenge's questions (GDD 33, Tuning Knobs). */
export const QUESTIONS_MIN = 5, QUESTIONS_MAX = 40;
/** A question open longer than this is not a time anybody took. */
export const QUESTION_MS_MAX = 600_000;

const ID = /^[a-z0-9_-]{1,40}$/;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const GAME = /^(?:0|[1-9]\d{0,2})\.(?:0|[1-9]\d{0,2})$/;
const SETUP = /^[a-z0-9_-]{3,40}@\d{1,4}\.\d{1,4}\.\d{1,4}:[a-z0-9_-]{1,40}:[a-z0-9_-]{1,40}:[a-z0-9_-]{1,40}:p1~[0-9a-f]{8,16}$/;
const CHECK = /^[0-9a-f]{16}$/;
const MOVES = /^[0-3-]+$/;
const PATH = /^\/ghosts(?:\/([2-9A-HJKMNP-Z]{4,12})(?:\/(start|finish|board))?)?$/;

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const only = (v: Obj, keys: readonly string[]): boolean => Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const matches = (v: unknown, re: RegExp): v is string => typeof v === 'string' && re.test(v);

/** Where a request under `/ghosts` goes, before its body is read; null when the path is not one. */
export function ghostRoute(method: string, path: string): { readonly op: GhostRequest['op']; readonly code: string } | null {
  const m = PATH.exec(path);
  if (!m) return null;
  const code = m[1] ?? '';
  if (method === 'GET') return code && !m[2] ? { op: 'read', code } : null;
  if (method !== 'POST') return null;
  if (!code) return { op: 'new', code };
  return m[2] ? { op: m[2] as 'start' | 'finish' | 'board', code } : null;
}

/** The request of a route with its body, checked field by field: an unknown field refuses it too. Null when it is not one. */
export function parseGhostRequest(route: { readonly op: GhostRequest['op']; readonly code: string }, text: string, nameMax: number): GhostRequest | null {
  if (route.op === 'read') return { op: 'read', code: route.code };
  let v: unknown;
  try { v = JSON.parse(text); } catch { return null; }
  if (!isObject(v) || !matches(v.guid, GUID)) return null;
  const guid = v.guid, { op, code } = route;
  if (op === 'board') return only(v, ['guid']) ? { op, code, body: { guid } } : null;
  if (op === 'finish') {
    const a = only(v, ['guid', 'moves', 'ms']) ? answers(v) : null;
    return a ? { op, code, body: { guid, ...a } } : null;
  }
  const name = cleanName(v.name, nameMax), figure = v.figure;
  if (name === null || (figure !== '' && !matches(figure, ID))) return null;
  if (op === 'start') return only(v, ['guid', 'name', 'figure']) ? { op, code, body: { guid, name, figure } } : null;
  if (!only(v, ['guid', 'name', 'figure', 'game', 'setup', 'questions', 'check', 'moves', 'ms'])) return null;
  const list = questions(v.questions), a = answers(v);
  if (!matches(v.game, GAME) || !matches(v.setup, SETUP) || !matches(v.check, CHECK) || !list || !a || !fits(list, a)) return null;
  return { op, body: { guid, name, figure, game: v.game, setup: v.setup, questions: list, check: v.check, ...a } };
}

/** Whether answers are for these questions: one each, at a place the question has. */
export function fits(list: readonly GhostQuestion[], a: GhostAnswers): boolean {
  return a.moves.length === list.length && list.every((q, i) => a.moves[i] === '-' || Number(a.moves[i]) < q.order.length);
}

/** Right (`1`) or wrong (`0`), question by question: the right answer is the pack's first, wherever it was shown. */
export function rightOnes(list: readonly GhostQuestion[], moves: string): string {
  return list.map((q, i) => (moves[i] !== '-' && q.order[Number(moves[i])] === 0 ? '1' : '0')).join('');
}

/**
 * A name to show: one line, no control, invisible or direction-changing characters, no towers of
 * accents, at most `max` characters. Null when nothing is left. What it may still hold, `<` or `"`,
 * is text for whoever shows it to escape.
 */
export function cleanName(v: unknown, max: number): string | null {
  if (typeof v !== 'string' || v.length > 400) return null;
  const s = v.normalize('NFC').replace(/\s+/gu, ' ').replace(/[\p{C}\u115F\u1160\u2800\u3164\uFFA0]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
  return [...s].slice(0, max).join('').trim() || null;
}

// ── The game's side: what the server answered, checked field by field like what it receives ──

/** The most a name takes in an answer: a server may allow longer ones than this one does. */
const NAME_READ_MAX = 40;
const CODE = /^[2-9A-HJKMNP-Z]{4,12}$/;
const OK = /^[01]+$/;
const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** The answer to `POST /ghosts`: the new challenge's code and when it is deleted. */
export function parseGhostCreated(v: unknown): { readonly code: string; readonly expires: number } | null {
  return isObject(v) && matches(v.code, CODE) && count(v.expires) ? { code: v.code, expires: v.expires } : null;
}

/** The answer to `…/start`: the ghosts of a challenge of `n` questions; null when it is not one. */
export function parseGhostRuns(v: unknown, n: number): GhostRun[] | null {
  if (!isObject(v) || !Array.isArray(v.runs)) return null;
  const out: GhostRun[] = [];
  for (const r of v.runs as unknown[]) {
    if (!isObject(r)) return null;
    const who = person(r), ms = times(r.ms, n);
    if (!who || !ms || !matches(r.ok, OK) || r.ok.length !== n || !count(r.at)) return null;
    out.push({ ...who, ok: r.ok, ms, at: r.at, ...(r.by === true ? { by: true as const } : {}) });
  }
  return out;
}

/** A challenge with its leaderboard, or null when it is not one. */
export function parseGhostView(v: unknown): GhostView | null {
  if (!isObject(v) || !matches(v.code, CODE) || !matches(v.game, GAME) || !matches(v.setup, SETUP) || !matches(v.check, CHECK)) return null;
  const list = questions(v.questions);
  if (!list || !count(v.created) || !count(v.expires) || !Array.isArray(v.board)) return null;
  const board: GhostRow[] = [];
  for (const r of v.board as unknown[]) {
    const row = isObject(r) ? boardRow(r, list.length) : null;
    if (!row) return null;
    board.push(row);
  }
  return { code: v.code, game: v.game, setup: v.setup, questions: list, check: v.check, created: v.created, expires: v.expires, board };
}

function boardRow(r: Obj, n: number): GhostRow | null {
  const who = person(r);
  if (!who || typeof r.done !== 'boolean' || !count(r.score) || r.score > n || !count(r.ms) || !count(r.at)) return null;
  const row: GhostRow = { ...who, done: r.done, score: r.score, ms: r.ms, at: r.at, ...(r.by === true ? { by: true as const } : {}), ...(r.you === true ? { you: true as const } : {}) };
  if (r.answers === undefined) return row;
  if (!isObject(r.answers)) return null;
  const { ok, moves } = r.answers, ms = times(r.answers.ms, n);
  if (!ms || !matches(ok, OK) || ok.length !== n || !matches(moves, MOVES) || moves.length !== n) return null;
  return { ...row, answers: { ok, moves, ms } };
}

function person(r: Obj): { readonly name: string; readonly figure: string } | null {
  const name = cleanName(r.name, NAME_READ_MAX), figure = r.figure;
  return name !== null && (figure === '' || matches(figure, ID)) ? { name, figure } : null;
}

function times(v: unknown, n: number): number[] | null {
  return Array.isArray(v) && v.length === n && (v as unknown[]).every(t => count(t) && t <= QUESTION_MS_MAX) ? v as number[] : null;
}

// ── Internals ──────────────────────────────────────────────────────────────────────

function questions(v: unknown): GhostQuestion[] | null {
  if (!Array.isArray(v) || v.length < QUESTIONS_MIN || v.length > QUESTIONS_MAX) return null;
  const out: GhostQuestion[] = [];
  for (const q of v as unknown[]) {
    if (!isObject(q) || !only(q, ['id', 'order']) || !matches(q.id, ID) || !Array.isArray(q.order)) return null;
    const order = q.order as unknown[], n = order.length;
    if (n < 2 || n > 4 || new Set(order).size !== n || !order.every(i => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n)) return null;
    out.push({ id: q.id, order: order as number[] });
  }
  return new Set(out.map(q => q.id)).size === out.length ? out : null;
}

function answers(v: Obj): GhostAnswers | null {
  if (!matches(v.moves, MOVES) || v.moves.length > QUESTIONS_MAX || !Array.isArray(v.ms) || v.ms.length !== v.moves.length) return null;
  const ms = v.ms as unknown[];
  return ms.every(t => Number.isInteger(t) && (t as number) >= 0 && (t as number) <= QUESTION_MS_MAX) ? { moves: v.moves, ms: ms as number[] } : null;
}
