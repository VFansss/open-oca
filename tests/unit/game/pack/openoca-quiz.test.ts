// The openoca quiz Mode, "The wise goose" (design/gdd/quiz-mode.md, GDD 34 rule 27 and
// Tuning Knobs): its board, its six categories and their questions, and AI matches to the end.

import { describe, expect, it } from 'vitest';
import { aiAction } from '../../../../src/game/ai';
import { Director } from '../../../../src/game/director';
import { resolveSetup, textIn } from '../../../../src/game/pack';
import { makeRng } from '../../../../src/game/rng';
import { classicPack } from '../fixtures';

const TUNING = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };

describe('openoca: the wise goose (GDD 34 rule 27)', () => {
  const pack = classicPack();
  const mode = pack.modes.get('quiz')!;

  it('has a board of 42 tiles that wraps, 24 of them questions, 4 per category, 12 empty, never two alike in a row', () => {
    expect(mode.board.wrap).toBe(true);
    expect(mode.board.length).toBe(42);
    const cats = [...Array(42).keys()].map(i => mode.board.tiles.get(i + 1)?.effects.find(e => e.type === 'question'));
    const ids = cats.map(e => (e && e.type === 'question' ? e.category : null));
    expect(ids.filter(Boolean)).toHaveLength(24);
    for (const c of mode.categories) expect(ids.filter(x => x === c.id), c.id).toHaveLength(4);
    // A few empty tiles make the match a little longer and less even (playtest of 2026-12-20).
    expect([...Array(42).keys()].filter(i => !mode.board.tiles.has(i + 1))).toHaveLength(12);
    ids.forEach((c, i) => { if (c) expect(ids[(i + 1) % 42], `tile ${i + 1}`).not.toBe(c); });
    expect([...mode.board.tiles.values()].filter(t => t.type === 'well')).toHaveLength(2);
    expect([...mode.board.tiles.values()].filter(t => t.type === 'chance')).toHaveLength(4);
  });

  it('has six categories with 40 questions each, every one in English and Italian', () => {
    expect(mode.categories.map(c => c.id)).toEqual(['history', 'geography', 'science', 'nature', 'food', 'games']);
    for (const theme of mode.themes) {
      const qs = mode.themeQuestions.get(theme)!;
      for (const c of mode.categories) {
        const list = qs.get(c.id)!;
        expect(list.length, `${theme}/${c.id}`).toBeGreaterThanOrEqual(40);
        for (const q of list) {
          expect(textIn(q.text, 'it', 'en'), q.id).not.toBe(textIn(q.text, 'en', 'en'));
          expect(q.answers).toHaveLength(4);
        }
      }
    }
  });

  it('every theme can play it, and its Ruleset is in the picker', () => {
    expect(pack.rulesets.get('quiz')!.themes).toEqual(mode.themes);
    expect(textIn(mode.name, 'it', 'en')).toBe("L'oca sapiente");
  });

  it('four normal AIs always reach a winner, in a match of a reasonable length (Q4)', () => {
    const turns: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const s = resolveSetup(pack, { ruleset: 'quiz', theme: 'openoca', players: 4 });
      const players = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id, controller: 'ai' as const, aiLevel: 'normal' as const }));
      const d = new Director({ pack: s.pack, players, seed, matchId: 'q', setup: s.code });
      const ai = makeRng(seed + 1);
      d.start();
      for (let i = 0; i < 20_000 && d.phase !== 'over'; i++) expect(d.act(aiAction(d, ai, TUNING)!)).toBe(true);
      expect(d.phase, `seed ${seed}`).toBe('over');
      expect(d.log.at(-1)).toMatchObject({ type: 'matchOver', reason: 'win' });
      expect(d.tokens(d.ranking![0])).toBe(6);
      turns.push(d.log.filter(e => e.type === 'loopStarted' && e.kind === 'turn').length);
    }
    const mean = turns.reduce((a, b) => a + b, 0) / turns.length;
    // Q4: about 70–90 turns in all with four players; a wide band, it is a guide, not a rule.
    expect(mean).toBeGreaterThan(40);
    expect(mean).toBeLessThan(160);
  });
});
