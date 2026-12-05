// The AI opponent: picks an action for the seat whose turn it is.
// Implements design/game-brief.md (Features: "N AI configurabili a livello normale";
// three levels exist, only "normal" is required by the prototype).

import type { Action, AiLevel, Director } from '../director';
import type { Effect } from '../pack';
import type { Rng } from '../rng';

/** How the AI values an effect; from data/config.json's `ai` block. */
export interface AiTuning {
  /** Worth of one tile forward, in the same units as the attribute deltas. */
  tileWorth: number;
  /** Worth lost per skipped turn. */
  skipCost: number;
  /** Worth of a free roll. */
  rerollWorth: number;
  /** Chance that a "normal" AI picks at random instead of the best option. */
  normalMistake: number;
}

/**
 * The value of a list of effects for the player standing at `pos`.
 * @param boardLength the finish tile, to value a moveTo.
 */
export function scoreEffects(effects: Effect[], pos: number, boardLength: number, t: AiTuning): number {
  let score = 0;
  for (const e of effects) {
    switch (e.type) {
      case 'attribute': score += e.delta; break;
      case 'move': score += e.by * t.tileWorth; break;
      case 'move_to': score += (Math.min(e.to, boardLength) - pos) * t.tileWorth; break;
      case 'skip': score -= e.turns * t.skipCost; break;
      case 'reroll': score += t.rerollWorth; break;
    }
  }
  return score;
}

/**
 * The action an AI seat takes now, or null when the director waits for no AI.
 * easy: any option at random · normal: the best, with a chance of a mistake · hard: always the best.
 */
export function aiAction(d: Director, rng: Rng, t: AiTuning): Action | null {
  const p = d.actor;
  if (!p || p.controller !== 'ai') return null;
  if (d.phase === 'awaitRoll') return { type: 'roll' };
  if (d.phase === 'awaitAck') return { type: 'ack' };
  if (d.phase !== 'awaitChoice') return null;
  const options = d.pendingCard!.options!;
  const best = bestOption(options.map(o => scoreEffects(o.effects, p.pos, d.board.length, t)));
  const random = (): number => Math.floor(rng() * options.length);
  const level: AiLevel = p.aiLevel;
  if (level === 'easy') return { type: 'choose', option: random() };
  if (level === 'normal' && rng() < t.normalMistake) return { type: 'choose', option: random() };
  return { type: 'choose', option: best };
}

/** The index of the highest score; the first on a tie. */
export function bestOption(scores: number[]): number {
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  return best;
}
