// Accessibility (design/gdd/accessibility.md, GDD 24): the pure parts — the colour-blind
// palette, the next choice of a stepped option, and the gamepad mapped to the keys the game
// already reads. No DOM here: main.ts reads `navigator.getGamepads()` and feeds the snapshot.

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

/** The buttons of a gamepad this game reads, in the standard mapping's indices (W3C Gamepad). */
export const PAD = { a: 0, b: 1, x: 2, y: 3, rb: 5, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;

/** One pad's state this frame: which standard buttons are down. */
export type PadButtons = readonly boolean[];

/** What a pad's new presses mean (rule 7): keys the game already reads, and focus moves. */
export interface PadInput {
  /** Key codes to press, as the keyboard would (`Enter`, `Escape`, `Digit1`, …). */
  readonly keys: string[];
  /** Focus moves among the visible controls: -1 back, +1 forward. */
  readonly focus: (-1 | 1)[];
  /** True when A was pressed: the focused control is clicked, if there is one. */
  readonly activate: boolean;
}

/** The keys each button stands for (rule 7). A is Enter, unless a control has the focus. */
const PAD_KEYS: readonly [number, string][] = [
  [PAD.b, 'Escape'], [PAD.start, 'Escape'], [PAD.x, 'Digit1'], [PAD.y, 'Digit2'], [PAD.rb, 'KeyT'],
];

/**
 * The presses of this frame against the last one: only a button going down counts, so a held
 * button acts once. `focused` says whether a control has the focus: then A clicks it, else A is Enter.
 */
export function padPresses(now: PadButtons, before: PadButtons, focused: boolean): PadInput {
  const down = (i: number): boolean => now[i] === true && before[i] !== true;
  const keys = PAD_KEYS.filter(([b]) => down(b)).map(([, k]) => k);
  const activate = down(PAD.a) && focused;
  if (down(PAD.a) && !focused) keys.unshift('Enter');
  const focus: (-1 | 1)[] = [];
  if (down(PAD.up) || down(PAD.left)) focus.push(-1);
  if (down(PAD.down) || down(PAD.right)) focus.push(1);
  return { keys, focus, activate };
}

/** The index to focus after a move among `count` controls, from `current` (-1 is none): it wraps. */
export function moveFocus(count: number, current: number, step: -1 | 1): number {
  if (count === 0) return -1;
  if (current < 0) return step === 1 ? 0 : count - 1;
  return (current + step + count) % count;
}
