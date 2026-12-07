// design/gdd/themes.md, AC-06: a theme's tile_plain colours the plain tiles, and only them.
import { describe, expect, it } from 'vitest';
import { tileColor } from '../../../src/world/components/figures';
import { numberInk, sceneLights } from '../../../src/world/components/board-scene';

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

  it('GDD 32 rule 10: a theme colours the start, the finish, a look or a relief', () => {
    const goose = { index: 5, type: 'goose', name: 'Oca', text: undefined, look: 'goose', effects: [], relief: 'bonus' } as const;
    const theme = { start: '#111111', finish: '#222222', goose: '#333333', bonus: '#444444' };
    expect(tileColor(undefined, 0, 63, '#123456', theme)).toBe('#111111');
    expect(tileColor(undefined, 63, 63, '#123456', theme)).toBe('#222222');
    expect(tileColor(goose, 5, 63, '#123456', theme)).toBe('#333333');
    expect(tileColor({ ...goose, look: 'arrow' }, 5, 63, '#123456', theme)).toBe('#444444');
    expect(tileColor(undefined, 7, 63, '#123456', theme)).toBe('#123456');
  });

  it('GDD 32 rule 8: without its own lights a theme gets the art bible day and a night under forced_dark_sky', () => {
    const l = sceneLights(undefined);
    expect(l.day.sky).toBe('#cfe6f2');
    expect(l.night.sky).toBe('#90a0a9');
    expect(l.night.sun_intensity).toBeLessThan(l.day.sun_intensity);
  });
});
