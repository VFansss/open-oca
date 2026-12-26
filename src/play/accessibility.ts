// Accessibility (design/gdd/accessibility.md, GDD 24): the pure parts — the colour-blind
// palette and the next choice of a stepped option. The gamepad is in gamepad.ts.

import { darkVariant } from '../game/pack';

/** A seat's colour and its dark variant, as the scene and the HUD take them. */
export interface SeatLook {
  readonly color: string;
  readonly dark: string;
}

/** The colour-blind palette (rule 4): config's colours in seat order, each with its dark variant. */
export function colorblindPalette(colors: readonly string[], ink: string): SeatLook[] {
  return colors.map(color => ({ color, dark: darkVariant(color, ink) }));
}

/** The next value of a stepped option (text size, reading time): after the last, the first. */
export function nextChoice(choices: readonly number[], current: number): number {
  const i = choices.indexOf(current);
  return choices[(i + 1) % choices.length];
}
