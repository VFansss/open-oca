// The director's own view of a loop (GDD 1, rules 3, 6 and 8): its tasks, what it waits for, and
// what an `all` event shares among its targets. Inside the director only.

import type { Effect, EventDef, Question } from '../pack';
import type { Command, HeldStakes, LoopInfo, LoopKind, PlayerState } from './types';

/**
 * An `all` event's shared state. `held`: the moves a trap held back from its targets; a target
 * freed later in the same event plays them at once (cross-review S2-1, user 2026-12-07).
 */
export type Scope = {
  deferredEvents: Array<{ group: string; subject: string }>;
  deferredQuestions: Array<{ category: string; subject: string }>;
  deferredNow: Run[];
  held: Array<{ pid: string; effect: Effect; source: Source; depth: number }>;
};
export type Source = { kind: 'tile'; index: number } | { kind: 'event'; id: string };

export type Task =
  | { k: 'begin' }
  | { k: 'roll' }
  | { k: 'land'; pid: string; depth: number; scope: Scope | null }
  // `chosen`: the player an option was chosen for; `sub`: a list a `who` made for another player (no tile rules at its end).
  | { k: 'list'; pid: string; effects: readonly Effect[]; i: number; source: Source; depth: number; scope: Scope | null; events: string[]; questions: string[]; chosen?: string; sub?: boolean }
  | { k: 'boundary'; pid: string; source: Source; events: string[]; questions: string[]; scope: Scope | null; sub?: boolean }
  | { k: 'step2'; pid: string; source: Source }
  | { k: 'thresholds' }
  | { k: 'allEnd'; scope: Scope }
  | { k: 'runLoop'; run: Run }
  | { k: 'eventEffect'; group: string; subject: string }
  | { k: 'questionEffect'; category: string; subject: string }
  | { k: 'kick'; playerId: string };

export type Wait = { kind: 'roll' | 'choice' | 'ack'; actor: string };

export interface Run {
  readonly id: number;
  readonly kind: LoopKind;
  readonly round: number;
  readonly subject: string | null;
  readonly group?: string;
  event?: EventDef;
  /** Launches of one trigger point share a batch: they keep their order at a shared place (rule 6, parity). */
  readonly batch: number;
  readonly command?: Command;
  tasks: Task[];
  wait: Wait | null;
  started: boolean;
  closing: boolean;
  rollsLeft: number;
  lastRoll: number;
  /** An extra turn from a `reroll` outside the player's own turn: it does not use up a `skip` (GDD 8, rule 8). */
  bonus?: boolean;
  /** GDD 36 rule 4: what the card played before this turn's roll makes of it. */
  strike?: { readonly hit: number; readonly steps: number };
  /** GDD 34 rule 17b: the rolls a turn already had from right answers on held tokens. */
  heldRerolls?: number;
  /** GDD 34 rule 8: a question loop's category. */
  readonly category?: string;
  /** GDD 35 rule 5: the actor whose event this is; its effects without `who` have the actor as subject. */
  actor?: string;
  /** GDD 34 rule 12: the drawn question and the pack index of the answer shown at each place. */
  question?: { readonly q: Question; readonly order: readonly number[]; readonly held: HeldStakes | null };
}

export type Ref = 'current' | 'first' | 'none';

/** A loop as the timeline and the log see it. */
export function info(r: Run): LoopInfo {
  return { id: r.id, kind: r.kind, round: r.round, subject: r.subject, group: r.group, event: r.event, ...(r.category ? { category: r.category } : {}) };
}

/** Still in the race: not finished, not gone (GDD 10, T4). */
export function inRace(p: PlayerState): boolean {
  return p.finishedRank === null && !p.left;
}
