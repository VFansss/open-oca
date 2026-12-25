// The quiz's question on screen (design/gdd/quiz-mode.md, GDD 34 rules 14, 16, 26; Q2):
// the countdown to answer, the same in turbo, the AI's wait, the reveal.

import { describe, expect, it } from 'vitest';
import type { AiTuning } from '../../../src/game/ai';
import { Director, type GameEvent } from '../../../src/game/director';
import { makeRng } from '../../../src/game/rng';
import { hopCount, MatchController, type NetHooks, type Timing } from '../../../src/play/match-controller';
import { textIn, type Text } from '../../../src/game/pack';
import { quizPack } from '../game/quiz-fixture';

const TIMING: Timing = {
  hopSeconds: 0.2, rollSeconds: 0.6, cardSeconds: 1, directorCardSeconds: 1.5, eventSeconds: 0.4,
  loopSeconds: 0.3, attributeSeconds: 0.3, thinkSeconds: 0.5, endSeconds: 1,
  readingWordsPerSecond: 3, readingExtraSeconds: 1.5, turboSpeed: 2, hyperSpeed: 4, aiChoiceSeconds: 2,
  tileWordsPerSecond: 2, tileMaxSeconds: 4,
  questionWordsPerSecond: 3, answerRevealSeconds: 1.5, aiAnswerSeconds: 3, handSeconds: 0.7, cardPlaySeconds: 1, strikeSeconds: 1.4,
};
const AI: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
const DT = 1 / 60;
const read = (t: Text): string => textIn(t, 'it', 'it');
// "Domanda h1?" and four one-word answers: 6 words at 3 a second, plus 4 to think.
const T = 6 / 3 + 4;

/** A match whose first player is `controller`, stepped until its first question is on screen. */
function atQuestion(controller: 'human' | 'ai', net: NetHooks = {}): { c: MatchController; d: Director; shown: GameEvent[] } {
  const players = [{ id: 'p1', name: 'Gemma', controller }, { id: 'p2', name: 'Bruno', controller: 'ai' as const }];
  // Seed 1 with one die: p1's first roll lands on a question tile, as the fixture's board is all questions near the start.
  const d = new Director({ pack: quizPack(x => { x['boards/ring.json'].tiles['5'] = { type: 'history' }; x['boards/ring.json'].tiles['11'] = { type: 'science' }; }), players, seed: 1, matchId: 'm' });
  d.start();
  const shown: GameEvent[] = [];
  const c = new MatchController(d, TIMING, read, AI, makeRng(5), { show: e => shown.push(e) }, net);
  if (controller === 'human') { for (let i = 0; i < 600 && !c.humanTurn; i++) c.step(DT); c.humanAct({ type: 'roll', by: 'p1' }); }
  for (let i = 0; i < 6000 && !c.answerClock; i++) c.step(DT);
  return { c, d, shown };
}

describe('the question on screen (GDD 34)', () => {
  it('runs a countdown of words / question speed + think (Q2)', () => {
    const { c } = atQuestion('human');
    expect(c.answerClock!.total).toBeCloseTo(T);
  });

  it('a human who does not answer gets a timeout, a wrong answer, when the countdown ends (rule 14, AC-07)', () => {
    const { c, d } = atQuestion('human');
    for (let t = 0; t < T - 0.5; t += DT) c.step(DT);
    expect(d.log.some(e => e.type === 'answered')).toBe(false);
    for (let t = 0; t < 1; t += DT) c.step(DT);
    expect(d.log.find(e => e.type === 'answered')).toMatchObject({ playerId: 'p1', index: null, correct: false });
  });

  it('turbo does not shorten the countdown (rule 14)', () => {
    const { c, d } = atQuestion('human');
    c.speed = 'turbo';
    for (let t = 0; t < T - 0.5; t += DT) c.step(DT);
    expect(d.log.some(e => e.type === 'answered')).toBe(false);
  });

  it('a guest shows the countdown but does not send the timeout: the host does (rule 14)', () => {
    const { c, d } = atQuestion('human', { ai: false });
    for (let t = 0; t < T + 1; t += DT) c.step(DT);
    expect(c.answerClock!.left).toBe(0);
    expect(d.log.some(e => e.type === 'answered')).toBe(false);
  });

  it('an answer stops the countdown, and holds the reveal for answerRevealSeconds (rule 16)', () => {
    const { c, d } = atQuestion('human');
    expect(c.humanAct({ type: 'choose', by: 'p1', option: 0 })).toBe(true);
    c.step(DT);
    expect(c.answerClock).toBeNull();
    const answered = d.log.find(e => e.type === 'answered')!;
    expect(c.duration(answered)).toBe(TIMING.answerRevealSeconds);
  });

  it('an AI answers ai_answer_seconds after the question appears (rule 26)', () => {
    const { c, d } = atQuestion('ai');
    const shownAt = d.log.findLast(e => e.type === 'eventShown')!;
    expect(c.duration(shownAt)).toBe(TIMING.aiAnswerSeconds);
    for (let t = 0; t < TIMING.aiAnswerSeconds - 0.2; t += DT) c.step(DT);
    expect(d.log.some(e => e.type === 'answered')).toBe(false);
    for (let t = 0; t < 0.5; t += DT) c.step(DT);
    expect(d.log.some(e => e.type === 'answered' && e.index !== null)).toBe(true);
  });
});

describe('a lap on screen (GDD 34 rule 5)', () => {
  const moved = (from: number, path: number[]) => ({ type: 'moved', playerId: 'a', from, to: path.at(-1)!, path, bounced: false, cause: 'roll' }) as Extract<GameEvent, { type: 'moved' }>;

  it('a move past the last tile takes one more hop, over the arrow', () => {
    expect(hopCount(moved(40, [41, 42, 1, 2, 3]))).toBe(6);
    expect(hopCount(moved(42, [1, 2]))).toBe(3);
  });

  it('a move from the start does not', () => {
    expect(hopCount(moved(0, [1, 2, 3]))).toBe(3);
    expect(hopCount(moved(3, [2, 1, 0]))).toBe(3);
  });
});
