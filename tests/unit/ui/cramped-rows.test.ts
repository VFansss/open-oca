import { describe, expect, it } from 'vitest';
import { crampedRows, type RankedRow } from '../../../src/ui/cramped-rows';

/** Players in turn order with their tile; `rank` marks a finished player. */
const at = (...spec: [string, number, number?][]): RankedRow[] =>
  spec.map(([id, pos, rank]) => ({ id, pos, finishedRank: rank ?? null }));

const six = at(['a', 10], ['b', 30], ['c', 5], ['d', 20], ['e', 1], ['f', 8]);

describe('crampedRows', () => {
  it('shows every player in turn order when they fit', () => {
    const rows = at(['a', 1], ['b', 9], ['c', 4]);
    expect(crampedRows(rows, 'b', 3)).toEqual({ ids: ['a', 'b', 'c'], hidden: 0, gapAfter: null });
  });

  it('shows the current player, the leader, then the next in turn on a phone', () => {
    expect(crampedRows(six, 'd', 3)).toEqual({ ids: ['d', 'b', 'e'], hidden: 3, gapAfter: 1 });
  });

  it('takes the second best as the leader row when the current player leads', () => {
    expect(crampedRows(six, 'b', 3)).toEqual({ ids: ['b', 'd', 'c'], hidden: 3, gapAfter: 1 });
  });

  it('fills the free places with the next players in turn, wrapping round', () => {
    expect(crampedRows(six, 'e', 4)).toEqual({ ids: ['e', 'b', 'f', 'a'], hidden: 2, gapAfter: 1 });
  });

  it('puts finished players behind the ones still playing among the next in turn', () => {
    const rows = at(['a', 63, 1], ['b', 30], ['c', 5], ['d', 20], ['e', 1]);
    expect(crampedRows(rows, 'd', 3)).toEqual({ ids: ['d', 'a', 'e'], hidden: 2, gapAfter: 1 });
    expect(crampedRows(rows, 'c', 4)).toEqual({ ids: ['c', 'a', 'd', 'e'], hidden: 1, gapAfter: 1 });
  });

  it('ranks a finished player above anyone still on the board', () => {
    const rows = at(['a', 40], ['b', 63, 2], ['c', 63, 1], ['d', 50]);
    expect(crampedRows(rows, 'a', 3).ids.slice(0, 2)).toEqual(['a', 'c']);
  });

  it('breaks a tie on the tile by turn order', () => {
    const rows = at(['a', 1], ['b', 7], ['c', 7], ['d', 2]);
    expect(crampedRows(rows, 'a', 3).ids[1]).toBe('b');
  });

  it('starts from the first player in turn when no loop is on screen', () => {
    expect(crampedRows(six, null, 3)).toEqual({ ids: ['a', 'b', 'c'], hidden: 3, gapAfter: 1 });
  });

  it('shows the current player and the leader when the limit is 2 or less', () => {
    expect(crampedRows(six, 'd', 2)).toEqual({ ids: ['d', 'b'], hidden: 4, gapAfter: 1 });
    expect(crampedRows(six, 'd', 1)).toEqual({ ids: ['d', 'b'], hidden: 4, gapAfter: 1 });
  });
});
