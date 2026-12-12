// Values pinned by the determinism contract (ADR-0001; design/gdd/director.md, AC-18 and
// AC-22), shared by the Node tests and the browser check so both compare to one source.

/** D1 test vectors: the first three mulberry32 values of each seed, to 10 decimals. */
export const RNG_VECTORS: Readonly<Record<number, readonly string[]>> = {
  0: ['0.2664292087', '0.0003297457', '0.2232720274'],
  7: ['0.0117047532', '0.0619582576', '0.9769076328'],
  4294967295: ['0.8964226141', '0.1894782567', '0.7156526782'],
};

/**
 * The final log hash of the openoca match with seed 7, 4 AIs (src/play/determinism-check.ts).
 * Pinned 2026-12-06, re-pinned the same day for the well's even escape, the bankrupt event's
 * `release`, "tira ancora" / the goose outside a turn (S2-2) and the director presence
 * window (D2-4); re-pinned 2026-12-07 for the four new openoca themes, then their scenes, interfaces and texts (pack content only: the
 * chain starts from the pack hash); re-pinned 2026-12-12 for the Christmas theme (pack content only: without its
 * folder the old hash cdbd80499afddc14 comes back). A change of the engine's rules changes it: update it only together with
 * the game version (ADR-0001, Consequences).
 */
export const PINNED_SEED7_HASH = 'd2a3429d5e7603b5';
