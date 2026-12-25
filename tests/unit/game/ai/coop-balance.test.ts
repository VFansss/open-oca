// GDD 35 AC-12: matches of normal AIs on both coop Rulesets, alone and in a team, end, and neither
// Ruleset is won or lost every time. The rates themselves are the balance pass's (Tuning Knobs):
// this check only says the mode is still a game, so a change that breaks it shows here.
import { describe, expect, it } from 'vitest';
import { aiAction, type AiTuning } from '../../../../src/game/ai';
import { Director } from '../../../../src/game/director';
import { resolveSetup } from '../../../../src/game/pack';
import { makeRng } from '../../../../src/game/rng';
import { classicPack } from '../fixtures';

const T: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
/** Matches per Ruleset and player count: enough to tell "always" from "often", quick in the suite. */
const MATCHES = 40;
/** Steps a match may take before it counts as stuck. */
const MAX_STEPS = 20000;

describe('coop balance smoke (GDD 35 AC-12)', () => {
  const pack = classicPack();
  for (const ruleset of ['coop-all', 'coop-one']) {
    for (const players of [1, 2, 4, 6]) {
      it(`${ruleset} with ${players}: every match ends, some won and some lost`, () => {
        const setup = resolveSetup(pack, { ruleset, theme: 'openoca', players });
        let won = 0;
        for (let seed = 1; seed <= MATCHES; seed++) {
          const seats = Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `P${i}`, controller: 'ai' as const, aiLevel: 'normal' as const }));
          const d = new Director({ pack: setup.pack, players: seats, seed, matchId: 'balance' });
          const rng = makeRng(seed + 5);
          d.start();
          for (let i = 0; i < MAX_STEPS && d.phase !== 'over'; i++) {
            const a = aiAction(d, rng, T);
            expect(a && d.act(a), `${ruleset} ${players} seed ${seed}`).toBe(true);
          }
          expect(d.phase, `${ruleset} ${players} seed ${seed}`).toBe('over');
          if (d.teamWon) won++;
        }
        // Alone, "All for goose" is won almost always (97% in GDD 35's measure): there it may never be lost.
        if (!(ruleset === 'coop-all' && players === 1)) expect(won, 'never lost').toBeLessThan(MATCHES);
        expect(won, 'never won').toBeGreaterThan(0);
      }, 120_000);
    }
  }
});

describe('the help cards of the turn (GDD 35 rule 21)', () => {
  it('"you skip this turn" costs the turn about to be played: nobody rolls or skips before', () => {
    const setup = resolveSetup(classicPack(), { ruleset: 'coop-one', theme: 'openoca', players: 3 });
    const saysThisTurn = (label: unknown): boolean => JSON.stringify(label).includes('you skip this turn');
    let helped = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const seats = Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, controller: 'ai' as const, aiLevel: 'normal' as const }));
      const d = new Director({ pack: setup.pack, players: seats, seed, matchId: 'help' });
      const rng = makeRng(seed + 5);
      d.start();
      for (let i = 0; i < MAX_STEPS && d.phase !== 'over'; i++) d.act(aiAction(d, rng, T)!);
      d.log.forEach((e, at) => {
        if (e.type !== 'chose' || !saysThisTurn(d.eventOf(e.loopId)?.options?.[e.option]?.label ?? '')) return;
        const next = d.log.slice(at).find(x => x.type === 'rolled' || x.type === 'skipped' || x.type === 'matchOver')!;
        if (next.type === 'matchOver') return; // the push won the match
        expect([next.type, 'playerId' in next ? next.playerId : null], `seed ${seed}`).toEqual(['skipped', e.playerId]);
        helped++;
      });
    }
    expect(helped).toBeGreaterThan(0);
  });
});
