// Which track of a theme plays next (design/gdd/audio.md, rules 3–4). Pure: the order
// and the generator come in, so the tests replay it; the player (music.ts) only follows it.

import type { Rng } from '../game/rng';

/** How a playlist goes on: from the first track in order, or at random (`theme.json` `music.order`). */
export type MusicOrder = 'sequence' | 'shuffle';

/** Where a playlist is: the order it plays its tracks in this round, and the one playing. */
export interface Playlist {
  readonly count: number;
  readonly mode: MusicOrder;
  /** This round's order: each track once (rule 4). */
  readonly order: readonly number[];
  /** The position in `order` of the track playing. */
  readonly at: number;
  /** The index of the track playing. */
  readonly track: number;
}

/**
 * The playlist of `count` tracks, on its first track: the first one in order, a random one at random.
 * @param rng read only at random.
 */
export function startPlaylist(count: number, mode: MusicOrder, rng: Rng): Playlist {
  const order = round(count, mode, rng, -1);
  return { count, mode, order, at: 0, track: order[0] };
}

/**
 * The playlist after its track ends (rule 3). A single track starts again without the banner;
 * otherwise the next track of the round plays with it, and after the last a new round starts:
 * the same order again, or at random a new one that does not open on the track just played.
 */
export function nextTrack(list: Playlist, rng: Rng): { list: Playlist; banner: boolean } {
  if (list.count <= 1) return { list, banner: false };
  if (list.at + 1 < list.order.length) {
    const at = list.at + 1;
    return { list: { ...list, at, track: list.order[at] }, banner: true };
  }
  const order = list.mode === 'shuffle' ? round(list.count, list.mode, rng, list.track) : list.order;
  return { list: { ...list, order, at: 0, track: order[0] }, banner: true };
}

/** One round: 0…count−1 in order, or shuffled (Fisher–Yates) so that it does not start on `avoid`. */
function round(count: number, mode: MusicOrder, rng: Rng, avoid: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  if (mode === 'sequence') return order;
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (count > 1 && order[0] === avoid) [order[0], order[1]] = [order[1], order[0]];
  return order;
}
