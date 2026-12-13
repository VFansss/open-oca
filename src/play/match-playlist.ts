// A playlist on screen (design/gdd/modes-rulesets.md, GDD 14 rule 30): matches one after
// another, like a game's rotation. Pure: the caller passes the random source in, so a
// check with a seed gets the same order every time.

import type { Pack, PackPlaylist } from '../game/pack';

/** Where a playlist is: the order of its entries and the one being played. */
export interface PlaylistRun {
  readonly id: string;
  /** Entry indexes in playing order. */
  readonly order: readonly number[];
  /** The position in `order` of the match being (or about to be) played. */
  readonly at: number;
}

/** A match of the playlist: the Ruleset and the theme it is played with. */
export interface PlaylistMatch { readonly ruleset: string; readonly theme: string }

/** A shuffled copy of 0…n−1 (Fisher–Yates) that does not start with `avoid` when it can. */
function shuffled(n: number, random: () => number, avoid: number | null): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Rule 30: the same match never twice in a row across two rounds of the list.
  if (avoid !== null && n > 1 && out[0] === avoid) [out[0], out[1]] = [out[1], out[0]];
  return out;
}

/** The start of a playlist: its order, in sequence or shuffled. */
export function startPlaylist(p: PackPlaylist, random: () => number): PlaylistRun {
  const n = p.entries.length;
  return { id: p.id, order: p.order === 'shuffle' ? shuffled(n, random, null) : Array.from({ length: n }, (_, i) => i), at: 0 };
}

/** The next match; after the last one the list starts again (shuffled anew, never repeating the last match first). */
export function nextMatch(p: PackPlaylist, run: PlaylistRun, random: () => number): PlaylistRun {
  if (run.at + 1 < run.order.length) return { ...run, at: run.at + 1 };
  const last = run.order[run.order.length - 1];
  return { id: run.id, order: p.order === 'shuffle' ? shuffled(run.order.length, random, last) : run.order, at: 0 };
}

/**
 * The match at a position: its Ruleset, and its theme: the entry's, else the Ruleset's
 * default, else `current` when the Ruleset allows it, else the Ruleset's first.
 */
export function matchAt(pack: Pack, p: PackPlaylist, run: PlaylistRun, current: string, offset = 0): PlaylistMatch {
  const e = p.entries[run.order[(run.at + offset) % run.order.length]];
  const rs = pack.rulesets.get(e.ruleset)!;
  const theme = e.theme ?? rs.defaultTheme ?? (rs.themes.includes(current) ? current : rs.themes[0]);
  return { ruleset: e.ruleset, theme };
}
