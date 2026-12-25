// The AI opponent: picks an action for the seat whose turn it is.
// Implements design/game-brief.md (Features: "N AI configurabili a livello normale";
// three levels exist, only "normal" is required by the prototype).

import type { Action, AiLevel, Director } from '../director';
import type { Effect, EventDef } from '../pack';
import type { Rng } from '../rng';

/** How the AI values an effect; from data/config.json's `ai` block. */
export interface AiTuning {
  /** Worth of one tile forward, in the same units as the attribute deltas. */
  tileWorth: number;
  /** Worth lost per skipped turn. */
  skipCost: number;
  /** Worth of a free roll. */
  rerollWorth: number;
  /** Chance that a "normal" AI picks at random instead of the best option. */
  normalMistake: number;
  /** GDD 34, Q3: the precision window, in percent, of a normal and a hard AI on a question. */
  quizNormal: readonly [number, number];
  quizHard: readonly [number, number];
  /** GDD 35, C4: the weights of a team's progress, of a rescue and of the cost to the chooser (default 1, 4, 1). */
  coop?: { readonly progress: number; readonly rescue: number; readonly cost: number };
}

/** An option of the pending choice and, for a `who: chosen` option, the player it is for. */
export interface Offer { readonly option: number; readonly target?: string }

/** GDD 35 rule 13: every option the director offers now, one per target for a `who: chosen` option, in order. */
export function offers(d: Director): Offer[] {
  const ev = d.pendingEvent;
  if (!ev?.options) return [];
  const out: Offer[] = [];
  ev.options.forEach((_, option) => {
    const targets = d.optionTargets(option);
    if (targets === null) out.push({ option });
    else for (const target of targets) out.push({ option, target });
  });
  return out;
}

/** The average roll, for a turn's worth of steps (GDD 35, C4: a skipped turn costs this many steps). */
function meanRoll(d: Director): number {
  return d.dice.count * (d.dice.faces + 1) / 2;
}

/**
 * GDD 35, C4: what an offer is worth to the team, in steps. Each effect counts for the players its
 * `who` names: steps forward and back, a turn skipped (a roll's worth), a trapped player freed. With
 * `need: one` only the player furthest on counts, and reaching the finish wins; with `need: all`
 * every step counts. The chooser's own losses are the cost.
 */
export function coopScore(d: Director, by: string, offer: Offer, t: AiTuning): number {
  const w = t.coop ?? { progress: 1, rescue: 4, cost: 1 };
  const ev = d.pendingEvent!;
  const racing = d.racing();
  const pos = new Map(racing.map(p => [p.id, p.pos]));
  const trapped = new Set(racing.filter(p => p.trapped !== null).map(p => p.id));
  const roll = meanRoll(d);
  let rescue = 0, cost = 0;
  const who = (e: Effect): string[] => {
    const x = 'who' in e ? e.who ?? 'self' : 'self';
    if (x === 'self') return [by];
    if (x === 'chosen') return offer.target ? [offer.target] : [];
    if (x === 'others') return racing.filter(p => p.id !== by).map(p => p.id);
    if (x === 'all') return racing.map(p => p.id);
    const free = racing.filter(p => p.trapped === null);
    if (x === 'leader') return racing.length ? [racing.reduce((a, b) => (b.pos > a.pos ? b : a)).id] : [];
    return free.length ? [free.reduce((a, b) => (b.pos <= a.pos ? b : a)).id] : [];
  };
  for (const e of ev.options![offer.option].effects) {
    for (const id of who(e)) {
      const at = pos.get(id);
      if (at === undefined) continue;
      if (e.type === 'release' && trapped.has(id)) { rescue++; trapped.delete(id); }
      const steps = e.type === 'move' ? (e.by ?? ((e.min ?? 0) + (e.max ?? 0)) / 2) : e.type === 'move_to' ? e.to - at : e.type === 'skip' ? -e.turns * roll : 0;
      if (steps === 0 || (trapped.has(id) && e.type !== 'skip')) continue;
      if (id === by && steps < 0) cost -= steps;
      if (e.type !== 'skip') pos.set(id, Math.max(0, Math.min(d.boardLength, at + steps)));
      else if (id !== by) pos.set(id, Math.max(0, at + steps));
    }
  }
  let progress: number;
  if (d.teamNeed === 'one') {
    const before = Math.max(0, ...racing.map(p => p.pos));
    const after = Math.max(0, ...pos.values());
    progress = after >= d.boardLength ? 100 : after - before;
  } else {
    progress = racing.reduce((sum, p) => sum + (pos.get(p.id)! - p.pos), 0) + (cost > 0 ? cost : 0);
  }
  return w.progress * progress + w.rescue * rescue - w.cost * cost;
}

/** GDD 35 rule 26: a team AI's choice: easy at random, normal the best with a chance of a mistake, hard the best. */
function coopChoice(d: Director, by: string, level: AiLevel, rng: Rng | null, t: AiTuning): Action {
  const all = offers(d);
  const pick = (o: Offer): Action => ({ type: 'choose', by, option: o.option, ...(o.target !== undefined ? { target: o.target } : {}) });
  if (rng && (level === 'easy' || (level === 'normal' && rng() < t.normalMistake))) return pick(all[Math.floor(rng() * all.length)]);
  const scores = all.map(o => coopScore(d, by, o, t));
  return pick(all[bestOption(scores)]);
}

/**
 * The value of a list of effects for the player standing at `pos`.
 * @param boardLength the finish tile, to value a moveTo.
 */
export function scoreEffects(effects: readonly Effect[], pos: number, boardLength: number, t: AiTuning): number {
  let score = 0;
  const mean = (min = 0, max = 0): number => (min + max) / 2;
  for (const e of effects) {
    switch (e.type) {
      // A `set` is valued by its target; random ranges by their mean (GDD 4, F2–F3).
      case 'attribute': score += e.delta ?? (e.set !== undefined ? 0 : mean(e.min, e.max)); break;
      case 'move': score += (e.by ?? mean(e.min, e.max)) * t.tileWorth; break;
      case 'move_to': score += (Math.min(e.to, boardLength) - pos) * t.tileWorth; break;
      case 'skip': score -= e.turns * t.skipCost; break;
      case 'reroll': score += t.rerollWorth; break;
    }
  }
  return score;
}

/**
 * The action an AI seat takes now, or null when the director waits for no AI.
 * easy: any option at random · normal: the best, with a chance of a mistake · hard: always the best.
 */
export function aiAction(d: Director, rng: Rng, t: AiTuning): Action | null {
  const p = d.actor;
  if (!p || p.controller !== 'ai') return null;
  const by = p.id;
  if (d.phase === 'await_roll') return { type: 'roll', by };
  if (d.phase === 'await_ack') return { type: 'ack', by };
  if (d.phase !== 'await_choice') return null;
  const ev = d.pendingEvent!;
  const options = ev.options!;
  const level: AiLevel = p.aiLevel;
  const q = d.pendingQuestion;
  if (q) return { type: 'choose', by, option: answerQuestion(level, q.answers, q.right, rng, t) };
  if (d.team) return coopChoice(d, by, level, rng, t);
  if (level === 'easy') return { type: 'choose', by, option: Math.floor(rng() * options.length) };
  // Normal and hard see the threshold rules an option sets off (bankruptcy) and add what that
  // group's events are worth to them; a mistake never picks an option that sets off a loss
  // (GDD 12; user request 2026-12-06: "difficile pensare che uno si fotta da solo così").
  const ahead = d.optionThresholds(ev, by).map(groups => groups.reduce((sum, g) => sum + groupWorth(d.groupEvents(g), p.pos, d.boardLength, t), 0));
  const scores = options.map((o, k) => scoreEffects(o.effects, p.pos, d.boardLength, t) + ahead[k]);
  if (level === 'normal' && rng() < t.normalMistake) {
    const safe = options.map((_, k) => k).filter(k => ahead[k] >= 0);
    const pool = safe.length > 0 ? safe : options.map((_, k) => k);
    return { type: 'choose', by, option: pool[Math.floor(rng() * pool.length)] };
  }
  return { type: 'choose', by, option: bestOption(scores) };
}

/**
 * GDD 34 rule 25 and Q3: an AI's answer. Easy answers at random; normal and hard draw a
 * precision p (a whole percent) in their window and answer right with probability p, else
 * a wrong answer at random.
 */
export function answerQuestion(level: AiLevel, answers: number, right: number, rng: Rng, t: AiTuning): number {
  if (level === 'easy') return Math.floor(rng() * answers);
  const [min, max] = level === 'hard' ? t.quizHard : t.quizNormal;
  const p = min + Math.floor(rng() * (max - min + 1));
  if (rng() * 100 < p) return right;
  const wrong = Array.from({ length: answers }, (_, i) => i).filter(i => i !== right);
  return wrong[Math.floor(rng() * wrong.length)];
}

/**
 * What the host does for a seat that keeps the match waiting online (GDD 6 rule 8c): the
 * action that seat must take, as that seat; a choice takes the best option, as a hard AI would,
 * never a mistake. Null when no seat waits. No randomness: the same on every replay.
 */
export function standInAction(d: Director, t: AiTuning): Action | null {
  const p = d.actor;
  if (!p) return null;
  const by = p.id;
  if (d.phase === 'await_roll') return { type: 'roll', by };
  if (d.phase === 'await_ack') return { type: 'ack', by };
  if (d.phase !== 'await_choice') return null;
  // GDD 34: nobody answers a question for a player; the time runs out, and that is a wrong answer.
  if (d.pendingQuestion) return { type: 'timeout' };
  if (d.team) return coopChoice(d, by, 'hard', null, t);
  const ev = d.pendingEvent!;
  const ahead = d.optionThresholds(ev, by).map(groups => groups.reduce((sum, g) => sum + groupWorth(d.groupEvents(g), p.pos, d.boardLength, t), 0));
  return { type: 'choose', by, option: bestOption(ev.options!.map((o, k) => scoreEffects(o.effects, p.pos, d.boardLength, t) + ahead[k])) };
}

/**
 * What drawing from a group is worth to the player at `pos`: the mean of its events, each
 * valued by its effects, or by its best option when it asks for a choice. 0 for an empty group.
 */
export function groupWorth(events: readonly EventDef[], pos: number, boardLength: number, t: AiTuning): number {
  if (events.length === 0) return 0;
  const worth = (e: EventDef): number => e.options
    ? Math.max(...e.options.map(o => scoreEffects(o.effects, pos, boardLength, t)))
    : scoreEffects(e.effects ?? [], pos, boardLength, t);
  return events.reduce((sum, e) => sum + worth(e), 0) / events.length;
}

/** The index of the highest score; the first on a tie. */
export function bestOption(scores: number[]): number {
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  return best;
}
