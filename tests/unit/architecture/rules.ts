/**
 * The architecture rules the tests in this folder enforce (ADR-0001, ADR-0003).
 * The forbidden APIs and the package allowlist live only here.
 */

/**
 * Global names `src/game/` must never use: the logic is synchronous, headless
 * and takes chance only from the injected Rng (ADR-0001). `Math.random` is
 * matched as a member access; the others as bare global names.
 */
export const FORBIDDEN_GLOBALS: readonly string[] = [
  'Date',
  'performance',
  'setTimeout',
  'setInterval',
  'crypto',
  'fetch',
  'localStorage',
  'window',
  'document',
  'navigator',
  'requestAnimationFrame',
  'console',
  'async',
  'await',
  'Promise',
];

/** Member accesses `src/game/` must never use. */
export const FORBIDDEN_MEMBERS: readonly string[] = ['Math.random'];

/**
 * Packages `src/game/` may import. `zod/mini` is ADR-0002's future dependency,
 * not yet in package.json.
 */
export const GAME_PACKAGE_ALLOWLIST: readonly string[] = ['zod/mini'];
