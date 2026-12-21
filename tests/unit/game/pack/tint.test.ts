// design/gdd/pack-format.md rule 13 (tint, decision of 2026-12-20): the mask of the pixels a
// figure recolours with the player's colour.
import { describe, expect, it } from 'vitest';
import { parseHex, tintMask } from '../../../../src/game/pack';

/** RGBA bytes of the given RGB pixels, opaque. */
const pixels = (...rgb: [number, number, number][]): Uint8Array => new Uint8Array(rgb.flatMap(([r, g, b]) => [r, g, b, 255]));

describe('tintMask', () => {
  it('takes the tint colour, the same cloth in shadow and in light, and leaves other colours', () => {
    const blue: [number, number, number] = [47, 95, 168];
    const mask = tintMask(pixels(blue, [30, 61, 108], [80, 128, 200], [168, 60, 47], [95, 95, 95], [240, 220, 200]), blue);
    expect(mask[0]).toBe(255); // the tint itself
    expect(mask[1]).toBeGreaterThan(200); // in shadow
    expect(mask[2]).toBeGreaterThan(200); // in light
    expect([mask[3], mask[4], mask[5]]).toEqual([0, 0, 0]); // red, grey, skin
  });

  it('a wider tolerance takes more', () => {
    const tint: [number, number, number] = [47, 95, 168];
    const near = pixels([60, 80, 150]);
    expect(tintMask(near, tint, 10)[0]).toBeLessThan(tintMask(near, tint, 60)[0]);
  });

  it('leaves transparent pixels out', () => {
    expect(tintMask(new Uint8Array([47, 95, 168, 0]), [47, 95, 168])[0]).toBe(0);
  });

  it('parseHex reads #rrggbb', () => {
    expect(parseHex('#2f5fa8')).toEqual([47, 95, 168]);
  });
});
