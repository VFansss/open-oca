// The leaderboard of a ghost challenge as the screens show it (GDD 33 rules 10 and 12, G1): the
// rows ranked, each with its answers question by question when the server gave them.

import { compareRows, rightAnswers, TIMED_OUT, type Challenge } from '../game/ghost';
import type { Question, Text } from '../game/pack';
import type { GhostRow, GhostRun } from './ghost-client';

/** One question in somebody's row. */
export interface AnswerLine {
  /** The question, or null when the pack no longer has it. */
  readonly question: string | null;
  /** What was answered; null when the time ran out, or the pack no longer has the question. */
  readonly given: string | null;
  readonly timedOut: boolean;
  /** The right answer, for a wrong one. */
  readonly right: string | null;
  readonly ok: boolean;
  readonly ms: number;
}

/** A row of the leaderboard. */
export interface BoardLine {
  /** From 1; null for "Not finished". */
  readonly place: number | null;
  readonly name: string;
  readonly by: boolean;
  readonly you: boolean;
  readonly score: number;
  readonly ms: number;
  /** The answers, once whoever looks has finished; null before. */
  readonly answers: readonly AnswerLine[] | null;
}

/** The leaderboard, ranked (G1). `questions` are the challenge's in this pack, null where one is missing; `read` gives a text in the player's language. */
export function boardLines(rows: readonly GhostRow[], challenge: Challenge, questions: readonly (Question | null)[], read: (t: Text) => string): BoardLine[] {
  return [...rows].sort(compareRows).map((r, k): BoardLine => ({
    place: r.done ? k + 1 : null, name: r.name, by: r.by === true, you: r.you === true, score: r.score, ms: r.ms,
    answers: r.answers ? challenge.questions.map((d, i): AnswerLine => {
      const q = questions[i] ?? null, move = r.answers!.moves[i], ok = r.answers!.ok[i] === '1', timedOut = move === TIMED_OUT;
      const given = q && !timedOut ? q.answers[d.order[Number(move)]] : undefined;
      return { question: q ? read(q.text) : null, given: given === undefined ? null : read(given), timedOut, right: q && !ok ? read(q.answers[0]) : null, ok, ms: r.answers!.ms[i] };
    }) : null,
  }));
}

/** The whole days before `expires`, the one under way included; 1 on the last. */
export function daysLeft(expires: number, now: number): number {
  return Math.max(1, Math.ceil((expires - now) / 86_400_000));
}

/** An answering time: `0:42.3`, `1:05.0`, with the language's decimal mark. Tenths, cut and not rounded, since ties are broken by milliseconds. */
export function answerTime(ms: number, mark = '.'): string {
  const tenths = Math.floor(Math.max(0, ms) / 100), s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${mark}${tenths % 10}`;
}

/** GDD 33 rule 9: who runs beside you: who launched the challenge, then the best of the others, `max` at most. */
export function ghostsOnBoard(runs: readonly GhostRun[], max: number): GhostRun[] {
  const row = (r: GhostRun): { done: true; score: number; ms: number; at: number } => ({ done: true, score: rightAnswers(r.ok), ms: r.ms.reduce((a, b) => a + b, 0), at: r.at });
  return [...runs].sort((a, b) => Number(b.by === true) - Number(a.by === true) || compareRows(row(a), row(b))).slice(0, max);
}

/** One of the game's own pawns as a challenge keeps it, where a pack figure has its id. */
const OWN_PAWN = /^arch-(\d{1,2})$/;

/** What a challenge keeps of a pawn: its pack figure's id, or which of the game's own it is. */
export const pawnKept = (figure: string | null, archetype: number): string => figure ?? `arch-${archetype}`;

/**
 * The pawn a ghost wears here: its pack figure, one of the game's own (`archetypes` of them), or,
 * when this pack has not got it, the pack's first (GDD 33, Edge Cases).
 */
export function ghostPawn(kept: string, figures: readonly string[], archetypes: number): { readonly styleIndex: number; readonly figure?: string } {
  if (figures.includes(kept)) return { styleIndex: 0, figure: kept };
  const own = OWN_PAWN.exec(kept);
  if (own) return { styleIndex: Number(own[1]) % archetypes };
  return { styleIndex: 0, ...(figures[0] !== undefined ? { figure: figures[0] } : {}) };
}
