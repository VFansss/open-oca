// The players' rows as the screen has shown them so far.
// The director runs ahead of the screen: its state already holds what the log has
// not shown yet (bug of 2026-12-06: a director "-25 coins" changed the row the moment
// the die was drawn, before the card came up). The HUD folds the shown log instead.
// Implements design/gdd/hud.md (rows follow the screen, not the director).

import type { GameEvent } from '../game/director';
import type { PlayerRow } from './hud';

/** Applies one shown log entry to the rows, in place. Entries that change no row are ignored. */
export function applyShown(rows: PlayerRow[], e: GameEvent): void {
  const row = (id: string): PlayerRow | undefined => rows.find(r => r.id === id);
  switch (e.type) {
    case 'moved': { const r = row(e.playerId); if (r) { r.pos = e.to; r.trapped = null; } break; }
    case 'attribute': { const r = row(e.entity); if (r) r.attrs[e.attribute] = e.value; break; }
    case 'skipNext': { const r = row(e.playerId); if (r) r.skip += e.turns; break; }
    case 'skipped': { const r = row(e.playerId); if (r) r.skip = e.left; break; }
    case 'trapped': { const r = row(e.playerId); if (r) r.trapped = e.index; break; }
    case 'released': case 'trapReleased': case 'trapEscaped': { const r = row(e.playerId); if (r) r.trapped = null; break; }
    case 'finished': { const r = row(e.playerId); if (r) { r.finishedRank = e.rank; r.trapped = null; } break; }
    // GDD 2 rule 9: a kicked player leaves the rows when the screen shows the kick.
    case 'kicked': { const k = rows.findIndex(r => r.id === e.playerId); if (k >= 0) rows.splice(k, 1); break; }
    // GDD 1 rule 18: a late player's row appears when the screen shows it coming in.
    case 'joined': if (!row(e.playerId)) rows.push({ id: e.playerId, pos: 0, skip: 0, trapped: null, finishedRank: null, attrs: { ...e.attrs } }); break;
  }
}

/**
 * The rows as shown, with a move held back while its pawn walks (GDD 21 AC-05, GDD 30 AC-06):
 * a row keeps the tile its pawn left until the screen ends that move.
 */
export class ShownRows {
  private walking: GameEvent | null = null;

  constructor(readonly rows: PlayerRow[]) {}

  /** The screen starts showing `e`: a move waits for its walk, anything else applies now. */
  show(e: GameEvent): void {
    this.settle(null);
    if (e.type === 'moved') this.walking = e; else applyShown(this.rows, e);
  }

  /**
   * The event now holding the screen (null for none): a held move applies once something else
   * holds it. Returns true when a row changed.
   */
  settle(holding: GameEvent | null): boolean {
    if (!this.walking || holding === this.walking) return false;
    applyShown(this.rows, this.walking);
    this.walking = null;
    return true;
  }
}
