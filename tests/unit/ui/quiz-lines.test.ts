// The quiz's lines in the log and the toasts (design/gdd/quiz-mode.md, GDD 34 AC-14).

import { describe as suite, expect, it } from 'vitest';
import type { GameEvent } from '../../../src/game/director';
import { describe as describeEvent } from '../../../src/ui/describe';
import { cardLine } from '../../../src/ui/event-log';
import { i18n } from '../../../src/game/i18n';
import { textIn, type Text } from '../../../src/game/pack';
import { quizPack } from '../game/quiz-fixture';

const pack = quizPack();
const read = (t: Text): string => textIn(t, 'it', 'it');
const name = (id: string): string => ({ a: 'Gemma', b: 'Bruno' })[id] ?? id;
const ev = (e: object): GameEvent => ({ seq: 0, round: 1, loopId: 0, ...e }) as GameEvent;
const line = (e: object, short = false): string | null => describeEvent(ev(e), name, pack, i18n, read, short);

suite('quiz lines (GDD 34)', () => {
  it('an answer says who, the category and how it went: right, wrong or out of time', () => {
    expect(line({ type: 'answered', playerId: 'a', questionId: 'h1', index: 0, correct: true })).toBe('Gemma: Storia, right answer!');
    expect(line({ type: 'answered', playerId: 'a', questionId: 's1', index: 2, correct: false })).toBe('Gemma: Scienza, wrong answer');
    expect(line({ type: 'answered', playerId: 'b', questionId: 'h2', index: null, correct: false })).toBe('Bruno: Storia, time is up');
    expect(line({ type: 'answered', playerId: 'a', questionId: 'h1', index: 0, correct: true }, true)).toBe('Gemma · Storia · ✓');
  });

  it('the token comes as its attribute line; the hidden laps have none', () => {
    expect(line({ type: 'attribute', entity: 'a', attribute: 'feather_history', requested: 1, applied: 1, value: 1, cause: 'event:h1' })).toBe('Gemma: +1 piuma della storia');
    expect(line({ type: 'attribute', entity: 'a', attribute: 'laps', requested: 1, applied: 1, value: 1, cause: 'lap' })).toBeNull();
  });

  it('a lap, a deck shuffled again and the win by collecting have their lines', () => {
    expect(line({ type: 'lapped', playerId: 'a', laps: 2 })).toBe('Gemma passes the start: lap 2');
    expect(line({ type: 'deckReshuffled', category: 'science' })).toBe('The Scienza questions are all out: shuffled again');
    expect(line({ type: 'finished', playerId: 'a', rank: 1 })).toBe('Gemma has collected them all!');
  });

  it('the question asked goes into the log with its text', () => {
    const shown = ev({ type: 'eventShown', eventId: 'h2', targets: ['b'] });
    expect(cardLine(shown, name, pack, i18n, read, g => g)).toBe('Bruno — Storia: Domanda h2?');
    expect(cardLine(shown, name, pack, i18n, read, g => g, true)).toBe('Bruno · Storia');
  });
});
