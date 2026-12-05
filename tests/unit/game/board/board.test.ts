import { describe, expect, it } from 'vitest';
import { Board } from '../../../../src/game/board';
import { makePack } from '../fixtures';

describe('Board.walk', () => {
  it('walks forward tile by tile', () => {
    const b = new Board(makePack({ length: 10 }));
    expect(b.walk(2, 3)).toEqual({ path: [3, 4, 5], to: 5, bounced: false });
  });

  it('walks back and never goes below the start', () => {
    const b = new Board(makePack({ length: 10 }));
    expect(b.walk(2, -5)).toEqual({ path: [1, 0], to: 0, bounced: false });
  });

  it('bounces back from the finish when the finish must be exact', () => {
    const b = new Board(makePack({ length: 10 }));
    expect(b.walk(8, 4)).toEqual({ path: [9, 10, 9, 8], to: 8, bounced: true });
  });

  it('stops on the finish when the finish need not be exact', () => {
    const b = new Board(makePack({ length: 10, rules: { exact_finish: false } }));
    expect(b.walk(8, 4)).toEqual({ path: [9, 10], to: 10, bounced: false });
  });
});

describe('Board.tileAt', () => {
  it('returns the pack tile, or undefined for a plain tile', () => {
    const b = new Board(makePack({ tiles: { 3: { type: 'goose' } } }));
    expect(b.tileAt(3)).toEqual({ type: 'goose' });
    expect(b.tileAt(4)).toBeUndefined();
  });
});
