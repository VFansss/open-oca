// GDD 14 AC-13 and GDD 2's budget: the openoca library validates in under 100 ms. A performance
// test: it runs in the `performance` project, alone and after every other test (vite.config.ts),
// so the other files' load does not make it fail.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../src/game/pack/validate';
import { bundledPackFiles } from '../../../src/play/bundled-pack';

describe('validation time (GDD 14 AC-13, GDD 2 budget)', () => {
  // GDD 2: pack_validation_budget_ms is 100 ms on the phone; here it is the PC, the first
  // validation in English included. The phone measure is GDD 2 AC-28.
  const BUDGET_MS = 100;
  it('the openoca library validates in under 100 ms, the first time in a language and on average over ten runs', () => {
    const files = bundledPackFiles('openoca');
    // One validation in Italian first, as the other tests of bundled-pack.test.ts did before this
    // test moved here (2026-12-20): the engine has compiled the validator, as in a game that has
    // loaded. Truly cold, in a fresh worker, the first validation also pays for that compiling:
    // 100–300 ms on the PC, which this budget never measured.
    expect(validatePack(files, { gameVersion: '0.1.0', language: 'it' }).ok).toBe(true);
    const time = (): number => { const t = performance.now(); expect(validatePack(files, { gameVersion: '0.1.0', language: 'en' }).ok).toBe(true); return performance.now() - t; };
    const cold = time();
    let warm = 0;
    for (let i = 0; i < 10; i++) warm += time();
    expect(cold).toBeLessThan(BUDGET_MS);
    expect(warm / 10).toBeLessThan(BUDGET_MS);
  });
});
