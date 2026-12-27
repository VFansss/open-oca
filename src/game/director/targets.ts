// Whom and what an effect reaches (GDD 35, rules 13 and 15–16): the players a `who` names and the
// tiles a `flood` or a `drain` changes. The changes themselves, and the log, are the director's.

import type { Effect, Pack } from '../pack';
import type { Rng } from '../rng';
import { inRace } from './loops';
import type { PlayerState, TileState } from './types';

/** The names an effect's `who` can have, its own subject apart. */
export type Who = Exclude<NonNullable<Extract<Effect, { type: 'move' }>['who']>, 'self'>;

/**
 * Rule 13: the players a `who` names among those in the race, in seat order. `others` and `all`
 * are all of them; `leader` the one furthest on (the first seat on a tie); `last` the free one
 * furthest back (the last seat on a tie); `chosen` the player chosen with the option.
 */
export function playersNamed(who: Who, racing: readonly PlayerState[], subject: string, chosen: string | undefined): string[] {
  switch (who) {
    case 'chosen': return chosen !== undefined && racing.some(p => p.id === chosen) ? [chosen] : [];
    case 'all': return racing.map(p => p.id);
    case 'others': return racing.filter(p => p.id !== subject).map(p => p.id);
    case 'leader': {
      let best: PlayerState | undefined;
      for (const p of racing) if (!best || p.pos > best.pos) best = p;
      return best ? [best.id] : [];
    }
    case 'last': {
      let worst: PlayerState | undefined;
      for (const p of racing) if (p.trapped === null && (!worst || p.pos <= worst.pos)) worst = p;
      return worst ? [worst.id] : [];
    }
  }
}

/** What the choice of the tiles reads of a match. */
export interface TileSource {
  readonly pack: Pack;
  readonly players: readonly PlayerState[];
  readonly actorAttrs: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly tileStates: ReadonlyMap<number, TileState>;
  readonly rng: Rng;
}

/**
 * Rules 15–16: the tiles an effect changes and their new state, in tile order. `flood` takes
 * `count` tiles one step down (healthy → at risk → gone), `drain` takes `count` tiles at risk back
 * to healthy. Never the start or the finish. `where` picks among the tiles it may change: at
 * random (tiles in number order), the `ahead_span` tiles ahead of the leader, or the nearest to
 * the subject (forward first on a tie, no draw).
 */
export function tileChanges(m: TileSource, e: Extract<Effect, { type: 'flood' | 'drain' }>, subject: string): Array<readonly [number, TileState | 'ok']> {
  const flood = m.pack.rules.flood;
  let count: number;
  if (e.type === 'flood' && e.count === 'level') {
    const lv = flood?.level;
    const value = lv ? m.actorAttrs.get(lv.actor)?.get(lv.attribute) ?? 1 : 1;
    const table = flood?.per_level ?? [1];
    count = table[Math.min(table.length, Math.max(1, value)) - 1];
  } else count = e.count as number;
  const length = m.pack.board.length;
  const may = (i: number): boolean => e.type === 'flood' ? m.tileStates.get(i) !== 'gone' : m.tileStates.get(i) === 'at_risk';
  let pool = Array.from({ length: Math.max(0, length - 1) }, (_, k) => k + 1).filter(may);
  const where = e.where ?? 'random';
  const chosen: number[] = [];
  if (where === 'near_subject') {
    const from = m.players.find(p => p.id === subject)?.pos ?? 0;
    pool.sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || b - a);
    chosen.push(...pool.slice(0, count));
  } else {
    if (where === 'ahead') {
      const lead = Math.max(0, ...m.players.filter(inRace).map(p => p.pos));
      const span = flood?.ahead_span ?? 8;
      pool = pool.filter(i => i > lead && i <= lead + span);
    }
    for (let k = 0; k < count && pool.length > 0; k++) chosen.push(pool.splice(Math.floor(m.rng() * pool.length), 1)[0]);
  }
  return chosen.sort((a, b) => a - b).map(i => [i, e.type === 'drain' ? 'ok' : m.tileStates.get(i) === 'at_risk' ? 'gone' : 'at_risk'] as const);
}
