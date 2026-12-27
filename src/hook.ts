// What a check can read and drive: the one-shot's game-state hook, so a
// one-shot's scripted runs carry over when it grows into this layout. A canvas
// shows nothing to page snapshots, so Playwright drives the game through here.
//
//   window.game         scene, state, press(code), hold(code, on), step(n, draw); with the
//                       core loop marked (loop()), events too
//   window.GAME_CLOCK   a clock a check may inject before the game starts
//   window.GAME_AUDIO   an AudioContext a check may inject
//   window.GAME_PACK_PATCH  a change a check makes to a bundled pack's files before validation
//   ?manual=1           the loop does not run; only step() moves the game
//   ?scene=lobby        start in the lobby instead of the main menu
//   ?seed=<n>           the match seed; without it a manual check uses data/config.json's, a real match a random one
//   ?shots=1            the camera's slow-motion shots on in a manual check (off by default there)
//   ?countdown=1        the countdown before an offline match on in a manual check (off by default there)
//   ?music=1 / ?music=0 the soundtrack on in a manual check (off by default there) / off anywhere
//
// Players never see any of it. window.game is set once the game can be driven; a library that
// starts after the page loads (Phaser, PixiJS) sets it then, and until then window.game is the
// canvas (an element's id is a window property), so a check waits for window.game.step.

/** The hook the checks call, as window.game. */
export interface GameHook {
  readonly scene: string;
  readonly state: unknown;
  /** The key (a KeyboardEvent.code) goes down for one step. */
  press(code: string): void;
  /** The key is held down, or let go. */
  hold(code: string, on: boolean): void;
  /** Runs n steps of the game, then draws unless draw is false. */
  step(n?: number, draw?: boolean): void;
  /** Determinism checks (ADR-0001, GDD 1 AC-18 and AC-22): the same code paths as the Node tests. */
  readonly check?: {
    /** The first `n` values of the seeded generator, to 10 decimals. */
    rng(seed: number, n: number): string[];
    /** The final log hash of the check match on the bundled pack. */
    matchHash(seed: number): string;
    /** The same, on the cooperative Ruleset "All for goose" (GDD 35 AC-15). */
    coopHash?(seed: number): string;
    /** Of the check matches with seeds from…to, the longest: its seed and its log entries. */
    longest(from: number, to: number): { seed: number; entries: number };
    /** Milliseconds to replay the check match with `seed` from its record (ADR-0001). */
    replayMs(seed: number): number;
  };
  /** The core loop's log: the loop() steps (act, result, reward). A check empties it after each step. */
  readonly events?: unknown[];
  /** The soundtrack (GDD 23): a check ends the playing track without waiting for it. */
  readonly music?: { ended(): void };
}

/** A clock in seconds. */
export interface Clock {
  now(): number;
}

declare global {
  interface Window {
    game?: GameHook;
    GAME_CLOCK?: Clock;
    GAME_AUDIO?: AudioContext;
    GAME_PACK_PATCH?: PackPatch;
  }
}

/**
 * A change to a bundled pack's files (path → bytes), made by a check before the pack is
 * validated (pack-format story 007): the changed files go through the real validator.
 */
export type PackPatch = (files: Map<string, Uint8Array>, id: string) => Map<string, Uint8Array>;

/** The address options. */
export const params = new URLSearchParams(location.search);

/** True when ?manual=1 is in the address: the loop does not run. */
export const manual = params.get('manual') === '1';

/** The clock a check injected, else the page's own. */
export const clock: Clock = window.GAME_CLOCK ?? { now: () => performance.now() / 1000 };

/** The seed from ?seed=, else the fallback. */
export function seedFrom(fallback: number): number {
  return Number(params.get('seed')) || fallback;
}

/** An AudioContext a check injected, else a new one. */
export function audioContext(): AudioContext {
  return window.GAME_AUDIO ?? new AudioContext();
}

/** A bundled pack's files, changed by the patch a check injected, else as they are. */
export function patchPack(files: Map<string, Uint8Array>, id: string): Map<string, Uint8Array> {
  return window.GAME_PACK_PATCH ? window.GAME_PACK_PATCH(files, id) : files;
}

/** Puts the hook on window.game. */
export function install(hook: GameHook): void {
  window.game = hook;
}
