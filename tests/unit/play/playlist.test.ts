// design/gdd/audio.md, rules 3–4 and AC-03..AC-05: which track plays next.
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../src/game/rng';
import { nextTrack, startPlaylist } from '../../../src/play/playlist';

/** The tracks a playlist plays, `n` ends after its start, with whether each change shows the banner. */
function play(count: number, order: 'sequence' | 'shuffle', ends: number, seed = 1): { tracks: number[]; banners: boolean[] } {
  const rng = makeRng(seed);
  let list = startPlaylist(count, order, rng);
  const tracks = [list.track], banners: boolean[] = [];
  for (let i = 0; i < ends; i++) {
    const next = nextTrack(list, rng);
    list = next.list;
    tracks.push(list.track);
    banners.push(next.banner);
  }
  return { tracks, banners };
}

describe('the playlist of a theme (GDD 23 rules 3–4)', () => {
  it('in order it starts from the first track, plays each in turn and starts again, with the banner at every change', () => {
    expect(play(3, 'sequence', 4)).toEqual({ tracks: [0, 1, 2, 0, 1], banners: [true, true, true, true] });
  });

  it('a single track starts again without the banner, in either order', () => {
    expect(play(1, 'sequence', 2)).toEqual({ tracks: [0, 0, 0], banners: [false, false] });
    expect(play(1, 'shuffle', 2)).toEqual({ tracks: [0, 0, 0], banners: [false, false] });
  });

  it('at random it plays every track once before any plays again, and never the same one twice in a row', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { tracks, banners } = play(4, 'shuffle', 11, seed);
      for (let round = 0; round < 3; round++) expect(new Set(tracks.slice(round * 4, round * 4 + 4)).size).toBe(4);
      for (let i = 1; i < tracks.length; i++) expect(tracks[i]).not.toBe(tracks[i - 1]);
      expect(banners.every(Boolean)).toBe(true);
    }
  });

  it('at random the first track depends on the generator, so two visits can start differently', () => {
    const firsts = new Set(Array.from({ length: 20 }, (_, s) => play(4, 'shuffle', 0, s + 1).tracks[0]));
    expect(firsts.size).toBeGreaterThan(1);
  });
});
