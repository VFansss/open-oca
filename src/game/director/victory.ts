// The end of a match (GDD 1, rule 14; design/gdd/victory.md, GDD 11): whether it is over and why,
// and the final order. Read only.

import type { Pack } from '../pack';
import { inRace } from './loops';
import type { EndReason, PlayerState } from './types';

/** What the end of a match depends on. */
export interface EndSource {
  readonly pack: Pack;
  readonly players: readonly PlayerState[];
  readonly actorAttrs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly round: number;
  /** How many players arrived. */
  readonly finished: number;
}

/**
 * Why the match ends now, or null while it goes on. At `loop_end` only arrivals and `empty` end
 * it; `max_rounds` only before planning a round.
 */
export function endOf(m: EndSource, beforeRound: boolean): EndReason | null {
  const racing = m.players.filter(inRace).length;
  const win = m.pack.rules.win;
  if (win.type === 'defeat') {
    // GDD 36 rule 1: the enemy down wins, also on the very roll that arrives; anybody arrived loses.
    if ((m.actorAttrs.get(win.actor)?.get(win.attribute) ?? Infinity) <= win.at_most) return 'win';
    if (m.finished > 0) return 'lost';
    if (racing === 0) return 'empty';
    const last = m.pack.rules.max_rounds;
    return beforeRound && last !== null && m.round >= last ? 'rounds' : null;
  }
  if (win.type === 'team') {
    // GDD 35 rules 22–25: everyone (or one) arrived wins; the losing attribute, or the last round, loses.
    const needed = win.need === 'one' ? 1 : Math.max(1, m.players.filter(p => !p.left || p.finishedRank !== null).length);
    if (m.finished >= needed) return 'win';
    if (win.lose && (m.actorAttrs.get(win.lose.actor)?.get(win.lose.attribute) ?? -Infinity) >= win.lose.at_least) return 'lost';
    if (racing === 0) return m.finished > 0 ? 'win' : 'empty';
    const last = m.pack.rules.max_rounds;
    if (beforeRound && last !== null && m.round >= last) return 'rounds';
    return null;
  }
  const needed = win.type === 'percent' ? Math.max(1, Math.ceil(win.value * m.players.length)) : 1;
  if (m.finished >= needed) return 'win';
  if (racing === 0) return m.finished === 0 ? 'empty' : 'allFinished';
  const max = m.pack.rules.max_rounds;
  if (beforeRound && max !== null && m.round >= max) return 'rounds';
  return null;
}

/** GDD 34 rule 21: how many category tokens a player holds. */
export function tokensOf(pack: Pack, p: PlayerState): number {
  return pack.categories.filter(c => (p.attrs.get(c.attribute) ?? 0) >= 1).length;
}

/**
 * GDD 11 rule 9: who left goes last, then arrival order, then position; seat order
 * breaks the rest. Attributes never rank (decision 2026-12-05: money is a means).
 */
export function finalOrder(pack: Pack, players: readonly PlayerState[]): string[] {
  // GDD 34 rule 24: in a match of tokens they rank, then laps, before the tile.
  const collect = pack.rules.win.type === 'collect';
  const laps = (p: PlayerState): number => (pack.lapsAttribute ? p.attrs.get(pack.lapsAttribute) ?? 0 : 0);
  return [...players].sort((a, b) =>
    Number(a.left) - Number(b.left)
    || (a.finishedRank ?? Infinity) - (b.finishedRank ?? Infinity)
    || (collect ? tokensOf(pack, b) - tokensOf(pack, a) || laps(b) - laps(a) : 0)
    || b.pos - a.pos).map(p => p.id);
}
