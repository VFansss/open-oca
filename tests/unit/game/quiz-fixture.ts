// A small quiz pack (design/gdd/quiz-mode.md, GDD 34) as editable documents: a board of 12
// tiles that wraps, two categories with a token each, laps counted, a well with an escape.
// Tests change one thing and validate it with the real validator.

import { validatePack, type Pack, type ValidationResult } from '../../../src/game/pack';
import { files, fixture, type FixtureDocs } from './pack/fixture';

type Json = Record<string, any>;

const OPTS = { gameVersion: '0.1.0', language: 'it' };

/** A question of `category` with the right answer first. */
export function question(id: string, category: string, answers: string[] = ['giusta', 'sbagliata', 'altra', 'ancora']): Json {
  return { id, category, text: `Domanda ${id}?`, answers };
}

/** The quiz pack's documents: Mode `quiz`, Ruleset `quiz`, theme `classic`. */
export function quizDocs(): Json {
  const d = fixture() as Json;
  return {
    'pack.json': { ...d['pack.json'], play: { ruleset: 'quiz' } },
    'boards/ring.json': {
      length: 12, wrap: true,
      tiles: {
        '1': { type: 'history' }, '2': { type: 'science' }, '3': { type: 'history' }, '4': { type: 'science' },
        '5': { type: 'well' }, '6': { type: 'history' }, '7': { type: 'science' }, '8': { type: 'history' },
        '9': { type: 'science' }, '10': { type: 'history' }, '11': { type: 'chance' }, '12': { type: 'history' },
      },
    },
    'tiles/quiz.json': {
      history: { name: 'Storia', effects: [{ type: 'question', category: 'history' }], look: 'history', relief: 'neutral' },
      science: { name: 'Scienza', effects: [{ type: 'question', category: 'science' }], look: 'science', relief: 'neutral' },
      well: { name: 'Pozzo', effects: [{ type: 'trap', escape: 'even' }], look: 'well', relief: 'blocking' },
      chance: { name: 'Imprevisto', effects: [{ type: 'event', group: 'nothing' }], look: 'chance', relief: 'neutral' },
    },
    'attributes/quiz.json': [
      { id: 'position', label: 'Casella', icon: 'pawn' },
      { id: 'laps', label: 'Giri', initial: 0, min: 0, icon: 'laps', visible: false },
      { id: 'feather_history', label: 'Piuma della Storia', initial: 0, min: 0, max: 1, icon: 'feather' },
      { id: 'feather_science', label: 'Piuma della Scienza', initial: 0, min: 0, max: 1, icon: 'feather' },
    ],
    'categories/quiz.json': [
      { id: 'history', name: 'Storia', color: '#c0504d', attribute: 'feather_history' },
      { id: 'science', name: 'Scienza', color: '#4f81bd', attribute: 'feather_science' },
    ],
    'rules/quiz.json': {
      dice: { count: 1, faces: 6 }, win: { type: 'collect' }, max_rounds: null, exact_finish: false, max_chain: 8, triggers: [],
    },
    'events/quiz.json': { nothing: [{ id: 'nothing', title: 'Niente', text: 'Niente.', target: 'current', effects: [] }] },
    'modes/quiz.json': {
      id: 'quiz', name: 'Quiz', board: 'boards/ring.json', tiles: 'tiles/', attributes: 'attributes/', rules: 'rules/quiz.json',
      events: 'events/', themes: 'themes/', categories: 'categories/quiz.json', laps_attribute: 'laps',
    },
    'modes/quiz/questions.json': [question('h1', 'history'), question('h2', 'history'), question('s1', 'science')],
    'rulesets/quiz.json': { id: 'quiz', name: 'Quiz', mode: 'quiz' },
    'themes/classic/theme.json': d['themes/classic/theme.json'],
  };
}

/** Validates quiz documents. */
export function checkQuiz(docs: FixtureDocs): ValidationResult {
  return validatePack(files(docs), OPTS);
}

/** The quiz pack, valid, as the default Ruleset's Setup would give it. */
export function quizPack(change?: (docs: Json) => void): Pack {
  const docs = quizDocs();
  change?.(docs);
  const r = checkQuiz(docs);
  if (!r.ok) throw new Error(`quiz pack is not valid: ${JSON.stringify(r.problems.map(p => [p.file, p.path, p.code]))}`);
  return r.pack;
}
