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
    let r = startPlaylist(pack, p, 'openoca', makeRng(1));
    const seen = [];
    for (let i = 0; i < 7; i++) { seen.push(r.order[r.at]); r = nextMatch(pack, p, r, makeRng(1)); }
    expect(seen).toEqual([0, 1, 2, 0, 1, 2, 0]);
  });

  it('shuffled: every entry once per round, the same order for the same seed, never the same match twice in a row', () => {
    const p = list('shuffle', 5);
    const rng = makeRng(42);
    let r = startPlaylist(pack, p, 'openoca', rng);
    expect(startPlaylist(pack, p, 'openoca', makeRng(42)).order).toEqual(r.order);
    expect([...r.order].sort()).toEqual([0, 1, 2, 3, 4]);
    let last = -1;
    for (let i = 0; i < 50; i++) {
      const now = r.order[r.at];
      expect(now).not.toBe(last);
      last = now;
      r = nextMatch(pack, p, r, rng);
    }
  });

  it('a match without a theme gets a random one: all of them once before any comes back, never the one on the table', () => {
    const p = list('sequence', 3), themes = [...pack.themes.keys()], rng = makeRng(9);
    expect(themes.length).toBeGreaterThan(2);
    let r = startPlaylist(pack, p, 'openoca', rng), last = 'openoca';
    const worn: string[] = [];
    for (let i = 0; i < 40; i++) {
      const { theme } = matchAt(p, r);
      expect(theme).not.toBe(last);
      worn.push(last = theme);
      r = nextMatch(pack, p, r, rng);
    }
    // The one on the table at the start counts as seen: then the others, each once.
    expect(new Set(worn.slice(0, themes.length - 1)).size).toBe(themes.length - 1);
    expect(new Set(worn)).toEqual(new Set(themes));
    expect(matchAt(p, startPlaylist(pack, p, 'openoca', makeRng(3)))).toEqual(matchAt(p, startPlaylist(pack, p, 'openoca', makeRng(3))));
  });

  it('a match with its own theme wears it, whatever was worn before', () => {
    const p: PackPlaylist = { ...list('sequence', 2), entries: [{ ruleset: 'sprint', theme: 'japan' }, { ruleset: 'night-run', theme: 'japan' }] };
    const r = startPlaylist(pack, p, 'japan', makeRng(1));
    expect(matchAt(p, r)).toEqual({ ruleset: 'sprint', theme: 'japan' });
    expect(matchAt(p, nextMatch(pack, p, r, makeRng(1)))).toEqual({ ruleset: 'night-run', theme: 'japan' });
  });

  it('openoca has its four playlists, every match on a random theme', () => {
    const rulesets = (id: string): string[] => pack.playlists.get(id)!.entries.map(e => e.ruleset);
    const modes = (id: string): (string | undefined)[] => rulesets(id).map(r => pack.rulesets.get(r)!.mode);
    expect([...pack.playlists.values()].every(p => p.entries.every(e => e.theme === null))).toBe(true);
    // Every Mode exactly once, so a new Mode is missed here.
    expect(modes('grand-tour').sort()).toEqual([...pack.modes.keys()].sort());
    // Only the team's Modes, with every Ruleset they have.
    expect(new Set(modes('coop-bonanza').map(m => pack.modes.get(m!)!.kind))).toEqual(new Set(['coop']));
    expect(rulesets('coop-bonanza').sort()).toEqual([...pack.rulesets.values()].filter(r => pack.modes.get(r.mode)!.kind === 'coop').map(r => r.id).sort());
    // Everyone for themselves: no team.
    expect(modes('rivals').some(m => pack.modes.get(m!)!.kind === 'coop')).toBe(false);
    expect(pack.playlists.get('quick-mix')).toMatchObject({ order: 'shuffle' });
  });

  it('every playlist can be played by two to six', () => {
    for (const p of pack.playlists.values()) for (const n of [2, 6]) {
      const t = p.players.total ?? [1, Infinity];
      expect(n >= t[0] && n <= t[1], `${p.id} with ${n}`).toBe(true);
    }
  });
});
