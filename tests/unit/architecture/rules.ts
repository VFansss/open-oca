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

/** A top-level part of `src/`: a folder, or `root` for the files directly in `src/`. */
export type Area = 'game' | 'play' | 'ui' | 'world' | 'utils' | 'root';

/**
 * Who may import whom (ADR-0003, Regole di import). `game` may import only
 * other `game` systems, through their `index.ts`. `config` is `src/config.ts`,
 * the tuning values: every area except `game` may read it (not in the ADR's
 * table; `ui/hud.ts` and the 3D scene need its types, and `game/` stays pure).
 */
export const AREA_IMPORTS: Readonly<Record<Area, readonly (Area | 'config')[]>> = {
  game: ['game'],
  play: ['game', 'utils', 'config'],
  ui: ['game', 'play', 'utils', 'config'],
  world: ['game', 'play', 'utils', 'config'],
  utils: [],
  root: ['game', 'play', 'ui', 'world', 'utils', 'root'],
};

/** Packages each area may import; `root` may import any package. */
export const AREA_PACKAGES: Readonly<Record<Exclude<Area, 'root'>, readonly string[]>> = {
  game: GAME_PACKAGE_ALLOWLIST,
  play: [],
  ui: [],
  world: ['three'],
  utils: [],
};

/**
 * Old folder names read as their ADR-0003 area until the migration moves them.
 * `render/` becomes `world/` in story 006, which deletes this entry.
 */
export const LEGACY_AREAS: Readonly<Record<string, Area>> = { render: 'world' };
