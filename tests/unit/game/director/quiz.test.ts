// The quiz mode in the director (design/gdd/quiz-mode.md, GDD 34): a board that wraps,
// questions from decks without replacement, tokens, the win by collecting them.

import { describe, expect, it } from 'vitest';
import { Director, type GameEvent } from '../../../../src/game/director';
import type { Rng } from '../../../../src/game/rng';
import { die, scriptedRng } from '../fixtures';
import { quizPack } from '../quiz-fixture';

const P1 = { id: 'p1', name: 'Gemma', controller: 'human' as const };
const P2 = { id: 'p2', name: 'Bruno', controller: 'human' as const };

/** rng values that keep an order as it is: Fisher–Yates draws j = i at every step. */
const keep = (n: number): number[] => Array.from({ length: n - 1 }, () => 0.999);

function director(change?: Parameters<typeof quizPack>[0], rng?: Rng, players = [P1, P2], seed = 1): Director {
  const d = new Director({ pack: quizPack(change), players, seed, matchId: 'm', ...(rng ? { rng } : {}) });
  d.start();
  // With scripted randomness the first player rolls at once: the script starts with that roll.
  if (rng) d.act({ type: 'roll', by: players[0].id });
  return d;
}

const of = <T extends GameEvent['type']>(d: Director, type: T) => d.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

describe('questions (GDD 34 rules 8–17)', () => {
  it('a right answer gives the token, and the turn ends', () => {
    // history deck kept, p1 rolls 1 (history), answers kept in order: the right one is shown first
    const d = director(undefined, scriptedRng([...keep(2), die(1), ...keep(4)]));
    expect(d.phase).toBe('await_choice');
    expect(d.pendingQuestion).toEqual({ questionId: 'h1', category: 'history', answers: 4, right: 0 });
    expect(d.act({ type: 'choose', by: 'p1', option: 0 })).toBe(true);
    expect(of(d, 'answered')[0]).toMatchObject({ playerId: 'p1', questionId: 'h1', index: 0, correct: true });
    expect(d.player('p1').attrs.get('feather_history')).toBe(1);
    expect(d.phase).toBe('await_roll');
    expect(d.actor?.id).toBe('p2');
  });

  it('a wrong answer gives nothing, and the turn ends', () => {
    const d = director(undefined, scriptedRng([...keep(2), die(1), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 2 });
    expect(of(d, 'answered')[0]).toMatchObject({ index: 2, correct: false });
    expect(d.player('p1').attrs.get('feather_history')).toBe(0);
    expect(d.actor?.id).toBe('p2');
  });

  it('a timeout is a wrong answer', () => {
    const d = director(undefined, scriptedRng([...keep(2), die(1), ...keep(4)]));
    d.act({ type: 'timeout' });
    expect(of(d, 'answered')[0]).toMatchObject({ index: null, correct: false });
    expect(d.player('p1').attrs.get('feather_history')).toBe(0);
  });

  it('shuffles the answers and logs where each one is shown', () => {
    // answers: i=3 → j=0, then kept: order [3, 1, 2, 0], the right answer at place 3
    const d = director(undefined, scriptedRng([...keep(2), die(1), 0, 0.999, 0.999]));
    expect(of(d, 'questionDrawn')[0].order).toEqual([3, 1, 2, 0]);
    expect(d.pendingQuestion?.right).toBe(3);
    expect(d.pendingEvent?.options?.map(o => o.label)).toEqual(['ancora', 'sbagliata', 'altra', 'giusta']);
    d.act({ type: 'choose', by: 'p1', option: 3 });
    expect(of(d, 'answered')[0].correct).toBe(true);
  });

  it('a right answer on a token already held gives nothing more', () => {
    const d = director(x => { x['attributes/quiz.json'][2].initial = 1; x['attributes/quiz.json'][3].initial = 0; }, scriptedRng([...keep(2), die(1), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(of(d, 'attribute').filter(e => e.attribute === 'feather_history')).toEqual([]);
  });

  it('with correct_answer_rolls_again a right answer rolls again', () => {
    const d = director(x => { x['rules/quiz.json'].correct_answer_rolls_again = true; }, scriptedRng([...keep(2), die(1), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(d.phase).toBe('await_roll');
    expect(d.actor?.id).toBe('p1');
  });

  /** p1 holds the history feather and rolls 1 (history), answers shown in pack order. */
  const held = (rules: Record<string, unknown> = {}, more: number[] = []): Director => director(x => {
    x['attributes/quiz.json'][2].initial = 1;
    Object.assign(x['rules/quiz.json'], rules);
  }, scriptedRng([...keep(2), die(1), ...keep(4), ...more]));

  it('with held_token_rerolls a right answer on a held token rolls again, once a turn', () => {
    // right on history (held): roll again, 2 → tile 3, history again; right again: the turn ends
    const d = held({ held_token_rerolls: 1 }, [die(2), ...keep(4)]);
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(of(d, 'reroll')).toHaveLength(1);
    expect(d.phase).toBe('await_roll');
    expect(d.actor?.id).toBe('p1');
    d.act({ type: 'roll', by: 'p1' });
    expect(d.pendingQuestion?.category).toBe('history');
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(of(d, 'reroll')).toHaveLength(1);
    expect(d.actor?.id).toBe('p2');
  });

  it('with held_token_rerolls a right answer on a missing token gives it and ends the turn', () => {
    const d = director(x => { x['rules/quiz.json'].held_token_rerolls = 1; }, scriptedRng([...keep(2), die(1), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(d.player('p1').attrs.get('feather_history')).toBe(1);
    expect(of(d, 'reroll')).toEqual([]);
    expect(d.actor?.id).toBe('p2');
  });

  it('without held_token_lost_on_wrong a wrong answer keeps the held token', () => {
    const d = held({ held_token_rerolls: 1 });
    d.act({ type: 'choose', by: 'p1', option: 2 });
    expect(d.player('p1').attrs.get('feather_history')).toBe(1);
    expect(d.actor?.id).toBe('p2');
  });

  it('with held_token_lost_on_wrong a wrong answer on a held token loses it', () => {
    const d = held({ held_token_rerolls: 1, held_token_lost_on_wrong: true });
    d.act({ type: 'choose', by: 'p1', option: 2 });
    expect(d.player('p1').attrs.get('feather_history')).toBe(0);
    expect(of(d, 'attribute').filter(e => e.attribute === 'feather_history').at(-1)).toMatchObject({ value: 0 });
    expect(d.actor?.id).toBe('p2');
  });

  it('with held_token_lost_on_wrong a timeout on a held token loses it', () => {
    const d = held({ held_token_lost_on_wrong: true });
    d.act({ type: 'timeout' });
    expect(d.player('p1').attrs.get('feather_history')).toBe(0);
  });

  it('with held_token_lost_on_wrong a wrong answer on a missing token loses nothing', () => {
    const d = director(x => {
      x['attributes/quiz.json'][3].initial = 1;
      x['rules/quiz.json'].held_token_lost_on_wrong = true;
    }, scriptedRng([...keep(2), die(1), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 2 });
    expect(d.player('p1').attrs.get('feather_science')).toBe(1);
    expect(of(d, 'attribute')).toEqual([]);
  });

  it('with skip_idle_questions a question with nothing at stake is not asked, and the turn ends', () => {
    // right on history (held): roll again, 2 → tile 3, history again: no reroll left, nothing to lose
    const d = held({ held_token_rerolls: 1, skip_idle_questions: true }, [die(2)]);
    d.act({ type: 'choose', by: 'p1', option: 0 });
    d.act({ type: 'roll', by: 'p1' });
    expect(of(d, 'questionDrawn')).toHaveLength(1);
    expect(of(d, 'questionSkipped')).toMatchObject([{ category: 'history', subject: 'p1' }]);
    expect(d.player('p1').attrs.get('feather_history')).toBe(1);
    expect(d.phase).toBe('await_roll');
    expect(d.actor?.id).toBe('p2');
  });

  it('with skip_idle_questions a held token with a reroll left is still asked', () => {
    const d = held({ held_token_rerolls: 1, skip_idle_questions: true });
    expect(d.pendingQuestion?.category).toBe('history');
    expect(of(d, 'questionSkipped')).toEqual([]);
  });

  it('with skip_idle_questions a held token that can be lost is still asked', () => {
    const d = held({ held_token_rerolls: 1, held_token_lost_on_wrong: true, skip_idle_questions: true }, [die(2), ...keep(4)]);
    d.act({ type: 'choose', by: 'p1', option: 0 });
    d.act({ type: 'roll', by: 'p1' });
    expect(d.pendingQuestion?.category).toBe('history');
    expect(of(d, 'questionSkipped')).toEqual([]);
  });

  it('with skip_idle_questions and final_question, the final question is asked', () => {
    // every token held: the question decides the final, so it is asked
    const d = director(x => {
      x['attributes/quiz.json'][2].initial = 1; x['attributes/quiz.json'][3].initial = 1;
      Object.assign(x['rules/quiz.json'], { final_question: true, skip_idle_questions: true });
    }, scriptedRng([...keep(2), die(1), ...keep(4)]));
    expect(d.pendingQuestion?.category).toBe('history');
  });

  it('without skip_idle_questions a question with nothing at stake is asked', () => {
    const d = held();
    expect(d.pendingQuestion?.category).toBe('history');
  });

  it('draws a deck without putting back, and shuffles it again when it runs out', () => {
    // One player, always answering wrong, until the history deck (2 questions) was drawn 3 times.
    const d = director(undefined, undefined, [P1], 7);
    for (let guard = 0; guard < 500 && of(d, 'questionDrawn').filter(e => e.category === 'history').length < 3; guard++) {
      if (d.phase === 'await_roll') d.act({ type: 'roll', by: 'p1' });
      else if (d.phase === 'await_choice' && d.pendingQuestion) d.act({ type: 'choose', by: 'p1', option: (d.pendingQuestion.right + 1) % d.pendingQuestion.answers });
      else if (d.phase === 'await_choice' || d.phase === 'await_ack') d.act({ type: 'timeout' });
    }
    const drawn = of(d, 'questionDrawn').filter(e => e.category === 'history').map(e => e.questionId);
    expect(drawn).toHaveLength(3);
    expect(new Set(drawn.slice(0, 2)).size).toBe(2);
    const third = d.log.findIndex(e => e.type === 'questionDrawn' && e.category === 'history' && e === of(d, 'questionDrawn').filter(x => x.category === 'history')[2]);
    expect(d.log.slice(0, third).some(e => e.type === 'deckReshuffled' && e.category === 'history')).toBe(true);
  });
});

describe('the board that wraps (GDD 34 rules 1–4)', () => {
  it('goes from the last tile to tile 1 and counts a lap', () => {
    const d = director(x => { x['rules/quiz.json'].dice = { count: 1, faces: 20 }; }, scriptedRng([...keep(2), die(13, 20), ...keep(4)]));
    expect(d.player('p1').pos).toBe(1);
    expect(of(d, 'lapped')[0]).toMatchObject({ playerId: 'p1', laps: 1 });
    expect(d.player('p1').attrs.get('laps')).toBe(1);
  });

  it('nobody finishes on the last tile', () => {
    const d = director(x => { x['rules/quiz.json'].dice = { count: 1, faces: 20 }; }, scriptedRng([...keep(2), die(12, 20), ...keep(4)]));
    expect(d.player('p1').pos).toBe(12);
    d.act({ type: 'choose', by: 'p1', option: 1 });
    expect(of(d, 'finished')).toEqual([]);
    expect(d.phase).toBe('await_roll');
  });
});

describe('the well (GDD 34 rule 18, AC-12)', () => {
  it('an odd roll keeps the pawn in; an even one lets it out, and the tile it reaches asks its question', () => {
    // One player: rolls 5 into the well (tile 5), then 3 (odd, stays), then 4 (even: out, to 9, science).
    const d = director(undefined, scriptedRng([...keep(2), die(5), die(3), die(4), ...keep(4)]), [P1]);
    expect(d.player('p1').pos).toBe(5);
    expect(d.player('p1').trapped).not.toBeNull();
    d.act({ type: 'roll', by: 'p1' });
    expect(of(d, 'stuck').at(-1)).toMatchObject({ playerId: 'p1', total: 3 });
    expect(d.player('p1').pos).toBe(5);
    expect(d.phase).toBe('await_roll');
    d.act({ type: 'roll', by: 'p1' });
    expect(of(d, 'trapEscaped').at(-1)).toMatchObject({ playerId: 'p1', total: 4 });
    expect(d.player('p1').pos).toBe(9);
    expect(d.pendingQuestion).toMatchObject({ category: 'science' });
  });
});

describe('winning by collecting (GDD 34 rules 21–24)', () => {
  it('the last token wins the match', () => {
    const d = director(x => { x['attributes/quiz.json'][2].initial = 1; }, scriptedRng([...keep(2), die(2), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(d.phase).toBe('over');
    expect(of(d, 'matchOver')[0]).toMatchObject({ reason: 'win' });
    expect(d.ranking?.[0]).toBe('p1');
  });

  it('with final_question, one more right answer is needed after the last token', () => {
    const d = director(x => {
      x['attributes/quiz.json'][2].initial = 1;
      x['rules/quiz.json'].final_question = true;
    }, scriptedRng([...keep(2), die(2), ...keep(4), die(2), ...keep(4), die(5), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 0 }); // science: the last token
    expect(d.phase).not.toBe('over');
    d.act({ type: 'roll', by: 'p2' }); // p2 from 0 rolls 2: science
    d.act({ type: 'choose', by: 'p2', option: 1 });
    d.act({ type: 'roll', by: 'p1' }); // p1 from 2 rolls 5 → 7, science
    d.act({ type: 'choose', by: 'p1', option: 0 });
    expect(d.phase).toBe('over');
    expect(d.ranking?.[0]).toBe('p1');
  });

  it('when the rounds run out, tokens rank before the tile', () => {
    const d = director(x => { x['rules/quiz.json'].max_rounds = 1; }, scriptedRng([...keep(2), die(1), ...keep(4), die(4), ...keep(4)]));
    d.act({ type: 'choose', by: 'p1', option: 0 }); // p1 on 1, gets history
    d.act({ type: 'roll', by: 'p2' }); // p2 on 4 (science)
    d.act({ type: 'choose', by: 'p2', option: 1 }); // wrong
    expect(d.phase).toBe('over');
    expect(d.ranking).toEqual(['p1', 'p2']);
  });
});

describe('determinism (GDD 34, Q1)', () => {
  it('the same seed and actions give the same log', () => {
    const play = (): string => {
      const d = director(undefined, undefined, [P1, P2], 42);
      for (let i = 0; i < 60 && d.phase !== 'over'; i++) {
        const a = d.actor;
        if (d.phase === 'await_roll') d.act({ type: 'roll', by: a!.id });
        else if (d.pendingQuestion) d.act({ type: 'choose', by: a!.id, option: i % d.pendingQuestion.answers });
        else d.act({ type: 'timeout' });
      }
      return d.hash;
    };
    expect(play()).toBe(play());
  });
});
