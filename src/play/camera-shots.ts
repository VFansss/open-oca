// When the camera leaves the pawn it follows for a close look in slow motion (design/gdd/camera.md,
// rule 10): which event is a moment worth it, and how often the player wants them. Pure: where the
// camera goes is world/components/camera-shot.ts's. No shot ever changes a match.

import type { GameEvent } from '../game/director';
import type { Rng } from '../game/rng';

/** The moments with a shot of their own. */
export type ShotKind = 'setback' | 'finish' | 'fury' | 'fall' | 'victory';
/** How often the player wants them (GDD 25, `camera_shots`). */
export type ShotFrequency = 'off' | 'rare' | 'often';
/** The choices, in the options' order. */
export const SHOT_FREQUENCIES: readonly ShotFrequency[] = ['off', 'rare', 'often'];

/** A shot asked for by an event. */
export interface ShotCue {
  readonly kind: ShotKind;
  /** Whose pawn it looks at; null for the statue at the centre. */
  readonly player: string | null;
  /** Hops of the pawn to let go by first, so a long walk is slow only at its end. */
  readonly afterHops: number;
  /** It comes once a match: shown whatever the chance, unless the shots are off. */
  readonly once: boolean;
}

/** What `shotFor` must know of the match. */
export interface ShotContext {
  /** The board's length in tiles. */
  readonly length: number;
  /** A board that wraps has no way back to speak of. */
  readonly wrap: boolean;
  /** True when this blow takes the last of the enemy's life. */
  readonly beaten: boolean;
  /** True when the match is won by beating the statue: its fall is the victory's shot. */
  readonly statueFalls: boolean;
  /** A jump back of at least this share of the board is a setback. */
  readonly setbackShare: number;
  /** The hops at the end of a walk to the finish that the shot shows. */
  readonly finishHops: number;
}

/** The shot that the event at `at` of the log deserves, or null. */
export function shotFor(log: readonly GameEvent[], at: number, c: ShotContext): ShotCue | null {
  const e = log[at];
  if (!e) return null;
  switch (e.type) {
    case 'moved': {
      if (e.path.length === 1 && !c.wrap && e.from - e.to >= c.length * c.setbackShare) return { kind: 'setback', player: e.playerId, afterHops: 0, once: false };
      return e.path.length > 0 && winsWith(log, at, e.playerId) ? { kind: 'finish', player: e.playerId, afterHops: Math.max(0, e.path.length - c.finishHops), once: false } : null;
    }
    case 'strike':
      if (c.beaten) return { kind: 'fall', player: null, afterHops: 0, once: true };
      return e.fury ? { kind: 'fury', player: null, afterHops: 0, once: false } : null;
    case 'matchOver': {
      const lost = log.slice(0, at).some(x => x.type === 'teamResult' && !x.won);
      return lost || c.statueFalls || e.ranking.length === 0 ? null : { kind: 'victory', player: e.ranking[0], afterHops: 0, once: true };
    }
    default: return null;
  }
}

/** True when the move at `at` takes `player` to the end first of all. */
function winsWith(log: readonly GameEvent[], at: number, player: string): boolean {
  for (let i = at + 1; i < log.length; i++) {
    const e = log[i];
    if (e.type === 'finished') return e.playerId === player && e.rank === 1;
    if (e.type === 'moved' || e.type === 'loopEnded' || e.type === 'rolled') return false;
  }
  return false;
}

/** How rare the shots are at one frequency (data/config.json, `camera_shots`). */
export interface ShotRarity {
  /** The chance that a moment gets its shot, 0–1. */
  readonly chance: number;
  /** Seconds that must pass since the last one. */
  readonly gapSeconds: number;
}

/** Decides whether a moment gets its shot: by the player's frequency, a chance and the time since the last one. */
export class ShotPicker {
  private last = -Infinity;

  /** @param rng the device's own, never the match's. */
  constructor(private readonly rarity: Readonly<Record<Exclude<ShotFrequency, 'off'>, ShotRarity>>, private readonly rng: Rng) {}

  /** A new match: nothing shown yet. */
  restart(): void { this.last = -Infinity; }

  /** Whether `cue` is shown at `now` seconds of the match. */
  wants(cue: ShotCue, frequency: ShotFrequency, now: number): boolean {
    if (frequency === 'off') return false;
    if (cue.once) return true;
    const r = this.rarity[frequency];
    return now - this.last >= r.gapSeconds && this.rng() < r.chance;
  }

  /** The shot was shown at `now`. */
  shown(now: number): void { this.last = now; }
}
