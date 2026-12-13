// design/gdd/modes-rulesets.md (GDD 14) rule 30: a playlist on screen, in order or shuffled.
import { describe, expect, it } from 'vitest';
import type { PackPlaylist } from '../../../src/game/pack';
import { makeRng } from '../../../src/game/rng';
import { matchAt, nextMatch, startPlaylist } from '../../../src/play/match-playlist';
import { classicPack } from '../game/fixtures';

const pack = classicPack();
const list = (order: 'sequence' | 'shuffle', n: number): PackPlaylist => ({
  id: 'p', name: 'P', description: undefined, order, players: { total: null, humans: null },
  entries: Array.from({ length: n }, (_, i) => ({ ruleset: i % 2 ? 'sprint' : 'director', theme: null })),
});

describe('a playlist on screen (GDD 14 rule 30)', () => {
  it('in sequence: the entries in file order, then again from the first', () => {
    const p = list('sequence', 3);
    let r = startPlaylist(p, makeRng(1));
    const seen = [];
    for (let i = 0; i < 7; i++) { seen.push(r.order[r.at]); r = nextMatch(p, r, makeRng(1)); }
    expect(seen).toEqual([0, 1, 2, 0, 1, 2, 0]);
  });

  it('shuffled: every entry once per round, the same order for the same seed, never the same match twice in a row', () => {
    const p = list('shuffle', 5);
    const rng = makeRng(42);
    let r = startPlaylist(p, rng);
    expect(startPlaylist(p, makeRng(42)).order).toEqual(r.order);
    expect([...r.order].sort()).toEqual([0, 1, 2, 3, 4]);
    let last = -1;
    for (let i = 0; i < 50; i++) {
      const now = r.order[r.at];
      expect(now).not.toBe(last);
      last = now;
      r = nextMatch(p, r, rng);
    }
  });

  it('the theme: the entry\'s, else the Ruleset\'s default, else the current one when allowed', () => {
    const p: PackPlaylist = { ...list('sequence', 2), entries: [{ ruleset: 'sprint', theme: 'japan' }, { ruleset: 'night-run', theme: null }] };
    const r = startPlaylist(p, makeRng(1));
    expect(matchAt(pack, p, r, 'space')).toEqual({ ruleset: 'sprint', theme: 'japan' });
    expect(matchAt(pack, p, r, 'space', 1)).toEqual({ ruleset: 'night-run', theme: 'space' });
    expect(matchAt(pack, p, nextMatch(p, r, makeRng(1)), 'fantasy')).toEqual({ ruleset: 'night-run', theme: 'fantasy' });
  });

  it('openoca has its playlists: Grand tour in order, Quick mix shuffled', () => {
    expect(pack.playlists.get('grand-tour')).toMatchObject({ order: 'sequence', entries: [{ ruleset: 'director' }, { ruleset: 'sprint' }, { ruleset: 'original' }, { ruleset: 'night-run' }] });
    expect(pack.playlists.get('quick-mix')?.order).toBe('shuffle');
  });
});
