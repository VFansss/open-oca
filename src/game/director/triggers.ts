// The trigger rules' conditions (design/gdd/event-triggers.md, GDD 10): read only. Drawing the
// chance, the log and the launch are the director's.

import { ThresholdWatch, applyDelta, applySet } from '../attributes';
import type { EventDef, Pack, TriggerRule } from '../pack';
import { inRace } from './loops';
import type { LoopKind, PlayerState } from './types';

/** What the conditions read of a match. */
export interface TriggerSource {
  readonly pack: Pack;
  readonly players: readonly PlayerState[];
  readonly round: number;
  /** The period `time_of_day` conditions read (GDD 19 rule 6). */
  readonly period: string | undefined;
  /** T3: the round of a rule's last firing, by `cooldownKey`. */
  readonly lastFired: ReadonlyMap<string, number>;
}

/** T1, the conditions without chance: round, tile, loop, subject, hour and cooldown. */
export function conditionsHold(m: TriggerSource, rule: TriggerRule, subject: string | null, ctx: { readonly tile?: number; readonly loopKind?: LoopKind }): boolean {
  if (rule.round && !roundMatch(m.round, rule.round)) return false;
  if (rule.at === 'tile_landed') {
    if (rule.tiles && !rule.tiles.includes(ctx.tile!)) return false;
    if (rule.tile_types && !rule.tile_types.includes(m.pack.board.tiles.get(ctx.tile!)?.type ?? '')) return false;
  }
  if ((rule.at === 'loop_start' || rule.at === 'loop_end') && (rule.loop ?? 'turn') !== ctx.loopKind) return false;
  if (rule.subject && rule.subject !== 'any') {
    // GDD 35 rule 20: only a subject in the race, free or trapped.
    const p = subject === null ? undefined : m.players.find(q => q.id === subject);
    if (!p || !inRace(p) || (rule.subject === 'trapped') !== (p.trapped !== null)) return false;
  }
  if (rule.time_of_day && (m.period === undefined || !rule.time_of_day.includes(m.period))) return false;
  if (rule.cooldown_rounds !== undefined) {
    const last = m.lastFired.get(cooldownKey(rule, subject));
    if (last !== undefined && m.round < last + rule.cooldown_rounds) return false; // T3
  }
  return true;
}

/** T3: what a rule's cooldown is counted on: the rule and its subject, or the rule alone when its subject is drawn. */
export function cooldownKey(rule: TriggerRule, subject: string | null): string {
  return rule.for_each === 'random' ? rule.id : `${rule.id}|${subject ?? ''}`;
}

/** T2: `from ≤ round ≤ to` and `(round − from) mod every = 0`. */
export function roundMatch(round: number, f: { from?: number; to?: number; every?: number }): boolean {
  const from = f.from ?? 1, every = f.every ?? 1;
  return round >= from && (f.to === undefined || round <= f.to) && (round - from) % every === 0;
}

/** F4: the watch of an `attribute_threshold` rule on an attribute that is `value` now. */
export function watchOf(rule: TriggerRule, value: number): ThresholdWatch {
  return new ThresholdWatch(rule.at_most !== undefined ? { at_most: rule.at_most } : { at_least: rule.at_least! }, value);
}

/**
 * Per option of `ev`, the groups of the threshold rules that option would set off for `p`
 * (GDD 9, warning on a choice; cross-review D2-1). Only fixed changes count (`delta`, `set`).
 */
export function optionThresholds(pack: Pack, ev: EventDef, p: PlayerState): string[][] {
  return (ev.options ?? []).map(o => {
    const after = new Map(p.attrs);
    for (const e of o.effects ?? []) {
      if (e.type !== 'attribute' || (e.delta === undefined && e.set === undefined)) continue;
      const def = pack.attributes.get(e.attribute)!;
      const old = after.get(e.attribute) ?? def.initial;
      const bounds = { min: def.min, max: def.max };
      after.set(e.attribute, (e.set !== undefined ? applySet(old, e.set, bounds) : applyDelta(old, e.delta!, bounds)).value);
    }
    const groups: string[] = [];
    for (const rule of pack.rules.triggers) {
      if (rule.at !== 'attribute_threshold' || rule.attribute === undefined) continue;
      const before = p.attrs.get(rule.attribute);
      const now = after.get(rule.attribute);
      if (before === undefined || now === undefined) continue;
      const crosses = rule.at_most !== undefined ? before > rule.at_most && now <= rule.at_most
        : before < rule.at_least! && now >= rule.at_least!;
      if (crosses && !groups.includes(rule.group)) groups.push(rule.group);
    }
    return groups;
  });
}
