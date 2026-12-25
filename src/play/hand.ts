// The hand of cards a player chooses from (design/gdd/card-mode.md, GDD 36 rules 4–5, 11), in
// numbers: what each card can deal and walk with this turn's die, whether it rests, and the
// rolls that end the match. Pure: no DOM, no texts but the pack's own names.

import { strikeOdds } from '../game/ai';
import { strikeDamage, type Director } from '../game/director';
import type { CardArt, Text } from '../game/pack';

/** The least and the most a roll gives. */
export interface Span { readonly min: number; readonly max: number }

/** One card of the hand on screen. */
export interface HandCard {
  /** The option it stands for: what `choose` sends. */
  readonly option: number;
  readonly name: Text;
  readonly art: CardArt | null;
  readonly damage: Span;
  readonly steps: Span;
  /** It cannot be played this turn: it lies face down (GDD 36 rule 5). */
  readonly resting: boolean;
  /** The rolls that bring the enemy down, and those that arrive with it still up, lowest first. */
  readonly wins: readonly number[];
  readonly loses: readonly number[];
}

/** A hand as the player about to choose holds it. */
export interface Hand {
  readonly playerId: string;
  readonly cards: readonly HandCard[];
  /** How many times harder the next blow hits: 1 when calm. */
  readonly fury: number;
}

/**
 * The hand the director waits a choice from, or null when it waits for something else. A card
 * used in a hand that comes back only whole is not listed; one that rests a while is, face down.
 */
export function handOf(d: Director): Hand | null {
  const ev = d.pendingEvent, by = d.actor;
  if (!ev?.cards || !ev.options || !by) return null;
  const gone = d.cardsRest === 'until_empty';
  const fury = d.furyOf(by.id);
  const low = d.dice.count, high = d.dice.count * d.dice.faces;
  const cards: HandCard[] = [];
  ev.options.forEach((o, option) => {
    const resting = !d.optionReady(option);
    if (resting && gone) return;
    const strike = o.effects.find(e => e.type === 'strike');
    const hit = strike?.type === 'strike' ? strike.hit : 0, pace = strike?.type === 'strike' ? strike.steps : 0;
    const odds = resting ? null : strikeOdds(d, by.id, option);
    const sorted = (list: readonly number[] = []): number[] => [...list].sort((a, b) => a - b);
    cards.push({
      option, name: o.label, art: o.art ?? null, resting,
      damage: { min: strikeDamage(low, hit, fury), max: strikeDamage(high, hit, fury) },
      steps: { min: low * pace, max: high * pace },
      wins: sorted(odds?.wins), loses: sorted(odds?.loses),
    });
  });
  return { playerId: by.id, cards, fury };
}

/** A span as the card prints it: "1–6", or "0" when both ends are the same. */
export function spanText(s: Span): string {
  return s.min === s.max ? String(s.min) : `${s.min}–${s.max}`;
}

/** Rolls as a player reads them: "4–6" for a run, "1, 6" otherwise. */
export function rollsText(rolls: readonly number[]): string {
  if (rolls.length === 0) return '';
  const run = rolls.every((n, i) => i === 0 || n === rolls[i - 1] + 1);
  return run && rolls.length > 2 ? `${rolls[0]}–${rolls.at(-1)}` : rolls.join(', ');
}
