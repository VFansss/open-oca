// Attributes: named numeric values any entity can carry (a player, the director,
// a timeline entry). Events read and change them; the pack declares which exist.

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
