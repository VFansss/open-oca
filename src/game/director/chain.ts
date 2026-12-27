// The log's chain of hashes (ADR-0001): where it starts, the next link, and the frozen copy an
// entry keeps of its data.

import { canonical, Fnv64, fnv64, hashCanonical } from '../hash';
import type { MatchConfig } from './types';

/** ADR-0001: the next link of the chain. */
export function chainHash(prev: string, entryWithoutH: object): string {
  return hashCanonical(new Fnv64().text(prev), entryWithoutH).hex;
}

/**
 * A frozen plain-data copy, so a frozen log never freezes the caller's objects: what a
 * JSON round trip gives (undefined keys dropped, undefined in an array as null), in one pass.
 */
export function frozenCopy<T>(v: T): T {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return Object.freeze(v.map(x => (x === undefined ? null : frozenCopy(x)))) as T;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v)) {
    const x = (v as Record<string, unknown>)[k];
    if (x !== undefined) out[k] = frozenCopy(x);
  }
  return Object.freeze(out) as T;
}

/** h(−1): the chain starts from seed, pack, config and, when there is one, the setup code (ADR-0001, ADR-0004). */
export function chainStart(seed: number, packHash: string, config: MatchConfig, setup: string | null): string {
  return fnv64(canonical(setup === null ? { seed, pack: packHash, config } : { seed, pack: packHash, config, setup }));
}
