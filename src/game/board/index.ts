// The board: a numbered path from 0 (start) to `length` (finish), with the tiles a
// pack places on it (design/gdd/pack-format.md, rule 6; GDD 8 for the walk,
// provisional: the prototype's walk, with the bounce of `exact_finish`).

/** A walk along the board: every tile visited, in order, and where it ends. */
export interface Walk {
  /** Tiles passed through after the start tile, the last one included. */
  path: number[];
  to: number;
  /** True when the walk overshot the finish and came back. */
  bounced: boolean;
}

/**
 * Walks `steps` tiles from `from` (negative walks back), one tile at a time.
 * Past the finish it bounces back when `exactFinish` is set, otherwise it stops
 * there; it never goes below the start.
 */
export function walk(length: number, exactFinish: boolean, from: number, steps: number): Walk {
  const path: number[] = [];
  let pos = from;
  let dir = Math.sign(steps);
  let bounced = false;
  for (let i = 0; i < Math.abs(steps); i++) {
    if (dir > 0 && pos === length) {
      if (!exactFinish) break;
      dir = -1;
      bounced = true;
    }
    if (dir < 0 && pos === 0) break;
    pos += dir;
    path.push(pos);
  }
  return { path, to: pos, bounced };
}
