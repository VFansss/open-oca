// The gamepad (design/gdd/accessibility.md, GDD 24 rule 7): what the browser says of a pad read as
// the W3C standard buttons, its new presses as the keys the game already reads, and the move of the
// focus towards the control on that side. Pure: main.ts reads `navigator.getGamepads()` and acts.

/** The buttons in the standard mapping's indices (W3C Gamepad), by where they are on the pad. */
export const PAD = {
  bottom: 0, right: 1, left: 2, top: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, start: 9, rs: 11,
  dpadUp: 12, dpadDown: 13, dpadLeft: 14, dpadRight: 15,
} as const;
const BUTTONS = 17;

/** Whose symbols a pad has on its buttons. */
export type PadStyle = 'xbox' | 'playstation' | 'nintendo';
export const PAD_STYLES: readonly PadStyle[] = ['xbox', 'playstation', 'nintendo'];
/** The setting: the symbols of the pad's maker, or always one of the three. */
export type PadChoice = 'auto' | PadStyle;

export type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: readonly [number, Dir][] = [[PAD.dpadUp, 'up'], [PAD.dpadDown, 'down'], [PAD.dpadLeft, 'left'], [PAD.dpadRight, 'right']];

/** How a pad feels, from data/config.json's `gamepad` block. */
export interface PadTuning {
  /** How far a stick moves (0 to 1) before it counts as the d-pad. */
  readonly stickPress: number;
  /** How far the right stick moves before it turns the view: a worn stick does not rest at 0. */
  readonly stickRest: number;
  /** Seconds a direction is held before the focus moves again, and then between moves. */
  readonly repeatAfter: number;
  readonly repeatEvery: number;
  /** The view with the stick all the way: pixels of drag, of scroll, and zoom, per second. */
  readonly turnPixels: number;
  readonly scrollPixels: number;
  readonly zoomRate: number;
}

/** The part of the browser's Gamepad read here. */
export interface RawPad {
  readonly mapping: string;
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly axes: readonly number[];
}

/** A pad now: the standard buttons down (the left stick as the d-pad), and the right stick, -1 to 1. */
export interface PadReading {
  readonly down: readonly boolean[];
  readonly x: number;
  readonly y: number;
}

/** A pad without the standard mapping may give its d-pad as one axis: these values, from up, clockwise. */
const HAT_AXIS = 9;
const hatStep = (v: number): number => {
  const i = Math.round((v + 1) * 3.5);
  return i >= 0 && i <= 7 && Math.abs(v - (i / 3.5 - 1)) < 0.05 ? i : -1;
};
/** Or as two axes, across and down. */
const HAT_X = 6, HAT_Y = 7;

/** Reads a pad: also one whose d-pad comes as axes, as some built-in controls do (BUG-005). */
export function readPad(p: RawPad, t: PadTuning): PadReading {
  const down = Array.from({ length: BUTTONS }, (_, i) => (p.buttons[i]?.pressed ?? false) || (p.buttons[i]?.value ?? 0) > 0.5);
  const at = (i: number): number => p.axes[i] ?? 0;
  const push = (x: number, y: number): void => {
    // One direction at a time: the one the stick leans to more.
    if (Math.max(Math.abs(x), Math.abs(y)) < t.stickPress) return;
    down[Math.abs(x) > Math.abs(y) ? (x < 0 ? PAD.dpadLeft : PAD.dpadRight) : (y < 0 ? PAD.dpadUp : PAD.dpadDown)] = true;
  };
  push(at(0), at(1));
  const standard = p.mapping === 'standard';
  if (!standard) {
    push(at(HAT_X), at(HAT_Y));
    const hat = p.axes.length > HAT_AXIS ? hatStep(at(HAT_AXIS)) : -1;
    if (hat >= 0) down[[PAD.dpadUp, PAD.dpadUp, PAD.dpadRight, PAD.dpadRight, PAD.dpadDown, PAD.dpadDown, PAD.dpadLeft, PAD.dpadLeft][hat]] = true;
  }
  const ease = (v: number): number => (Math.abs(v) <= t.stickRest ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - t.stickRest) / (1 - t.stickRest)));
  // Without the standard mapping axes 2 and 3 can be the triggers: the view stays where it is.
  return { down, x: standard ? ease(at(2)) : 0, y: standard ? ease(at(3)) : 0 };
}

/** What a pad asks in a step. */
export interface PadInput {
  /** Keys to press, as the keyboard would; `PadStart` and `PadCentre` have none of their own. */
  readonly keys: string[];
  /** Moves of the focus. */
  readonly moves: Dir[];
  /** The confirm button went down: it clicks the focused control, or is Enter. */
  readonly confirm: boolean;
  /** The right stick, -1 to 1. */
  readonly x: number;
  readonly y: number;
  /** True when the player pressed something: the screen shows this pad's symbols. */
  readonly used: boolean;
}

/** Which button confirms and which goes back: on a Nintendo pad A is on the right and B at the bottom. */
export function confirmButton(style: PadStyle): number { return style === 'nintendo' ? PAD.right : PAD.bottom; }
export function backButton(style: PadStyle): number { return style === 'nintendo' ? PAD.bottom : PAD.right; }

const PAD_KEYS: readonly [number, string][] = [
  [PAD.start, 'PadStart'], [PAD.left, 'Digit1'], [PAD.top, 'Digit2'], [PAD.lb, 'Digit3'], [PAD.rb, 'Digit4'],
  [PAD.lt, 'KeyL'], [PAD.rt, 'KeyT'], [PAD.view, 'KeyI'], [PAD.rs, 'PadCentre'],
];

/**
 * One pad through time: a button acts once when it goes down; a direction held moves again and
 * again. What is already down when the pad is first seen (the press that wakes it, an axis that
 * rests at its end) does nothing until it is let go.
 */
export class PadReader {
  private before: readonly boolean[] | null = null;
  private held: { button: number; left: number } | null = null;

  constructor(private readonly tuning: PadTuning) {}

  /** The presses of a step of `dt` seconds. */
  step(dt: number, now: PadReading, style: PadStyle): PadInput {
    const before = this.before ?? now.down;
    const woke = this.before === null && now.down.some(Boolean);
    this.before = now.down;
    const down = (i: number): boolean => now.down[i] && !before[i];
    const keys = PAD_KEYS.filter(([b]) => down(b)).map(([, k]) => k);
    if (down(backButton(style))) keys.push('Escape');
    const confirm = down(confirmButton(style));
    const moves: Dir[] = [];
    for (const [button, dir] of DIRS) if (down(button)) { moves.push(dir); this.held = { button, left: this.tuning.repeatAfter }; }
    if (this.held && !now.down[this.held.button]) this.held = null;
    if (this.held && !moves.length) {
      this.held.left -= dt;
      if (this.held.left <= 0) { this.held.left += this.tuning.repeatEvery; moves.push(DIRS.find(([b]) => b === this.held!.button)![1]); }
    }
    return { keys, moves, confirm, x: now.x, y: now.y, used: woke || keys.length > 0 || moves.length > 0 || confirm };
  }
}

/** The symbols of a pad from the name the browser gives it: its maker's, else Xbox's, the most common. */
export function padStyleOf(id: string): PadStyle {
  if (/054c|dualsense|dualshock|playstation|sony/i.test(id)) return 'playstation';
  if (/057e|nintendo|joy-?con|switch/i.test(id)) return 'nintendo';
  return 'xbox';
}

/** A control's place on the screen. */
export interface Box { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/** How much a control to the side costs against one straight ahead. */
const ASIDE = 3;

/**
 * The control to focus moving `dir` from `from`: the nearest one on that side, those in line
 * first. With `round`, up and down go round at the ends; left and right always stop. `from`
 * itself when there is none.
 */
export function focusTowards(boxes: readonly Box[], from: number, dir: Dir, round = true): number {
  const a = boxes[from];
  if (!a) return boxes.length ? 0 : -1;
  const across = dir === 'left' || dir === 'right', back = dir === 'left' || dir === 'up';
  /** A box along the way (near and far edge, growing ahead) and aside. */
  const way = (b: Box): [number, number, number, number] => {
    const [n, f, s, e] = across ? [b.left, b.right, b.top, b.bottom] : [b.top, b.bottom, b.left, b.right];
    return back ? [-f, -n, s, e] : [n, f, s, e];
  };
  const [near, far, side, end] = way(a);
  let best = from, cost = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return;
    const [n, f, s, e] = way(b);
    // Ahead: its middle past this one's far edge, or it starts there.
    if ((n + f) / 2 <= (near + far) / 2 || n < far - (far - near) / 2) return;
    const aside = Math.max(0, s - end, side - e);
    // Left and right stay on the row.
    if (across && aside > 0) return;
    const c = Math.max(0, n - far) + aside * ASIDE + Math.abs((s + e) / 2 - (side + end) / 2) / 10;
    if (c < cost) { cost = c; best = i; }
  });
  if (best !== from || across || !round) return best;
  // Nothing more that way: round to the other end, in the same column if it can.
  boxes.forEach((b, i) => {
    const [n, , s, e] = way(b);
    const c = n + Math.max(0, s - end, side - e) / 10;
    if (c < cost) { cost = c; best = i; }
  });
  return best;
}
