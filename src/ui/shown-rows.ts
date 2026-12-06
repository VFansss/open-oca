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
  }
}
