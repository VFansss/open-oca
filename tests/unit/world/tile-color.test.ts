// design/gdd/themes.md, AC-06: a theme's tile_plain colours the plain tiles, and only them.
import { describe, expect, it } from 'vitest';
import { tileColor } from '../../../src/world/components/figures';
import { numberInk } from '../../../src/world/components/board-scene';

describe('tileColor', () => {
  it('a plain tile takes the theme colour; the start, the finish and special tiles keep theirs', () => {
    expect(tileColor(undefined, 5, 63, '#123456')).toBe('#123456');
    expect(tileColor(undefined, 0, 63, '#123456')).not.toBe('#123456');
    expect(tileColor(undefined, 63, 63, '#123456')).not.toBe('#123456');
  });

  it('GDD 32 AC-07: a tile number is dark on a light tile and light on a dark theme tile', () => {
    expect(numberInk('#f3e7cf')).toBe(numberInk('#fbf6ec'));
    expect(numberInk('#1c2038')).not.toBe(numberInk('#f3e7cf'));
    expect(numberInk('#241e22')).toBe(numberInk('#1a1426'));
  });
});
