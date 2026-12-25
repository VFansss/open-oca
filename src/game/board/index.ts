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
  /** Times the walk went from the last tile to tile 1 on a board that wraps (GDD 34, rule 2). */
  laps: number;
}

/**
 * Walks `steps` tiles from `from` (negative walks back), one tile at a time.
 * Past the finish it bounces back when `exactFinish` is set, otherwise it stops
 * there; it never goes below the start. On a board that `wraps` (GDD 34, rules 1–3)
 * there is no finish: after `length` comes tile 1, and before tile 1 comes `length`.
 * `cost` is how many steps entering a tile takes (GDD 35 rule 18b: water takes two); a walk
 * whose last steps do not cover a tile's cost stops on it.
 */
export function walk(length: number, exactFinish: boolean, from: number, steps: number, wraps = false, cost?: (tile: number) => number): Walk {
  const path: number[] = [];
  let pos = from;
  let dir = Math.sign(steps);
  let bounced = false;
  let laps = 0;
  for (let left = Math.abs(steps); left > 0;) {
    left -= 1;
    if (wraps) {
      if (dir > 0 && pos === length) { pos = 1; laps++; } else if (dir < 0 && pos <= 1) pos = length; else pos += dir;
      path.push(pos);
      if (cost) left -= cost(pos) - 1;
      continue;
    }
    if (dir > 0 && pos === length) {
      if (!exactFinish) break;
      dir = -1;
      bounced = true;
    }
    if (dir < 0 && pos === 0) break;
    pos += dir;
    path.push(pos);
    if (cost) left -= cost(pos) - 1;
  }
  return { path, to: pos, bounced, laps };
}
