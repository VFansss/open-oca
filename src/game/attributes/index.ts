// Attributes: named numeric values any entity can carry (a player, the director,
// a timeline entry). Events read and change them; the pack declares which exist.
// Implements design/gdd/attributes.md, Formulas F1–F4.

/** No attribute goes beyond ±9 999 (GDD 4, F1: board-game numbers, short pills on a phone). */
export const ATTRIBUTE_LIMIT = 9999;

/** A pack's optional bounds for one attribute; they can narrow ±9 999, never widen it. */
export interface AttributeBounds {
  min?: number;
  max?: number;
}

/** One change as the log records it: what was asked, what happened, the value after. */
export interface AttributeChange {
  requested: number;
  applied: number;
  value: number;
}

const clamp = (v: number, b: AttributeBounds): number =>
  Math.min(Math.min(b.max ?? ATTRIBUTE_LIMIT, ATTRIBUTE_LIMIT), Math.max(Math.max(b.min ?? -ATTRIBUTE_LIMIT, -ATTRIBUTE_LIMIT), v));

/** F1: `new = clamp(old + delta, lo, hi)`; the player sees `applied = new − old`. */
export function applyDelta(old: number, delta: number, bounds: AttributeBounds): AttributeChange {
  const value = clamp(old + delta, bounds);
  return { requested: delta, applied: value - old, value };
}

/** F2: a delta between `min` and `max` inclusive, every value equally likely; `r` in [0, 1) from the seeded rng. */
export function randomDelta(min: number, max: number, r: number): number {
  return min + Math.floor(r * (max - min + 1));
}

/** F3: `new = clamp(set, lo, hi)`; `requested` is the change the set asked for. */
export function applySet(old: number, set: number, bounds: AttributeBounds): AttributeChange {
  const value = clamp(set, bounds);
  return { requested: set - old, applied: value - old, value };
}

/** A threshold a trigger rule watches (GDD 4, rule 9). */
export type Threshold = { at_most: number } | { at_least: number };

/** True when `value` is on the side of the threshold that fires. */
function pastThreshold(t: Threshold, value: number): boolean {
  return 'at_most' in t ? value <= t.at_most : value >= t.at_least;
}

/**
 * F4: one threshold for one entity. Armed while the value is on the safe side;
 * it fires once when an evaluation finds the value past it, then re-arms only
 * after an evaluation finds it back on the safe side.
 */
export class ThresholdWatch {
  private armed: boolean;

  /** @param initial the value at match start: already past the threshold means not armed. */
  constructor(readonly threshold: Threshold, initial: number) {
    this.armed = !pastThreshold(threshold, initial);
  }

  /** Evaluates the value at an evaluation point (end of an effect list); true when the threshold fires. */
  evaluate(value: number): boolean {
    const past = pastThreshold(this.threshold, value);
    const fires = this.armed && past;
    this.armed = !past;
    return fires;
  }
}

/** A bag of named numbers. A missing name reads as 0. */
export class Attributes {
  private readonly values = new Map<string, number>();

  /** @param initial starting values, by attribute id. */
  constructor(initial: Readonly<Record<string, number>> = {}) {
    for (const [id, v] of Object.entries(initial)) this.values.set(id, v);
  }

  /** The value of `id`, or 0 when it was never set. */
  get(id: string): number {
    return this.values.get(id) ?? 0;
  }

  /** True when `id` has been set. */
  has(id: string): boolean {
    return this.values.has(id);
  }

  /** Sets `id` to `value`. */
  set(id: string, value: number): void {
    this.values.set(id, value);
  }

  /**
   * Adds `delta` (negative to subtract) to `id`.
   * @returns the new value.
   */
  add(id: string, delta: number): number {
    const next = this.get(id) + delta;
    this.values.set(id, next);
    return next;
  }

  /** A plain copy, for snapshots and the UI. */
  toJSON(): Record<string, number> {
    return Object.fromEntries(this.values);
  }
}
