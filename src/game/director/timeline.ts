// The timeline (GDD 1, rule 5; GDD 20): the rows the screen shows, read from a match. It changes nothing.

import type { Pack } from '../pack';
import { inRace, type Run } from './loops';
import type { LoopPlan } from './plan';
import type { GameEvent, PlayerState, TimelineItem } from './types';

/** What the timeline reads of a match. */
export interface TimelineSource {
  readonly pack: Pack;
  readonly players: readonly PlayerState[];
  readonly log: readonly GameEvent[];
  readonly round: number;
  readonly over: boolean;
  /** The loops ended, oldest first. */
  readonly history: readonly Run[];
  /** The current loop on top, suspended loops below. */
  readonly stack: readonly Run[];
  readonly plan: LoopPlan;
}

/** GDD 36 rule 10: a loop that only deals a hand of cards: a part of its player's turn, not a stop of its own. */
function isHand(pack: Pack, r: Run): boolean {
  return r.kind === 'event' && r.group !== undefined && (pack.events.get(r.group)?.some(e => e.cards) ?? false);
}

/** The turn a hand's loop belongs to (GDD 36 rule 10); any other loop is itself. */
export function turnLoop(m: TimelineSource, loopId: number): number {
  const at = m.history.findIndex(r => r.id === loopId);
  const hand = at >= 0 ? m.history[at] : m.stack.find(r => r.id === loopId);
  if (!hand || !isHand(m.pack, hand)) return loopId;
  // The hand is played over its turn: the turn ends after it, or is still under way.
  const turn = [...(at >= 0 ? m.history.slice(at + 1) : []), ...[...m.stack].reverse()].find(r => r.kind === 'turn' && r.subject === hand.subject);
  return turn?.id ?? loopId;
}

/**
 * The rows: past loops, the current one, what is suspended, the queue, the heads of later rounds
 * and the projected loops, and the end when `max_rounds` is set. `view` is the loop the screen
 * shows: when it is already over in the rules, it is shown as current and what came after it as
 * future, with no event revealed.
 */
export function timelineOf(m: TimelineSource, pastCount: number, futureCount: number, view?: number): TimelineItem[] {
  const racing = m.players.filter(inRace);
  // A started turn is skipped when its loop logged `skipped`; a turn not started yet
  // is skipped while its player still has turns to skip, in the order they come.
  const skippedLoops = new Set(m.log.filter(e => e.type === 'skipped').map(e => e.loopId));
  const toSkip = new Map(m.players.map(p => [p.id, p.skip]));
  const willSkip = (r: Run): boolean => {
    if (r.kind !== 'turn' || r.subject === null) return false;
    if (r.started) return skippedLoops.has(r.id);
    const left = toSkip.get(r.subject) ?? 0;
    if (left > 0) toSkip.set(r.subject, left - 1);
    return left > 0;
  };
  const row = (r: Run, status: TimelineItem['status'], shown = r.started): TimelineItem => ({
    key: `l${r.id}`, kind: r.kind, status, loopId: r.id, subject: r.subject, group: r.group,
    event: shown ? r.event : undefined, round: r.round, ...(r.category ? { category: r.category } : {}),
    ...(willSkip(r) ? { skipped: true } : {}),
  });
  // The screen may lag behind the rules: loops it has not shown yet are still future.
  const history = m.history.filter(r => !isHand(m.pack, r)), stack = m.stack.filter(r => !isHand(m.pack, r)), top = stack.at(-1);
  const seen = view === undefined ? undefined : turnLoop(m, view);
  const k = seen === undefined ? -1 : history.findIndex(r => r.id === seen);
  const items: TimelineItem[] = [];
  if (k >= 0) {
    for (const r of history.slice(Math.max(0, k - pastCount), k)) items.push(row(r, 'past'));
    items.push(row(history[k], 'current'));
    for (const r of history.slice(k + 1)) items.push(row(r, 'future', false));
    for (const r of [...stack].reverse()) items.push(row(r, 'future', false));
  } else {
    for (const r of history.slice(-pastCount)) items.push(row(r, 'past'));
    if (top) items.push(row(top, 'current'));
    for (const r of stack.slice(0, -1).reverse()) items.push(row(r, 'suspended'));
  }
  const max = m.pack.rules.max_rounds;
  const heads = [...m.plan.heads.entries()].sort(([a], [b]) => a - b);
  const next = m.round + 1;
  const headsNext = heads.filter(([r]) => r <= next).flatMap(([, list]) => list);
  const future: Array<Run | TimelineItem> = [...m.plan.queue, ...headsNext];
  // The next round's turns are not planned yet: preview them in seat order, so a
  // player sees their next turn (and its skip) before the round starts.
  if (!m.over && (max === null || next <= max)) {
    for (const p of racing) future.push({ key: `r${next}:${p.id}`, kind: 'turn', status: 'projected', subject: p.id, round: next });
  }
  // A projected loop that lands inside the next round (startRound: index rest − 1 of its plan)
  // is shown there, e.g. a director event planned after the next round's first turn (GDD 10).
  const inNext = m.plan.projected.filter(p => p.rest <= racing.length + headsNext.length + 1);
  for (const p of [...inNext].reverse()) future.splice(Math.min(future.length, m.plan.queue.length + headsNext.length + p.rest - 1), 0, p.run);
  future.push(...heads.filter(([r]) => r > next).flatMap(([, list]) => list));
  const shown = future.filter(r => r.kind !== 'turn' || racing.some(p => p.id === r.subject)).slice(0, futureCount);
  for (const r of shown) {
    if (!('key' in r)) { items.push(row(r, 'future')); continue; }
    const left = toSkip.get(r.subject!) ?? 0;
    if (left > 0) toSkip.set(r.subject!, left - 1);
    items.push(left > 0 ? { ...r, skipped: true } : r);
  }
  for (const p of m.plan.projected.filter(x => !inNext.includes(x)).slice(0, Math.max(0, futureCount - shown.length))) items.push(row(p.run, 'projected'));
  if (max !== null && !m.over) items.push({ key: 'end', kind: 'end', status: 'future', subject: null, round: max });
  return items;
}
