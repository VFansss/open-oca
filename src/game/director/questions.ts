// The quiz's questions (design/gdd/quiz-mode.md, GDD 34; GDD 33 rule 2): the decks and what a
// question puts at stake. Giving tokens and turns, and the log, are the director's.

import type { Category, Pack, Question } from '../pack';
import type { Rng } from '../rng';
import { isOrder, shuffled } from './draws';
import type { Run } from './loops';
import type { DrawnQuestion, HeldStakes, PlayerState } from './types';
import { tokensOf } from './victory';

/** A question drawn, and the pack index of the answer shown at each place. */
export interface Drawn { readonly q: Question; readonly order: readonly number[] }

/** Rule 11: each category's deck, or the questions a challenge gives in their place. */
export class QuestionDecks {
  private readonly decks = new Map<string, { order: number[]; next: number }>();
  /** How many of the given questions were asked. */
  private asked = 0;

  /** @param given GDD 33 rule 2: the questions given in place of the decks. */
  constructor(private readonly pack: Pack, private readonly rng: Rng, private readonly given: readonly DrawnQuestion[] | undefined) {}

  /** Q1: every deck shuffled, in the Mode's category order; nothing drawn when the questions are given. */
  shuffle(): void {
    if (!this.given) for (const c of this.pack.categories) {
      const n = this.pack.questions.get(c.id)?.length ?? 0;
      this.decks.set(c.id, { order: shuffled(n, this.rng), next: 0 });
    }
  }

  /**
   * Rules 11–12: the top of the category's deck, its answers shuffled; the next one given in a
   * challenge. `onReshuffle` is told when the deck ran out and was shuffled again.
   */
  draw(cat: Category, onReshuffle: () => void): Drawn {
    const list = this.pack.questions.get(cat.id)!;
    if (this.given) {
      const next = this.given[this.asked++];
      const q = next && list.find(x => x.id === next.id);
      if (!q || !isOrder(next.order, q.answers.length)) throw new Error(`Director: question ${this.asked} of the list is not one of category ${cat.id}`);
      return { q, order: next.order };
    }
    const deck = this.decks.get(cat.id)!;
    if (deck.next >= deck.order.length) {
      deck.order = shuffled(list.length, this.rng);
      deck.next = 0;
      onReshuffle();
    }
    const q = list[deck.order[deck.next++]];
    return { q, order: shuffled(q.answers.length, this.rng) };
  }
}

/**
 * Rules 15b and 17b: what a question on a token `p` already holds puts at stake; null when not
 * held. `turn` is the player's own turn loop, if one is under way.
 */
export function heldStakes(pack: Pack, p: PlayerState, cat: { readonly attribute: string }, turn: Run | undefined): HeldStakes | null {
  if ((p.attrs.get(cat.attribute) ?? 0) < 1) return null;
  const rules = pack.rules;
  const reroll = turn !== undefined && (rules.correct_answer_rolls_again === true || (turn.heldRerolls ?? 0) < (rules.held_token_rerolls ?? 0));
  return { reroll, lose: rules.held_token_lost_on_wrong === true };
}

/**
 * Rule 17d: with `skip_idle_questions`, a question on a held token that could neither roll
 * again nor lose it, and is not the final question, changes nothing: it is not asked.
 */
export function isIdleQuestion(pack: Pack, p: PlayerState, cat: Category, turn: Run | undefined): boolean {
  if (!pack.rules.skip_idle_questions) return false;
  const stakes = heldStakes(pack, p, cat, turn);
  if (!stakes || stakes.reroll || stakes.lose) return false;
  return !(pack.rules.final_question && tokensOf(pack, p) === pack.categories.length);
}
