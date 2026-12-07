/**
 * Which players' rows fit a cramped players panel (GDD 21, rule 2b; decision 2026-12-07).
 * Pure: no DOM, so it is unit-tested on its own.
 */

/** The little of a player's row the choice needs; rows come in turn order. */
export interface RankedRow { readonly id: string; readonly pos: number; readonly finishedRank: number | null }

/** The rows to draw, in order; `gapAfter` is the index of the row the "+hidden" marker follows. */
export interface CrampedChoice { readonly ids: string[]; readonly hidden: number; readonly gapAfter: number | null }

/** Finished players first (by rank), then by tile; a tie keeps turn order. */
function leaderOrder(rows: readonly RankedRow[]): RankedRow[] {
  return rows.map((r, i) => ({ r, i })).sort((a, b) => {
    const fa = a.r.finishedRank, fb = b.r.finishedRank;
    if (fa !== null || fb !== null) {
      if (fa === null) return 1;
      if (fb === null) return -1;
      if (fa !== fb) return fa - fb;
    }
    return b.r.pos - a.r.pos || a.i - b.i;
  }).map(x => x.r);
}

/**
 * When all the players fit within `limit`, every row in turn order. Otherwise: the player
 * whose loop is on screen (`currentId`, or the first in turn when none), the leader (the
 * second best when the current one leads), then the next players in turn after the current
 * one, still-playing before finished, as many as `limit − 2` places allow. At least the
 * first two rows are always shown.
 */
export function crampedRows(rows: readonly RankedRow[], currentId: string | null, limit: number): CrampedChoice {
  if (rows.length <= limit) return { ids: rows.map(r => r.id), hidden: 0, gapAfter: null };
  const start = Math.max(0, rows.findIndex(r => r.id === currentId));
  const current = rows[start];
  const leader = leaderOrder(rows).find(r => r.id !== current.id)!;
  const after = [...rows.slice(start + 1), ...rows.slice(0, start)].filter(r => r.id !== leader.id);
  const next = [...after.filter(r => r.finishedRank === null), ...after.filter(r => r.finishedRank !== null)]
    .slice(0, Math.max(0, limit - 2));
  const ids = [current.id, leader.id, ...next.map(r => r.id)];
  return { ids, hidden: rows.length - ids.length, gapAfter: 1 };
}
