// design/gdd/accessibility.md (GDD 24) — the colour-blind palette, stepped options and the gamepad.
import { describe, expect, it } from 'vitest';
import { PAD, colorblindPalette, moveFocus, nextChoice, padPresses } from '../../../src/play/accessibility';
import { config } from '../../../src/config';
import { deltaE } from '../../../src/game/pack/color';

/** A pad snapshot with the given standard buttons down. */
function pad(...down: number[]): boolean[] {
  const b = Array<boolean>(17).fill(false);
  for (const i of down) b[i] = true;
  return b;
}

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

describe('the gamepad (rule 7)', () => {
  it('A with nothing focused is Enter: it rolls the die like the keyboard', () => {
    expect(padPresses(pad(PAD.a), pad(), false)).toEqual({ keys: ['Enter'], focus: [], activate: false });
  });

  it('A with a focused control clicks it instead', () => {
    expect(padPresses(pad(PAD.a), pad(), true)).toEqual({ keys: [], focus: [], activate: true });
  });

  it('B and Start are Escape, X and Y the first two options, RB the turbo', () => {
    expect(padPresses(pad(PAD.b), pad(), false).keys).toEqual(['Escape']);
    expect(padPresses(pad(PAD.start), pad(), false).keys).toEqual(['Escape']);
    expect(padPresses(pad(PAD.x, PAD.y), pad(), false).keys).toEqual(['Digit1', 'Digit2']);
    expect(padPresses(pad(PAD.rb), pad(), false).keys).toEqual(['KeyT']);
  });

  it('a held button acts once: only the frame it goes down counts', () => {
    expect(padPresses(pad(PAD.a, PAD.down), pad(PAD.a, PAD.down), false)).toEqual({ keys: [], focus: [], activate: false });
  });

  it('the d-pad moves the focus: up and left back, down and right forward', () => {
    expect(padPresses(pad(PAD.up), pad(), false).focus).toEqual([-1]);
    expect(padPresses(pad(PAD.right), pad(), false).focus).toEqual([1]);
  });

  it('focus moves wrap around the visible controls; with none focused they start at an end', () => {
    expect(moveFocus(3, -1, 1)).toBe(0);
    expect(moveFocus(3, -1, -1)).toBe(2);
    expect(moveFocus(3, 2, 1)).toBe(0);
    expect(moveFocus(3, 0, -1)).toBe(2);
    expect(moveFocus(0, -1, 1)).toBe(-1);
  });
});
