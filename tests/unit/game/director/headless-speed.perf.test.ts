// design/gdd/performance.md, rule 9 and AC-04: a whole 4-AI match on the base pack,
// simulated without a screen, takes under 200 ms (mean of 5 runs). A performance test:
// it fails when the threshold is passed. It runs in the `performance` project, alone and after
// every other test (vite.config.ts), so the other files' load does not make it fail.
import { describe, expect, it } from 'vitest';
import { aiAction } from '../../../../src/game/ai';
import { Director } from '../../../../src/game/director';
import { makeRng } from '../../../../src/game/rng';
import { classicPack, seats } from '../fixtures';

const BUDGET_MS = 200;
const RUNS = 5;

function wholeMatch(): Director {
  const d = new Director({ pack: classicPack(), players: seats(4).map(p => ({ ...p, controller: 'ai' as const })), seed: 7, matchId: 'speed' });
  const ai = makeRng(99), tuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
  d.start();
  for (let i = 0; i < 5000 && d.phase !== 'over'; i++) d.act(aiAction(d, ai, tuning)!);
  return d;
}

describe('headless match speed', () => {
  it(`AC-04: a 4-AI match with seed 7 ends in under ${BUDGET_MS} ms on average`, () => {
    wholeMatch(); // warm-up: the first run pays for compiling
    const t0 = performance.now();
    for (let i = 0; i < RUNS; i++) expect(wholeMatch().phase).toBe('over');
    expect((performance.now() - t0) / RUNS).toBeLessThan(BUDGET_MS);
  });
});
