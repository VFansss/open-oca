import { describe, expect, it } from 'vitest';
import { aiAction, bestOption, scoreEffects, type AiTuning } from '../../../../src/game/ai';
import { Director } from '../../../../src/game/director';
import { choiceEvent, die, makePack, scriptedRng } from '../fixtures';

const T: AiTuning = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2 };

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
});
