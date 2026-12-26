// The validator's side of the ghost challenge (design/gdd/ghost-challenge.md, GDD 33 rules 1–4;
// ADR-0015 decision 4): the pack says how many questions, the game builds the rest.
import { describe, expect, it } from 'vitest';
import type { PackRuleset, ValidationResult } from '../../../../src/game/pack';
import { checkQuiz, question, quizDocs } from '../quiz-fixture';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The quiz pack with a challenge of `n` questions and `each` questions per category. */
function challengeDocs(n: unknown = { questions: 5 }, each = 20, change?: (docs: Json) => void): Json {
  const docs = quizDocs();
  docs['modes/quiz/questions.json'] = ['history', 'science'].flatMap(c => Array.from({ length: each }, (_, i) => question(`${c}-${i}`, c)));
  docs['rulesets/dare.json'] = { id: 'dare', name: 'Dare', mode: 'quiz', ghost_challenge: n };
  change?.(docs);
  return docs;
}
const errors = (r: ValidationResult) => r.problems.filter(p => p.severity === 'error').map(p => [p.code, p.file, p.path]);
function dare(docs: Json): PackRuleset {
  const r = checkQuiz(docs);
  if (!r.ok) throw new Error(JSON.stringify(r.problems));
  return r.pack.rulesets.get('dare')!;
}

describe('ghost_challenge with a number of questions (GDD 33 rules 1–4)', () => {
  it('AC-01: for every number allowed, a board that long, one question a tile, the categories in turn', () => {
    for (let n = 5; n <= 40; n++) {
      const rs = dare(challengeDocs({ questions: n }));
      expect(rs.ghost).toEqual({ questions: n });
      expect(rs.board).toMatchObject({ length: n, wrap: false });
      const cats = Array.from({ length: n }, (_, i) => rs.board!.tiles.get(i + 1)!.effects.map(e => (e.type === 'question' ? e.category : e.type)));
      expect(cats).toEqual(Array.from({ length: n }, (_, i) => [i % 2 === 0 ? 'history' : 'science']));
    }
  });

  it('one player, one step a turn, nothing drawn, the end after the last question', () => {
    const rs = dare(challengeDocs({ questions: 6 }));
    expect(rs.players).toEqual({ total: [1, 1], humans: [1, 1] });
    expect(rs.rules).toMatchObject({ dice: { count: 1, faces: 1 }, win: { type: 'first' }, max_rounds: 6, triggers: [], skip_idle_questions: false });
    expect(rs.groups).toEqual([]);
  });

  it('keeps the Mode\'s own tile for each category, with its name and look', () => {
    expect(dare(challengeDocs()).board!.tiles.get(2)).toMatchObject({ index: 2, type: 'science', name: 'Scienza', look: 'science', relief: 'neutral' });
  });

  it('5 and 40 are the bounds', () => {
    for (const n of [4, 41, 5.5]) expect(checkQuiz(challengeDocs({ questions: n })).ok, String(n)).toBe(false);
  });

  it('a category with too few questions is an error that says how many are needed', () => {
    const r = checkQuiz(challengeDocs({ questions: 7 }, 3));
    expect(errors(r)).toEqual([['ghost_challenge_few_questions', 'rulesets/dare.json', 'ghost_challenge.questions']]);
    expect(r.problems[0].params).toMatchObject({ category: 'history', have: 3, need: 4 });
  });

  it('a Mode without a tile that only asks a category\'s question is an error', () => {
    const r = checkQuiz(challengeDocs({ questions: 5 }, 20, d => { d['tiles/quiz.json'].science.effects.push({ type: 'skip', turns: 1 }); }));
    expect(errors(r)).toEqual([['ghost_challenge_without_tile', 'rulesets/dare.json', 'ghost_challenge.questions']]);
  });

  it('a key the game sets itself is an error, written there or brought by "extends"', () => {
    const own = checkQuiz(challengeDocs({ questions: 5 }, 20, d => { d['rulesets/dare.json'].dice = { count: 1, faces: 6 }; }));
    expect(errors(own)).toEqual([['ghost_challenge_fixed_key', 'rulesets/dare.json', 'dice']]);
    const inherited = checkQuiz(challengeDocs({ questions: 5 }, 20, d => {
      d['rulesets/risk.json'] = { id: 'risk', name: 'Risk', mode: 'quiz', held_token_lost_on_wrong: true };
      d['rulesets/dare.json'] = { id: 'dare', name: 'Dare', extends: 'risk', ghost_challenge: { questions: 5 } };
    }));
    expect(errors(inherited)).toEqual([['ghost_challenge_fixed_key', 'rulesets/dare.json', 'held_token_lost_on_wrong']]);
  });

  it('the time to think stays the author\'s', () => {
    expect(dare(challengeDocs({ questions: 5 }, 20, d => { d['rulesets/dare.json'].answer_think_seconds = 9; })).rules.answer_think_seconds).toBe(9);
  });

  it('AC-13: a playlist cannot have it', () => {
    const r = checkQuiz(challengeDocs({ questions: 5 }, 20, d => { d['playlists/mix.json'] = { id: 'mix', name: 'Mix', entries: [{ ruleset: 'quiz' }, { ruleset: 'dare' }] }; }));
    expect(errors(r)).toEqual([['playlist_ghost_challenge', 'playlists/mix.json', 'entries[1].ruleset']]);
  });
});

describe('ghost_challenge: true, and none', () => {
  it('true asks for a challenge of the Ruleset as it is', () => {
    const rs = dare(challengeDocs(true));
    expect([rs.ghost, rs.board, rs.rules.dice.faces]).toEqual([{ questions: null }, null, 6]);
  });

  it('a Ruleset without the key, or with null over its parent\'s, asks for none', () => {
    const docs = challengeDocs(true, 20, d => { d['rulesets/calm.json'] = { id: 'calm', name: 'Calm', extends: 'dare', ghost_challenge: null }; });
    const r = checkQuiz(docs);
    if (!r.ok) throw new Error(JSON.stringify(r.problems));
    expect([r.pack.rulesets.get('quiz')!.ghost, r.pack.rulesets.get('calm')!.ghost]).toEqual([null, null]);
  });

  it('false, or an unknown key inside, is refused', () => {
    for (const v of [false, {}, { questions: 5, seed: 1 }]) expect(checkQuiz(challengeDocs(v)).ok, JSON.stringify(v)).toBe(false);
  });
});
