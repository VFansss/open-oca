// The board: a numbered path from 0 (start) to `length` (finish), with the tiles a
// pack places on it. Implements design/gdd/game-concept.md, Core Mechanics 2.

import type { PackDef, TileDef } from '../pack';

/** A walk along the board: every tile visited, in order, and where it ends. */
export interface Walk {
  /** Tiles passed through after the start tile, the last one included. */
  path: number[];
  to: number;
  /** True when the walk overshot the finish and came back. */
  bounced: boolean;
}

/** Read-only view of a pack's board. */
export class Board {
  readonly length: number;
  private readonly tiles: ReadonlyMap<number, TileDef>;

  /**
   * @param pack the pack whose board this is.
   * @param exactFinish when true, overshooting the finish bounces back.
   */
  constructor(pack: PackDef, private readonly exactFinish = pack.rules.exact_finish) {
    this.length = pack.board.length;
    this.tiles = new Map(Object.entries(pack.board.tiles).map(([k, t]) => [Number(k), t]));
  }

  /** The tile at `index`, or undefined for a plain tile. */
  tileAt(index: number): TileDef | undefined {
    return this.tiles.get(index);
  }

  /**
   * Walks `steps` tiles from `from` (negative walks back), one tile at a time.
   * Past the finish it bounces back when exactFinish is set, otherwise it stops
   * there; it never goes below the start.
   */
  walk(from: number, steps: number): Walk {
    const path: number[] = [];
    let pos = from;
    let dir = Math.sign(steps);
    let bounced = false;
    for (let i = 0; i < Math.abs(steps); i++) {
      if (dir > 0 && pos === this.length) {
        if (!this.exactFinish) break;
        dir = -1;
        bounced = true;
      }
      if (dir < 0 && pos === 0) break;
      pos += dir;
      path.push(pos);
    }
    return { path, to: pos, bounced };
  }
}
