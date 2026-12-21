import { describe, expect, it } from 'vitest';
import { aiAction, answerQuestion, bestOption, scoreEffects, standInAction, type AiTuning } from '../../../../src/game/ai';
import { Director } from '../../../../src/game/director';
import type { EventDef } from '../../../../src/game/pack';
import { makeRng } from '../../../../src/game/rng';
import { choiceEvent, classicPack, die, makePack, scriptedRng, textEvent } from '../fixtures';
import { quizPack } from '../quiz-fixture';

const T: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };

describe('scoreEffects', () => {
  it('values money, tiles, skips and rerolls with the tuning', () => {
    expect(scoreEffects([{ type: 'attribute', attribute: 'money', delta: -40 }, { type: 'move', by: 4 }], 0, 63, T)).toBe(0);
    expect(scoreEffects([{ type: 'skip', turns: 1 }], 0, 63, T)).toBe(-30);
    expect(scoreEffects([{ type: 'reroll' }], 0, 63, T)).toBe(25);
    expect(scoreEffects([{ type: 'move_to', to: 0 }], 20, 63, T)).toBe(-200);
  });
});

describe('bestOption', () => {
  it('picks the highest score, the first on a tie', () => {
    expect(bestOption([1, 5, 5])).toBe(1);
    expect(bestOption([3])).toBe(0);
  });
});

/** A director where seat `a` is an AI facing a choice: option 0 loses 40, option 1 gains 2 tiles. */
function choiceFor(level: 'easy' | 'normal' | 'hard'): Director {
  const fork = choiceEvent('c', [{ type: 'attribute', attribute: 'money', delta: -40 }], [{ type: 'move', by: 2 }]);
  const pack = makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fork] } });
  const d = new Director({
    pack, seed: 1, matchId: 'm', rng: scriptedRng([die(2), 0]),
    players: [{ id: 'a', name: 'A', controller: 'ai', aiLevel: level }, { id: 'b', name: 'B', controller: 'human' }],
  });
  d.start();
  d.act({ type: 'roll', by: 'a' });
  expect(d.phase).toBe('await_choice');
  return d;
}

describe('aiAction', () => {
  it('rolls when an AI must roll and does nothing for a human', () => {
    const d = new Director({ pack: makePack(), seed: 1, matchId: 'm', rng: scriptedRng([]), players: [{ id: 'h', name: 'H', controller: 'human' }] });
    d.start();
    expect(aiAction(d, scriptedRng([]), T)).toBeNull();
    const e = new Director({ pack: makePack(), seed: 1, matchId: 'm', rng: scriptedRng([]), players: [{ id: 'x', name: 'X', controller: 'ai' }] });
    e.start();
    expect(aiAction(e, scriptedRng([]), T)).toEqual({ type: 'roll', by: 'x' });
  });

  it('a hard AI always takes the best option', () => {
    expect(aiAction(choiceFor('hard'), scriptedRng([]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
  });

  it('a normal AI takes the best option unless it makes its mistake', () => {
    expect(aiAction(choiceFor('normal'), scriptedRng([0.5]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
    expect(aiAction(choiceFor('normal'), scriptedRng([0.1, 0.0]), T)).toEqual({ type: 'choose', by: 'a', option: 0 });
  });

  it('an easy AI picks at random', () => {
    expect(aiAction(choiceFor('easy'), scriptedRng([0.0]), T)).toEqual({ type: 'choose', by: 'a', option: 0 });
    expect(aiAction(choiceFor('easy'), scriptedRng([0.9]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
  });

  // User request 2026-12-06: normal and hard never bankrupt themselves; easy still may.
  function brokeChoice(level: 'easy' | 'normal' | 'hard'): Director {
    const map = choiceEvent('map', [{ type: 'attribute', attribute: 'money', delta: -40 }, { type: 'move', by: 4 }], []);
    const pack = makePack({
      length: 30, money: { initial: 30, min: 0 }, tiles: { 2: [{ type: 'event', group: 'q' }] },
      triggers: [{ id: 'bk', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' }],
      events: { q: [map], bankruptcy: [textEvent('broke', [{ type: 'release' }, { type: 'move_to', to: 0 }, { type: 'attribute', attribute: 'money', set: 100 }])] },
    });
    const d = new Director({
      pack, seed: 1, matchId: 'm', rng: scriptedRng([die(2), 0]),
      players: [{ id: 'a', name: 'A', controller: 'ai', aiLevel: level }, { id: 'b', name: 'B', controller: 'human' }],
    });
    d.start();
    d.act({ type: 'roll', by: 'a' });
    return d;
  }

  it('hard and normal see the bankruptcy an option sets off and avoid it, even on a normal mistake', () => {
    // −40 + 4 tiles scores 0 like doing nothing: without the threshold, the tie picked the bankruptcy.
    expect(aiAction(brokeChoice('hard'), scriptedRng([]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
    expect(aiAction(brokeChoice('normal'), scriptedRng([0.5]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
    expect(aiAction(brokeChoice('normal'), scriptedRng([0.1, 0.0]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
  });

  it('an easy AI can still bankrupt itself', () => {
    expect(aiAction(brokeChoice('easy'), scriptedRng([0.0]), T)).toEqual({ type: 'choose', by: 'a', option: 0 });
  });
});

// design/gdd/ai.md (GDD 12), AC-02..AC-05.
describe('AI choices on the GDD 12 cases', () => {
  /** A director where AI seat `a` faces `event` after rolling 2. */
  function facing(event: EventDef, level: 'easy' | 'normal' | 'hard'): Director {
    const pack = makePack({ length: 63, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [event] } });
    const d = new Director({
      pack, seed: 1, matchId: 'm', rng: scriptedRng([die(2), 0]),
      players: [{ id: 'a', name: 'A', controller: 'ai', aiLevel: level }, { id: 'b', name: 'B', controller: 'human' }],
    });
    d.start();
    d.act({ type: 'roll', by: 'a' });
    return d;
  }

  it('AC-02: a hard AI at the wishing well throws the coin (option 0)', () => {
    const well = choiceEvent('wishing-well', [{ type: 'attribute', attribute: 'money', delta: -10 }, { type: 'move', by: 2 }], []);
    expect(aiAction(facing(well, 'hard'), scriptedRng([]), T)).toEqual({ type: 'choose', by: 'a', option: 0 });
  });

  it('AC-03: a hard AI takes the empty option over one that skips a turn', () => {
    const skip = choiceEvent('rest', [{ type: 'skip', turns: 1 }], []);
    expect(aiAction(facing(skip, 'hard'), scriptedRng([]), T)).toEqual({ type: 'choose', by: 'a', option: 1 });
  });

  it('AC-04: a normal AI with normal_mistake 0 takes the best option 1000 times out of 1000; with 1 it picks at random', () => {
    const d = choiceFor('normal');
    const rng = makeRng(3);
    const sure = Array.from({ length: 1000 }, () => (aiAction(d, rng, { ...T, normalMistake: 0 }) as { option: number }).option);
    expect(new Set(sure)).toEqual(new Set([1]));
    const loose = Array.from({ length: 1000 }, () => (aiAction(d, rng, { ...T, normalMistake: 1 }) as { option: number }).option);
    const zeros = loose.filter(o => o === 0).length;
    expect(zeros).toBeGreaterThan(400);
    expect(zeros).toBeLessThan(600);
  });

  it('AC-05: the same seed rolls the same first-round dice for easy and hard AIs (the AI has its own generator)', () => {
    const dice = (level: 'easy' | 'hard'): number[] => {
      const d = new Director({
        pack: classicPack(), seed: 21, matchId: 'm', rng: makeRng(21),
        players: ['a', 'b', 'c'].map(id => ({ id, name: id, controller: 'ai' as const, aiLevel: level })),
      });
      const ai = makeRng(99);
      d.start();
      for (let i = 0; i < 500 && d.round === 1; i++) d.act(aiAction(d, ai, T)!);
      return d.log.flatMap(e => e.type === 'rolled' && e.round === 1 ? e.dice : []);
    };
    const easy = dice('easy');
    expect(easy.length).toBeGreaterThanOrEqual(3);
    expect(dice('hard')).toEqual(easy);
  });
});

describe('standInAction (the host moves a stalled online seat on, GDD 6 rule 8c)', () => {
  it('rolls or says OK for a human seat, as that seat', () => {
    const d = new Director({ pack: makePack(), seed: 1, matchId: 'm', rng: scriptedRng([]), players: [{ id: 'h', name: 'H', controller: 'human' }] });
    d.start();
    expect(standInAction(d, T)).toEqual({ type: 'roll', by: 'h' });
  });

  it('picks the best option for the human facing a choice, never a mistake', () => {
    const fork = choiceEvent('c', [{ type: 'attribute', attribute: 'money', delta: -40 }], [{ type: 'move', by: 2 }]);
    const pack = makePack({ length: 30, tiles: { 2: [{ type: 'event', group: 'q' }] }, events: { q: [fork] } });
    const d = new Director({ pack, seed: 1, matchId: 'm', rng: scriptedRng([die(2), 0]), players: [{ id: 'g', name: 'G', controller: 'human' }, { id: 'b', name: 'B', controller: 'ai' }] });
    d.start();
    d.act({ type: 'roll', by: 'g' });
    expect(d.phase).toBe('await_choice');
    expect(standInAction(d, T)).toEqual({ type: 'choose', by: 'g', option: 1 });
  });

  it('does nothing when no seat waits', () => {
    const d = new Director({ pack: makePack(), seed: 1, matchId: 'm', rng: scriptedRng([]), players: [{ id: 'h', name: 'H', controller: 'human' }] });
    expect(standInAction(d, T)).toBeNull();
  });
});

describe('answers to questions (GDD 34 rule 25, Q3)', () => {
  const share = (level: 'easy' | 'normal' | 'hard'): number => {
    const rng = makeRng(2026);
    let right = 0;
    for (let i = 0; i < 10_000; i++) if (answerQuestion(level, 4, i % 4, rng, T) === i % 4) right++;
    return right / 10_000;
  };

  it('easy answers right about one time in four, normal 57.5%, hard 82.5%', () => {
    expect(Math.abs(share('easy') - 0.25)).toBeLessThan(0.02);
    expect(Math.abs(share('normal') - 0.575)).toBeLessThan(0.02);
    expect(Math.abs(share('hard') - 0.825)).toBeLessThan(0.02);
  });

  it('a wrong answer is never the right one, and always one of the answers', () => {
    const rng = makeRng(5);
    for (let i = 0; i < 500; i++) {
      const a = answerQuestion('normal', 3, 1, rng, { ...T, quizNormal: [0, 0] });
      expect([0, 2]).toContain(a);
    }
  });
});

describe('an AI seat on a question (GDD 34 rule 25)', () => {
  const quiz = (level: 'easy' | 'normal' | 'hard'): Director => {
    const d = new Director({ pack: quizPack(), players: [{ id: 'ai', name: 'IA', controller: 'ai', aiLevel: level }], seed: 1, matchId: 'm', rng: scriptedRng([0.999, die(1), 0.999, 0.999, 0.999]) });
    d.start();
    d.act({ type: 'roll', by: 'ai' });
    return d;
  };

  it('a hard AI with a sure window answers right', () => {
    const d = quiz('hard');
    expect(aiAction(d, makeRng(1), { ...T, quizHard: [100, 100] })).toEqual({ type: 'choose', by: 'ai', option: d.pendingQuestion!.right });
  });

  it('the host never answers for a player who keeps the match waiting: the time runs out', () => {
    expect(standInAction(quiz('normal'), T)).toEqual({ type: 'timeout' });
  });
});
