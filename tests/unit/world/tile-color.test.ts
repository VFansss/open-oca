// design/gdd/themes.md, AC-06: a theme's tile_plain colours the plain tiles, and only them.
import { describe, expect, it } from 'vitest';
import { dangerColor, tileColor } from '../../../src/world/components/figures';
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

describe('a question tile (GDD 34 rule 7, playtest of 2026-12-20)', () => {
  const q = { index: 3, type: 'q_history', name: 'Storia', text: undefined, look: 'q_history', effects: [{ type: 'question', category: 'history' }], relief: 'neutral' } as const;
  const cats = new Map([['history', '#c8553d']]);

  it('wears its category colour, also in a theme that colours its relief', () => {
    const plain = tileColor(q as never, 3, 42, '#f3e7cf', undefined, cats);
    expect(plain).toBe('#d58169');
    const themed = tileColor(q as never, 3, 42, '#f3e7cf', { neutral: '#393256' }, cats);
    expect(themed).toBe(plain);
  });

  it('a theme may still give the look its own colour', () => {
    expect(tileColor(q as never, 3, 42, '#f3e7cf', { q_history: '#ff0000', neutral: '#393256' }, cats)).toBe('#ff0000');
  });

  it('GDD 36 rule 11: the last tiles redden toward an end nobody must reach; a special tile keeps its colour', () => {
    const goose = { index: 38, type: 'goose', name: 'Goose', text: undefined, look: 'goose', effects: [], relief: 'bonus' } as const;
    expect(dangerColor(undefined, 7, 6)).toBeNull();
    const green = (hex: string | null): number => parseInt(hex!.slice(3, 5), 16);
    const reds = [6, 5, 4, 3, 2, 1, 0].map(left => green(dangerColor(undefined, left, 6)));
    expect(reds).toEqual([...reds].sort((a, b) => b - a)); // less and less green
    expect(new Set(reds).size).toBe(7);
    expect(dangerColor(goose, 2, 6)).toBeNull();
    expect(dangerColor(goose, 0, 6)).not.toBeNull();
  });
});
