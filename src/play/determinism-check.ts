// The match the determinism checks replay (ADR-0001; design/gdd/director.md, AC-18 and
// AC-22): the same in Node tests and in the browser, so the two can be compared.

import { aiAction } from '../game/ai';
import { Director, type PlayerSetup } from '../game/director';
import type { Pack } from '../game/pack';
import { makeRng } from '../game/rng';

/** The AI tuning of the check: fixed, so a config change never moves the pinned hash. */
const TUNING = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2 } as const;
/** The seed of the AIs' own choices. */
const AI_SEED = 99;

/** Four AI players a, b, c, d named P1 to P4. */
export function checkPlayers(): PlayerSetup[] {
  return ['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: `P${i + 1}`, controller: 'ai', aiLevel: 'normal' }));
}

/** Plays the check match on `pack` with `seed` until it ends (or `stopAt` log entries); returns the director. */
export function checkMatch(pack: Pack, seed: number, stopAt = Infinity): Director {
  const d = new Director({ pack, players: checkPlayers(), seed, matchId: 'm7' });
  const ai = makeRng(AI_SEED);
  d.start();
  for (let i = 0; i < 5000 && d.phase !== 'over' && d.log.length < stopAt; i++) {
    const a = aiAction(d, ai, TUNING);
    if (!a || !d.act(a)) throw new Error(`stuck in ${d.phase}`);
  }
  return d;
}

/** The first `n` values of the seeded generator, to 10 decimals (D1 test vectors). */
export function rngValues(seed: number, n: number): string[] {
  const r = makeRng(seed);
  return Array.from({ length: n }, () => r().toFixed(10));
}
