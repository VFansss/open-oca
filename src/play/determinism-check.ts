// The match the determinism checks replay (ADR-0001; design/gdd/director.md, AC-18 and
// AC-22): the same in Node tests and in the browser, so the two can be compared.

import { aiAction } from '../game/ai';
import { Director, replay, type MatchRecord, type PlayerSetup } from '../game/director';
import { resolveSetup, type Pack } from '../game/pack';
import { makeRng } from '../game/rng';

/** The AI tuning of the check: fixed, so a config change never moves the pinned hash. */
const TUNING = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const } as const;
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

/** The cooperative check match (GDD 35 AC-15): four AIs on "All for goose", the openoca theme. */
export function coopCheckMatch(pack: Pack, seed: number): Director {
  return checkMatch(resolveSetup(pack, { ruleset: 'coop-all', theme: 'openoca', players: 4 }).pack, seed);
}

/** Of the check matches with seeds `from`…`to`, the one with the longest log (ADR-0001's "partita lunga"). */
export function longestCheck(pack: Pack, from: number, to: number): { seed: number; entries: number } {
  let best = { seed: from, entries: -1 };
  for (let seed = from; seed <= to; seed++) {
    const entries = checkMatch(pack, seed).log.length;
    if (entries > best.entries) best = { seed, entries };
  }
  return best;
}

const records = new Map<number, MatchRecord>();

/**
 * How long replaying the check match with `seed` from its record takes, in milliseconds
 * (ADR-0001: a long match in ≤ 100 ms). The record is made first; only the replay is timed.
 * @param now the clock, in milliseconds (the page's `performance.now`).
 */
export function replayMs(pack: Pack, seed: number, now: () => number): number {
  const record = records.get(seed) ?? checkMatch(pack, seed).record('check');
  records.set(seed, record); // made once per seed: its garbage stays out of the timed replays
  const t0 = now();
  replay(pack, record);
  return now() - t0;
}

/** The first `n` values of the seeded generator, to 10 decimals (D1 test vectors). */
export function rngValues(seed: number, n: number): string[] {
  const r = makeRng(seed);
  return Array.from({ length: n }, () => r().toFixed(10));
}
