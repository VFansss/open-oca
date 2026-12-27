// The director's chance and small formulas, each a pure function (ADR-0001): what is drawn comes
// from the generator given, never from a clock or `Math`'s own.

import type { Rng } from '../rng';

/** D2: the drawn event's index, every one equally likely. */
export function drawIndex(r: number, n: number): number {
  return Math.floor(r * n);
}

/** GDD 36, K1: what a card's roll takes from the enemy: `ceil(die × hit) × times`. */
export function strikeDamage(total: number, hit: number, times: number): number {
  return Math.ceil(total * hit) * times;
}

/** GDD 34, Q1: the indices 0…n−1 shuffled by Fisher–Yates from the last one down, n−1 draws. */
export function shuffled(n: number, rng: Rng): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** True when `order` names each of 0…n−1 once: a question's answers in some order. */
export function isOrder(order: readonly number[], n: number): boolean {
  return order.length === n && new Set(order).size === n && order.every(i => Number.isInteger(i) && i >= 0 && i < n);
}
