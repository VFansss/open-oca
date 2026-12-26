// The ghost challenge (design/gdd/ghost-challenge.md, GDD 33; ADR-0015): whether a Ruleset suits
// one, the questions drawn for it, a challenge played again from the answers given, the ranking
// and where each ghost stands. Pure: the server and the page bring data, this file judges it.

import { aiAction, type AiTuning } from '../ai';
import { Director, isOrder, shuffled, type Action, type AiLevel, type DrawnQuestion, type GameEvent } from '../director';
import { canonical, fnv64 } from '../hash';
import { parseSetupCode, problemMessage, resolveSetup, textIn, type Pack, type Problem, type Question, type Setup } from '../pack';
import { makeRng } from '../rng';

/** ADR-0015 decision 2: how strict the suitability is (data/config.json, `ghost`). */
export interface GhostLimits {
  /** Pairs of simulated matches. */
  readonly pairs: number;
  /** The share of pairs that must have the same luck. */
  readonly sameLuckMin: number;
  /** How much better a good player must do than a poor one. */
  readonly skillMin: number;
}

/** Why a Ruleset gets no challenge (ADR-0015 decisions 1–2). */
export type Unsuitable = 'needs_other_players' | 'no_round_limit' | 'uses_time_of_day' | 'luck_differs' | 'luck_decides';

/** The game's verdict on a Ruleset, with the two numbers it comes from (0 when no match was needed). */
export interface Suitability {
  readonly ok: boolean;
  readonly reason?: Unsuitable;
  /** The share of pairs with the same dice, events and questions, up to the end of the shorter match. */
  readonly sameLuck: number;
  /** (Pairs the good player did better in − pairs the poor one did) / pairs. */
  readonly skill: number;
}

/** What makes a challenge the same for everyone: the setup code and the questions drawn (GDD 33 rule 2). */
export interface Challenge {
  readonly setup: string;
  readonly questions: readonly DrawnQuestion[];
}

/** What somebody answered: one character a question, in order. */
export interface GhostAnswers {
  /** `1` right, `0` wrong or out of time. */
  readonly ok: string;
  /** The place of the answer chosen, `0`–`3`, or `-` when the time ran out. */
  readonly moves: string;
}

/** A row of the leaderboard as the ranking reads it (GDD 33, G1). */
export interface GhostRow {
  /** False for "Not finished". */
  readonly done: boolean;
  /** Right answers. */
  readonly score: number;
  /** The whole answering time, in milliseconds. */
  readonly ms: number;
  /** When it ended, for the last tie. */
  readonly at: number;
}

/** The character of a question whose time ran out. */
export const TIMED_OUT = '-';

/** The player's id in a match played again here; never stored nor shown. */
const PLAYER = 'p1';
/** A simulated match still going after this many actions has no end: a guard, not a rule. */
const ACTIONS_MAX = 5000;
/** The AIs' chance never comes from the match's own seed. */
const AI_SEED = 1_000_003;

// ── The challenge ──────────────────────────────────────────────────────────────────

/**
 * GDD 33 rule 2: the questions of a new challenge, one per tile of the board the game built,
 * each category's own shuffled by `seed` and never repeated, with the order of the answers.
 * `setup` is the Setup of a Ruleset with a number of questions.
 */
export function drawQuestions(setup: Setup, seed: number): DrawnQuestion[] {
  const rng = makeRng(seed);
  const { questions, board } = setup.pack;
  const decks = new Map([...questions].map(([id, list]) => [id, shuffled(list.length, rng).map(i => list[i])]));
  return Array.from({ length: board.length }, (_, i) => {
    const q = decks.get(categoryAt(setup, i)!)!.shift()!;
    return { id: q.id, order: shuffled(q.answers.length, rng) };
  });
}

/**
 * The Setup of a challenge received, or null when this pack cannot play it: another pack, a
 * Ruleset that is no challenge of questions, a theme it does not allow. The code's fingerprint is
 * not read: a new question or a corrected translation leaves a challenge open (GDD 33 AC-03).
 */
export function challengeSetup(pack: Pack, code: string): Setup | null {
  const c = parseSetupCode(code);
  if (!c || c.pack.id !== pack.manifest.id || c.choice.players !== 1) return null;
  const rs = pack.rulesets.get(c.choice.ruleset);
  if (!rs?.ghost?.questions || rs.mode !== c.mode || !rs.themes.includes(c.choice.theme)) return null;
  return resolveSetup(pack, c.choice);
}

/**
 * ADR-0015 decision 10: the fingerprint of a challenge's questions alone, their ids, answer
 * orders, texts and answers in the pack's base language. Null when the pack lacks one of them,
 * or the list does not fit the board: the challenge is then only to be read.
 */
export function questionsCheck(pack: Pack, c: Challenge): string | null {
  const setup = challengeSetup(pack, c.setup);
  if (!setup || c.questions.length !== setup.pack.board.length) return null;
  const base = pack.manifest.default_language;
  const seen = new Set<string>();
  const parts: unknown[] = [];
  for (const [i, d] of c.questions.entries()) {
    const q = questionAt(setup, i, d.id);
    if (!q || seen.has(q.id) || !isOrder(d.order, q.answers.length)) return null;
    seen.add(q.id);
    parts.push([q.id, [...d.order], textIn(q.text, base, base), q.answers.map(a => textIn(a, base, base))]);
  }
  return fnv64(canonical(parts));
}

/**
 * A challenge played again from the answers given, up to its end; null when the pack cannot play
 * it or the answers do not fit it. The way to check a score nobody has to be trusted for.
 */
export function replayGhost(pack: Pack, g: Challenge & { readonly moves: string }): Director | null {
  const setup = challengeSetup(pack, g.setup);
  if (!setup || questionsCheck(pack, g) === null || g.moves.length !== g.questions.length) return null;
  const d = new Director({ pack: setup.pack, players: [{ id: PLAYER, name: PLAYER, controller: 'human' }], seed: 0, matchId: 'ghost', questions: g.questions });
  let i = 0;
  const ended = play(d, () => {
    if (d.phase === 'await_roll') return { type: 'roll', by: PLAYER };
    if (d.phase !== 'await_choice') return { type: 'ack', by: PLAYER };
    const m = g.moves[i++];
    return m === TIMED_OUT ? { type: 'timeout' } : { type: 'choose', by: PLAYER, option: m >= '0' && m <= '9' ? Number(m) : -1 };
  });
  return ended && i === g.moves.length ? d : null;
}

/** The questions a challenge asks, in order, to read them again beside the answers; null where the pack no longer has one. */
export function challengeQuestions(pack: Pack, c: Challenge): (Question | null)[] {
  const setup = challengeSetup(pack, c.setup);
  return c.questions.map((q, i) => (setup ? questionAt(setup, i, q.id) ?? null : null));
}

/** What the player of a challenge answered, read from the match's log. */
export function answersOf(log: readonly GameEvent[]): GhostAnswers {
  let ok = '', moves = '';
  for (const e of log) if (e.type === 'answered') { ok += e.correct ? '1' : '0'; moves += e.index === null ? TIMED_OUT : String(e.index); }
  return { ok, moves };
}

// ── The leaderboard and the ghosts ─────────────────────────────────────────────────

/** How many answers of `ok` are right. */
export function rightAnswers(ok: string): number {
  return [...ok].filter(c => c === '1').length;
}

/** GDD 33, G1: who comes first: more right answers, then less time, then who ended first; "Not finished" last. */
export function compareRows(a: GhostRow, b: GhostRow): number {
  return Number(b.done) - Number(a.done)
    || (a.done ? b.score - a.score || a.ms - b.ms : 0)
    || a.at - b.at;
}

/**
 * GDD 33, G2: a ghost after `ms` of your answering time: the tile it is on, how many questions
 * it has answered and how many of them right.
 */
export function ghostAt(run: { readonly ok: string; readonly ms: readonly number[] }, ms: number): { readonly tile: number; readonly answered: number; readonly right: number } {
  let answered = 0, sum = 0;
  for (const t of run.ms) { sum += t; if (sum > ms) break; answered++; }
  return { tile: Math.min(run.ms.length, 1 + answered), answered, right: rightAnswers(run.ok.slice(0, answered)) };
}

// ── Suitability ────────────────────────────────────────────────────────────────────

/**
 * ADR-0015 decision 2: whether a Ruleset suits a ghost challenge. First what its rules say, then
 * pairs of matches with fixed seeds, one player, a hard AI against an easy one, played by the
 * real director and AI: the luck must be the same whatever is chosen, and choices must count.
 * One step per pair, so a page can spread it over many frames. The same answer on every device.
 */
export function* suitabilitySteps(pack: Pack, ruleset: string, tuning: AiTuning, limits: GhostLimits): Generator<void, Suitability> {
  const rs = pack.rulesets.get(ruleset);
  if (!rs) throw new Error(`suitability: no Ruleset ${ruleset}`);
  const no = (reason: Unsuitable, sameLuck = 0, skill = 0): Suitability => ({ ok: false, reason, sameLuck, skill });
  if ((rs.players.total?.[0] ?? 1) > 1) return no('needs_other_players');
  if (rs.rules.max_rounds === null) return no('no_round_limit');
  if (rs.rules.triggers.some(t => t.time_of_day !== undefined)) return no('uses_time_of_day');
  const setup = resolveSetup(pack, { ruleset, theme: rs.defaultTheme ?? rs.themes[0], players: 1 });
  let same = 0, better = 0;
  for (let seed = 1; seed <= limits.pairs; seed++) {
    const questions = rs.ghost?.questions ? drawQuestions(setup, seed) : undefined;
    const good = simulate(setup.pack, seed, 'hard', questions, tuning), poor = simulate(setup.pack, seed, 'easy', questions, tuning);
    if (!good || !poor) return no('no_round_limit');
    const n = Math.min(good.luck.length, poor.luck.length);
    if (good.luck.slice(0, n).every((x, i) => x === poor.luck[i])) same++;
    better += Math.sign(good.score - poor.score);
    yield;
  }
  const sameLuck = same / limits.pairs, skill = better / limits.pairs;
  if (sameLuck < limits.sameLuckMin) return no('luck_differs', sameLuck, skill);
  if (skill < limits.skillMin) return no('luck_decides', sameLuck, skill);
  return { ok: true, sameLuck, skill };
}

/** `suitabilitySteps` all at once, for tools and tests. */
export function suitability(pack: Pack, ruleset: string, tuning: AiTuning, limits: GhostLimits): Suitability {
  const steps = suitabilitySteps(pack, ruleset, tuning, limits);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/**
 * ADR-0015 decision 3: the warning for a Ruleset that asked for a challenge and gets none: it does
 * not suit one, or it suits it but is not made of questions, the only kind this version plays.
 * Null when the challenge is there.
 */
export function ghostProblem(pack: Pack, ruleset: string, s: Suitability, limits: GhostLimits, language: string): Problem | null {
  const rs = pack.rulesets.get(ruleset);
  if (!rs?.ghost || (s.ok && rs.ghost.questions)) return null;
  const pct = (x: number): number => Math.round(x * 100);
  const code = s.ok ? 'ghost_challenge_questions_only' : 'ghost_challenge_unsuitable';
  const params = { ruleset, reason: s.reason ?? '', same_luck: pct(s.sameLuck), same_luck_min: pct(limits.sameLuckMin), skill: pct(s.skill), skill_min: pct(limits.skillMin) };
  return {
    severity: 'warning', file: rs.files[0] ?? '', path: 'ghost_challenge', code, params,
    message: problemMessage(s.ok ? code : `${code}_${s.reason}`, params, language),
  };
}

// ── Internals ──────────────────────────────────────────────────────────────────────

/** The category of the question on the `i`-th tile (from 0) of a challenge's board. */
function categoryAt(setup: Setup, i: number): string | undefined {
  const e = setup.pack.board.tiles.get(i + 1)?.effects.find(x => x.type === 'question');
  return e?.type === 'question' ? e.category : undefined;
}

function questionAt(setup: Setup, i: number, id: string): Question | undefined {
  const cat = categoryAt(setup, i);
  return cat === undefined ? undefined : setup.pack.questions.get(cat)?.find(q => q.id === id);
}

/** Plays a match to its end; false when an action is missing or refused, or it never ends. */
function play(d: Director, next: () => Action | null): boolean {
  d.start();
  for (let n = 0; d.phase !== 'over'; n++) {
    const a = n < ACTIONS_MAX ? next() : null;
    if (!a || !d.act(a)) return false;
  }
  return true;
}

/** One AI match: how well it went, and everything chance decided in it, in order. */
function simulate(pack: Pack, seed: number, aiLevel: AiLevel, questions: readonly DrawnQuestion[] | undefined, tuning: AiTuning): { readonly score: number; readonly luck: readonly string[] } | null {
  const d = new Director({ pack, players: [{ id: PLAYER, name: PLAYER, controller: 'ai', aiLevel }], seed, matchId: 'ghost', ...(questions ? { questions } : {}) });
  const rng = makeRng(seed * AI_SEED);
  if (!play(d, () => aiAction(d, rng, tuning))) return null;
  const luck: string[] = [];
  for (const e of d.log) {
    if (e.type === 'rolled') luck.push(`r${e.total}`);
    else if (e.type === 'eventDrawn') luck.push(`e${e.eventId}`);
    else if (e.type === 'questionDrawn') luck.push(`q${e.questionId}:${e.order.join('')}`);
  }
  return { score: questions ? rightAnswers(answersOf(d.log).ok) : scoreOf(d, pack), luck };
}

/** A lone match as a number to compare: the goal reached in fewer rounds is best, else how near it came. */
function scoreOf(d: Director, pack: Pack): number {
  const p = d.players[0];
  const reached = d.team ? d.teamWon === true : p.finishedRank !== null;
  if (reached) return Number.MAX_SAFE_INTEGER - d.round;
  if (d.enemy) return -d.enemy.left;
  if (pack.rules.win.type === 'collect') return pack.categories.filter(c => (p.attrs.get(c.attribute) ?? 0) >= 1).length;
  return p.pos;
}
