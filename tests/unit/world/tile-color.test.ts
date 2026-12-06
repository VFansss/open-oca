// design/gdd/themes.md, AC-06: a theme's tile_plain colours the plain tiles, and only them.
import { describe, expect, it } from 'vitest';
import { tileColor } from '../../../src/world/components/figures';

describe('tileColor', () => {
  it('a plain tile takes the theme colour; the start, the finish and special tiles keep theirs', () => {
    expect(tileColor(undefined, 5, 63, '#123456')).toBe('#123456');
    expect(tileColor(undefined, 0, 63, '#123456')).not.toBe('#123456');
    expect(tileColor(undefined, 63, 63, '#123456')).not.toBe('#123456');
  });
});
