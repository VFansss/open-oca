// The loops still to come (GDD 1, rules 4–6; GDD 10, D3): this round's queue, the events at the
// head of later rounds, and the loops projected past the round. It only orders loops: what they
// do, and the log, are the director's.

import type { Launch } from '../pack';
import type { Ref, Run } from './loops';

/** A loop waiting for a later round, and how many loops it still lets go first. */
export interface Projected { readonly run: Run; readonly rest: number }

/** The planned loops of a match. */
export class LoopPlan {
  /** Planned loops after the current one, in order: the timeline (rule 5). */
  queue: Run[] = [];
  /** Events planned at the head of a future round, by round. */
  readonly heads = new Map<number, Run[]>();
  /** Loops waiting for a later round (D3), in launch order. */
  projected: Projected[] = [];
  /** Extra turns already put after the current loop, so the next one goes after them (GDD 8, rule 8). */
  private extraTurns = 0;

  /** The next loop, out of the queue; undefined when the round has no more. */
  take(): Run | undefined {
    this.extraTurns = 0;
    return this.queue.shift();
  }

  /** An extra turn right after the current loop, after any extra turn already put there. */
  extraTurn(run: Run): void {
    this.queue.splice(this.extraTurns++, 0, run);
  }

  /** Before every planned loop, after those of its own batch. */
  first(run: Run): void {
    insertAt(this.queue, 0, run);
  }

  /** Rule 4: `turns` in seat order, the round's head events, then the projected loops that land in it (D3). */
  startRound(round: number, turns: readonly Run[]): void {
    const planned = [...(this.heads.get(round) ?? []), ...turns];
    this.heads.delete(round);
    const still: Projected[] = [];
    for (const p of this.projected) {
      const k = planned.length;
      if (p.rest <= k + 1) insertAt(planned, p.rest - 1, p.run);
      else still.push({ run: p.run, rest: p.rest - k });
    }
    this.projected = still;
    this.queue = planned;
  }

  /**
   * Rule 6 and D3: where a launch that is not "now" enters, seen from `round`. `lead`: the loops it
   * must at least let go first (T4, pack rules only); null for none.
   */
  place(run: Run, launch: Exclude<Launch, 'now'>, ref: Ref, round: number, lead: number | null): void {
    if (typeof launch === 'object' && 'round' in launch) { this.headOfRound(Math.max(launch.round, round + 1), run, false); return; }
    if (typeof launch === 'object' && 'in_rounds' in launch) { this.headOfRound(round + launch.in_rounds, run, false); return; }
    let n = launch === 'next' ? 1 : launch.in_loops;
    if (lead !== null) n = Math.min(99, Math.max(n, lead)); // T4
    if (ref === 'first' && this.queue.length === 0) ref = 'none';
    if (ref === 'none') { this.projected.push({ run, rest: n }); return; }
    const offset = ref === 'first' ? 1 : 0;
    const planned = this.queue.length - offset;
    if (n <= planned + 1) insertAt(this.queue, n - 1 + offset, run);
    else this.projected.push({ run, rest: n - planned });
  }

  /** An event at the head of `round`: before the ones already there (`front`) or after them. */
  headOfRound(round: number, run: Run, front: boolean): void {
    const list = this.heads.get(round) ?? [];
    if (front) insertAt(list, 0, run); else list.push(run);
    this.heads.set(round, list);
  }

  /** GDD 35 rule 4: an actor's event right after the next loop, after the `placed` ones already there. */
  afterNext(run: Run, placed: number): void {
    if (this.queue.length > 0) this.queue.splice(1 + placed, 0, run);
    else this.projected.push({ run, rest: 2 + placed });
  }

  /** Every loop that has not started, for the end of the match. */
  waiting(): Run[] {
    return [...this.queue, ...[...this.heads.values()].flat(), ...this.projected.map(p => p.run)];
  }
}

/** Rule 6, parity: launches of the same point keep their order; a later launch goes before. */
function insertAt(list: Run[], index: number, run: Run): void {
  let i = Math.min(index, list.length);
  while (i < list.length && list[i].batch === run.batch && run.batch >= 0) i++;
  list.splice(i, 0, run);
}
