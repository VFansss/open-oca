import { describe, expect, it } from 'vitest';
import { crampedRows, type RankedRow } from '../../../src/ui/cramped-rows';

/** Players in turn order with their tile; `rank` marks a finished player. */
const at = (...spec: [string, number, number?][]): RankedRow[] =>
  spec.map(([id, pos, rank]) => ({ id, pos, finishedRank: rank ?? null }));

// 'a' is the human in most tests: turn order a b c d e f.
const six = at(['a', 10], ['b', 30], ['c', 5], ['d', 20], ['e', 1], ['f', 8]);

describe('crampedRows', () => {
  it('shows every player in turn order when they fit', () => {
    const rows = at(['a', 1], ['b', 9], ['c', 4]);
    expect(crampedRows(rows, 'b', 'a', 3)).toEqual({ ids: ['a', 'b', 'c'], hidden: 0, gapAfter: null });
  });

  it('keeps the human first while an AI plays, then the leader and the player on screen', () => {
    expect(crampedRows(six, 'd', 'a', 3)).toEqual({ ids: ['a', 'b', 'd'], hidden: 3, gapAfter: 1 });
  });

  it('shows the next in turn after the human on the human\'s own turn', () => {
    expect(crampedRows(six, 'a', 'a', 3)).toEqual({ ids: ['a', 'b', 'c'], hidden: 3, gapAfter: 1 });
  });

  it('takes the second best as the leader row when the human leads', () => {
    expect(crampedRows(six, 'c', 'b', 3)).toEqual({ ids: ['b', 'd', 'c'], hidden: 3, gapAfter: 1 });
  });

  it('skips the player on screen in the third row when they are the leader', () => {
    expect(crampedRows(six, 'b', 'a', 3)).toEqual({ ids: ['a', 'b', 'c'], hidden: 3, gapAfter: 1 });
  });

  it('fills the free places from the player on screen onwards, wrapping round', () => {
    expect(crampedRows(six, 'e', 'a', 4)).toEqual({ ids: ['a', 'b', 'e', 'f'], hidden: 2, gapAfter: 1 });
    expect(crampedRows(six, 'f', 'c', 4)).toEqual({ ids: ['c', 'b', 'f', 'a'], hidden: 2, gapAfter: 1 });
  });

  it('puts finished players behind the ones still playing', () => {
    const rows = at(['a', 63, 1], ['b', 30], ['c', 5], ['d', 20], ['e', 1]);
    expect(crampedRows(rows, 'd', 'c', 3)).toEqual({ ids: ['c', 'a', 'd'], hidden: 2, gapAfter: 1 });
    expect(crampedRows(rows, 'e', 'c', 4)).toEqual({ ids: ['c', 'a', 'e', 'b'], hidden: 1, gapAfter: 1 });
  });

  it('ranks a finished player above anyone still on the board', () => {
    const rows = at(['a', 40], ['b', 63, 2], ['c', 63, 1], ['d', 50]);
    expect(crampedRows(rows, 'd', 'a', 3).ids.slice(0, 2)).toEqual(['a', 'c']);
  });

  it('breaks a tie on the tile by turn order', () => {
    const rows = at(['a', 1], ['b', 7], ['c', 7], ['d', 2]);
    expect(crampedRows(rows, 'a', 'a', 3).ids[1]).toBe('b');
  });

  it('starts from the first player in turn when no loop is on screen', () => {
    expect(crampedRows(six, null, 'c', 3)).toEqual({ ids: ['c', 'b', 'a'], hidden: 3, gapAfter: 1 });
  });

  it('leads with the player on screen when there is no human to keep', () => {
    expect(crampedRows(six, 'd', null, 3)).toEqual({ ids: ['d', 'b', 'e'], hidden: 3, gapAfter: 1 });
  });

  it('always shows the human and the leader, even with a limit of 2 or less', () => {
    expect(crampedRows(six, 'd', 'a', 2)).toEqual({ ids: ['a', 'b'], hidden: 4, gapAfter: 1 });
    expect(crampedRows(six, 'd', 'a', 1)).toEqual({ ids: ['a', 'b'], hidden: 4, gapAfter: 1 });
  });
});
