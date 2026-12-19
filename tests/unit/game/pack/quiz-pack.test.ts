// The quiz mode in the pack format (design/gdd/quiz-mode.md, GDD 34; GDD 2 additions).

import { describe, expect, it } from 'vitest';
import { checkQuiz, question, quizDocs, quizPack } from '../quiz-fixture';

const codes = (docs: Record<string, unknown>): string[] => checkQuiz(docs).problems.filter(p => p.severity === 'error').map(p => p.code);

describe('a quiz pack (GDD 34)', () => {
  it('is valid with no problems, and carries its board, categories, questions and laps', () => {
    expect(checkQuiz(quizDocs()).problems).toEqual([]);
    const pack = quizPack();
    expect(pack.board.wrap).toBe(true);
    expect(pack.board.tiles.get(12)?.type).toBe('history');
    expect(pack.categories.map(c => c.id)).toEqual(['history', 'science']);
    expect(pack.questions.get('history')?.map(q => q.id)).toEqual(['h1', 'h2']);
    expect(pack.lapsAttribute).toBe('laps');
  });

  it('adds a theme\'s questions under the Mode to the common ones', () => {
    const pack = quizPack(d => { d['modes/quiz/classic/questions.json'] = [question('s2', 'science')]; });
    expect(pack.questions.get('science')?.map(q => q.id)).toEqual(['s1', 's2']);
  });

  it('reads a theme\'s events for the Mode from modes/<mode>/<theme>/events.json', () => {
    const pack = quizPack(d => {
      d['modes/quiz/classic/events.json'] = { nothing: [{ id: 'nothing', title: 'Niente di nuovo' }] };
    });
    expect(pack.modes.get('quiz')!.themeEvents.get('classic')!.get('nothing')![0].title).toBe('Niente di nuovo');
  });

  it('refuses a question of an unknown category', () => {
    const d = quizDocs();
    d['modes/quiz/questions.json'].push(question('x1', 'music'));
    expect(codes(d)).toContain('unknown_category');
  });

  it('refuses a category without questions in a theme', () => {
    const d = quizDocs();
    d['modes/quiz/questions.json'] = [question('h1', 'history')];
    expect(codes(d)).toContain('category_without_questions');
  });

  it('refuses two answers with the same words', () => {
    const d = quizDocs();
    d['modes/quiz/questions.json'].push(question('h3', 'history', ['Roma', 'roma', 'Parigi']));
    expect(codes(d)).toContain('duplicate_answers');
  });

  it('refuses a question with one answer or five', () => {
    const d = quizDocs();
    d['modes/quiz/questions.json'].push(question('h3', 'history', ['sola']));
    d['modes/quiz/questions.json'].push(question('h4', 'history', ['a', 'b', 'c', 'd', 'e']));
    expect(checkQuiz(d).ok).toBe(false);
  });

  it('refuses the same question id twice, common and theme', () => {
    const d = quizDocs();
    d['modes/quiz/classic/questions.json'] = [question('h1', 'history')];
    expect(codes(d)).toContain('duplicate_id');
  });

  it('refuses a trap without an escape on a board that wraps', () => {
    const d = quizDocs();
    d['tiles/quiz.json'].well.effects = [{ type: 'trap' }];
    expect(codes(d)).toContain('trap_needs_escape_on_wrap');
  });

  it('refuses a board that wraps with a win by arriving', () => {
    const d = quizDocs();
    d['rules/quiz.json'].win = { type: 'first' };
    expect(codes(d)).toContain('wrap_without_finish');
  });

  it('refuses a Ruleset that wins by arriving on a board that wraps', () => {
    const d = quizDocs();
    d['rulesets/quiz.json'].win = { type: 'percent', value: 0.5 };
    expect(codes(d)).toContain('wrap_without_finish');
  });

  it('refuses collect without categories', () => {
    const d = quizDocs();
    delete d['modes/quiz.json'].categories;
    delete d['modes/quiz/questions.json'];
    d['tiles/quiz.json'].history.effects = [];
    d['tiles/quiz.json'].science.effects = [];
    expect(codes(d)).toContain('collect_without_categories');
  });

  it('refuses a token or laps attribute the Mode does not have', () => {
    const d = quizDocs();
    d['modes/quiz.json'].laps_attribute = 'rounds';
    d['categories/quiz.json'][0].attribute = 'medal';
    expect(codes(d).filter(c => c === 'unknown_attribute')).toHaveLength(2);
  });

  it('accepts an event with 4 options and refuses one with 5 (GDD 9 rule 11)', () => {
    const opt = (l: string) => ({ label: l, effects: [] });
    const d = quizDocs();
    d['events/quiz.json'].nothing.push({ id: 'four', title: 'Quattro', text: 'Scegli.', target: 'current', options: ['a', 'b', 'c', 'd'].map(opt), default: 3 });
    expect(checkQuiz(d).problems.filter(p => p.severity === 'error')).toEqual([]);
    d['events/quiz.json'].nothing.push({ id: 'five', title: 'Cinque', text: 'Scegli.', target: 'current', options: ['a', 'b', 'c', 'd', 'e'].map(opt) });
    expect(codes(d)).toContain('event_options_count');
  });

  it('translates questions with a .it.json beside them', () => {
    const d = quizDocs();
    d['pack.json'].default_language = 'en';
    d['modes/quiz/questions.it.json'] = [{ id: 'h1', text: 'Tradotta?', answers: ['uno', 'due', 'tre', 'quattro'] }];
    const r = checkQuiz(d);
    expect(r.problems.filter(p => p.severity === 'error')).toEqual([]);
    if (!r.ok) return;
    expect(r.pack.questions.get('history')![0].text).toEqual({ en: 'Domanda h1?', it: 'Tradotta?' });
  });
});
