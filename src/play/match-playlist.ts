// A playlist on screen (design/gdd/modes-rulesets.md, GDD 14 rule 30): matches one after
// another, like a game's rotation. Pure: the caller passes the random source in, so a
// check with a seed gets the same order every time.

import type { Pack, PackPlaylist } from '../game/pack';
import { pickTheme } from './match-setup';

/** Where a playlist is: the order of its entries and the one being played. */
export interface PlaylistRun {
  readonly id: string;
  /** Entry indexes in playing order. */
  readonly order: readonly number[];
  /** The position in `order` of the match being (or about to be) played. */
  readonly at: number;
  /** The themes worn so far, the match's own last: a random one comes back only when all have been on the table. */
  readonly worn: readonly string[];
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

/** `run` with the theme of its match on the table: the entry's own, else a random one its Ruleset allows. */
function dressed(pack: Pack, p: PackPlaylist, run: PlaylistRun, random: () => number): PlaylistRun {
  const e = p.entries[run.order[run.at]], ids = pack.rulesets.get(e.ruleset)!.themes;
  const fresh = ids.filter(id => !run.worn.includes(id));
  // Every theme seen: they start again, never with the one just played.
  const theme = e.theme ?? pickTheme(fresh.length > 0 ? fresh : ids, run.worn.at(-1) ?? '', random);
  return { ...run, worn: fresh.length > 0 ? [...run.worn, theme] : [theme] };
}

/** The start of a playlist: its order, in sequence or shuffled, and its first match's theme; `current` is on the table now. */
export function startPlaylist(pack: Pack, p: PackPlaylist, current: string, random: () => number): PlaylistRun {
  const n = p.entries.length;
  return dressed(pack, p, { id: p.id, order: p.order === 'shuffle' ? shuffled(n, random, null) : Array.from({ length: n }, (_, i) => i), at: 0, worn: [current] }, random);
}

/** The next match and its theme; after the last one the list starts again (shuffled anew, never repeating the last match first). */
export function nextMatch(pack: Pack, p: PackPlaylist, run: PlaylistRun, random: () => number): PlaylistRun {
  if (run.at + 1 < run.order.length) return dressed(pack, p, { ...run, at: run.at + 1 }, random);
  const last = run.order[run.order.length - 1];
  return dressed(pack, p, { ...run, order: p.order === 'shuffle' ? shuffled(run.order.length, random, last) : run.order, at: 0 }, random);
}

/** The match being played: its Ruleset and the theme it wears. */
export function matchAt(p: PackPlaylist, run: PlaylistRun): PlaylistMatch {
  return { ruleset: p.entries[run.order[run.at]].ruleset, theme: run.worn.at(-1)! };
}
