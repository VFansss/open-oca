// design/gdd/accessibility.md (GDD 24 rule 7) — the gamepad: what the browser says of it, its presses and the focus.
import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { PAD, PadReader, focusTowards, padStyleOf, readPad, type Box, type PadReading, type RawPad } from '../../../src/play/gamepad';

const T = config.gamepad;
/** A pad as the browser gives it: `down` buttons and the axes that are not at rest. */
function raw(down: number[] = [], axes: Record<number, number> = {}, mapping = 'standard', count = 4): RawPad {
  return {
    mapping,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
    axes: Array.from({ length: count }, (_, i) => axes[i] ?? 0),
  };
}
const pad = (...down: number[]): PadReading => readPad(raw(down), T);
const pressed = (r: PadReading): number[] => r.down.flatMap((d, i) => (d ? [i] : []));
/** A reader that has already seen the pad at rest. */
function reader(): PadReader { const r = new PadReader(T); r.step(0, pad(), 'xbox'); return r; }

describe('reading a pad', () => {
  it('gives the standard buttons that are down, a trigger pressed halfway too', () => {
    expect(pressed(pad(PAD.bottom, PAD.rb))).toEqual([PAD.bottom, PAD.rb]);
    const half: RawPad = { ...raw(), buttons: raw().buttons.map((b, i) => (i === PAD.rt ? { pressed: false, value: 0.6 } : b)) };
    expect(pressed(readPad(half, T))).toEqual([PAD.rt]);
  });

  it('takes the left stick as the d-pad, one direction at a time, and not when it barely moves', () => {
    expect(pressed(readPad(raw([], { 0: 0.9, 1: 0.6 }), T))).toEqual([PAD.dpadRight]);
    expect(pressed(readPad(raw([], { 1: -0.9 }), T))).toEqual([PAD.dpadUp]);
    expect(pressed(readPad(raw([], { 0: T.stickPress - 0.05 }), T))).toEqual([]);
  });

  it('gives the right stick only past its rest, from 0 to all the way', () => {
    expect(readPad(raw([], { 2: T.stickRest, 3: -1 }), T)).toMatchObject({ x: 0, y: -1 });
    expect(readPad(raw([], { 2: 1 }), T).x).toBe(1);
  });

  it('without the standard mapping finds the d-pad in two axes, or in one', () => {
    expect(pressed(readPad(raw([], { 6: -1 }, '', 8), T))).toEqual([PAD.dpadLeft]);
    expect(pressed(readPad(raw([], { 7: 1 }, '', 8), T))).toEqual([PAD.dpadDown]);
    // Windows' one-axis d-pad: -1 is up, then clockwise in sevenths; past 1 it is at rest.
    const hat = (v: number): number[] => pressed(readPad(raw([], { 9: v }, '', 10), T));
    expect(hat(-1)).toEqual([PAD.dpadUp]);
    expect(hat(-3 / 7)).toEqual([PAD.dpadRight]);
    expect(hat(1 / 7)).toEqual([PAD.dpadDown]);
    expect(hat(5 / 7)).toEqual([PAD.dpadLeft]);
    expect(hat(9 / 7)).toEqual([]);
    expect(hat(0)).toEqual([]); // before its first move the browser says 0
  });

  it('without the standard mapping leaves the view still: a trigger at rest looks like a stick', () => {
    expect(readPad(raw([], { 2: -1, 3: 1 }, '', 8), T)).toMatchObject({ x: 0, y: 0 });
  });
});

describe('the presses of a pad', () => {
  it('stand for the keys of the game', () => {
    const keys = (b: number): string[] => reader().step(0, pad(b), 'xbox').keys;
    expect([PAD.left, PAD.top, PAD.lb, PAD.rb].map(keys)).toEqual([['Digit1'], ['Digit2'], ['Digit3'], ['Digit4']]);
    expect([PAD.right, PAD.rt, PAD.lt, PAD.view, PAD.start, PAD.rs].map(keys)).toEqual([['Escape'], ['KeyT'], ['KeyL'], ['KeyI'], ['PadStart'], ['PadCentre']]);
  });

  it('confirm at the bottom and go back on the right, and the other way round on a Nintendo pad', () => {
    expect(reader().step(0, pad(PAD.bottom), 'xbox')).toMatchObject({ confirm: true, keys: [] });
    expect(reader().step(0, pad(PAD.bottom), 'playstation')).toMatchObject({ confirm: true, keys: [] });
    expect(reader().step(0, pad(PAD.right), 'nintendo')).toMatchObject({ confirm: true, keys: [] });
    expect(reader().step(0, pad(PAD.bottom), 'nintendo')).toMatchObject({ confirm: false, keys: ['Escape'] });
  });

  it('count once, however long a button is held', () => {
    const r = reader();
    expect(r.step(0.5, pad(PAD.bottom), 'xbox').confirm).toBe(true);
    expect(r.step(0.5, pad(PAD.bottom), 'xbox').confirm).toBe(false);
    r.step(0.5, pad(), 'xbox');
    expect(r.step(0.5, pad(PAD.bottom), 'xbox').confirm).toBe(true);
  });

  it('do nothing with what is down when the pad is first seen, but show its symbols', () => {
    const r = new PadReader(T);
    expect(r.step(0, pad(PAD.bottom, PAD.start), 'xbox')).toMatchObject({ keys: [], confirm: false, used: true });
    expect(new PadReader(T).step(0, pad(), 'xbox').used).toBe(false);
  });

  it('move again while a direction is held: after a wait, then at a steady pace', () => {
    const r = reader(), dt = 0.02;
    let moves = 0;
    const hold = (seconds: number): number => { moves = 0; for (let t = 0; t < seconds - 1e-9; t += dt) moves += r.step(dt, pad(PAD.dpadDown), 'xbox').moves.length; return moves; };
    expect(hold(dt)).toBe(1);
    expect(hold(T.repeatAfter - 2 * dt)).toBe(0);
    expect(hold(T.repeatEvery * 5)).toBeGreaterThanOrEqual(4);
    r.step(dt, pad(), 'xbox');
    expect(hold(dt)).toBe(1);
  });

  it('a stick that turns the view does not count as a press', () => {
    expect(reader().step(0, readPad(raw([], { 2: 1 }), T), 'xbox')).toMatchObject({ x: 1, used: false });
  });
});

describe('the symbols of a pad', () => {
  it('are its maker\'s by its name, and Xbox\'s for a pad nobody knows', () => {
    expect(padStyleOf('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padStyleOf('DualSense Wireless Controller')).toBe('playstation');
    expect(padStyleOf('057e-2009-Pro Controller')).toBe('nintendo');
    expect(padStyleOf('Joy-Con (L/R)')).toBe('nintendo');
    expect(padStyleOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(padStyleOf('Retroid Pocket Controller')).toBe('xbox');
  });
});

describe('the focus moving on the screen', () => {
  const box = (left: number, top: number, w = 100, h = 40): Box => ({ left, top, right: left + w, bottom: top + h });
  // Two columns of three buttons, and a wide one under them.
  const grid = [box(0, 0), box(200, 0), box(0, 60), box(200, 60), box(0, 120), box(200, 120), box(0, 200, 300)];

  it('goes to the nearest control on that side', () => {
    expect(focusTowards(grid, 0, 'down')).toBe(2);
    expect(focusTowards(grid, 0, 'right')).toBe(1);
    expect(focusTowards(grid, 3, 'left')).toBe(2);
    expect(focusTowards(grid, 5, 'up')).toBe(3);
    expect(focusTowards(grid, 5, 'down')).toBe(6);
  });

  it('left and right stay on the row, and stop at its ends', () => {
    expect(focusTowards(grid, 1, 'right')).toBe(1);
    expect(focusTowards(grid, 6, 'right')).toBe(6);
  });

  it('up and down go round at the ends, in the same column, unless told not to', () => {
    expect(focusTowards(grid, 6, 'down')).toBe(0);
    expect(focusTowards([box(0, 0), box(200, 0), box(0, 60), box(200, 60)], 1, 'up')).toBe(3);
    expect(focusTowards(grid, 6, 'down', false)).toBe(6);
  });

  it('reaches every control of a screen from any other', () => {
    for (let from = 0; from < grid.length; from++) {
      const seen = new Set([from]), todo = [from];
      while (todo.length) {
        const at = todo.pop()!;
        for (const d of ['up', 'down', 'left', 'right'] as const) { const to = focusTowards(grid, at, d); if (!seen.has(to)) { seen.add(to); todo.push(to); } }
      }
      expect(seen.size).toBe(grid.length);
    }
  });

  it('starts from the first control when none has the focus', () => {
    expect(focusTowards(grid, -1, 'down')).toBe(0);
    expect(focusTowards([], -1, 'down')).toBe(-1);
  });
});
