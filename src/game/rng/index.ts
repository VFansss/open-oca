// Seeded randomness: every gameplay random call reads an Rng, never Math.random,
// so the same seed replays the same game (tests, replays and, later, netcode).

/** A random number generator returning floats in [0, 1). */
export type Rng = () => number;

/**
 * A seeded random number generator (mulberry32).
 * @param seed any integer; the same seed always yields the same sequence.
 */
export function makeRng(seed: number): Rng {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * An integer in [min, max], both included.
 * @param rng the generator to read.
 */
export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One element of a non-empty list, picked with the generator. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick: empty list');
  return items[Math.floor(rng() * items.length)];
}
