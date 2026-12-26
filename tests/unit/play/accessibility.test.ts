// design/gdd/accessibility.md (GDD 24) — the colour-blind palette and the stepped options.
import { describe, expect, it } from 'vitest';
import { colorblindPalette, nextChoice } from '../../../src/play/accessibility';
import { config } from '../../../src/config';
import { deltaE } from '../../../src/game/pack/color';

describe('the colour-blind palette (rule 4)', () => {
  it('gives every seat the lobby offers a colour, each with a darker variant', () => {
    const p = colorblindPalette(config.accessibility.colorblindPlayers, config.accessibility.colorblindVariantInk);
    expect(p.length).toBeGreaterThanOrEqual(config.seats.length);
    for (const s of p) expect(s.dark).not.toBe(s.color);
  });

  it('keeps the seats the lobby offers far apart in colour (ΔE above 20)', () => {
    const colors = config.accessibility.colorblindPlayers.slice(0, config.seats.length);
    for (let i = 0; i < colors.length; i++)
      for (let j = i + 1; j < colors.length; j++) expect(deltaE(colors[i], colors[j])).toBeGreaterThan(20);
  });
});

describe('a stepped option (rules 2, 5)', () => {
  it('goes to the next choice and from the last back to the first', () => {
    expect(nextChoice([1, 1.25, 1.5], 1)).toBe(1.25);
    expect(nextChoice([1, 1.25, 1.5], 1.5)).toBe(1);
  });

  it('starts from the first when the current value is not a choice', () => {
    expect(nextChoice([1, 1.5, 2], 1.75)).toBe(1);
  });
});
