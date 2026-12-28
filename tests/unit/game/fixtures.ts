// Factories for the game tests: small valid packs and scripted randomness, so each
// test states only what it is about. Every pack goes through the real validator.

import { Director, type PlayerSetup } from '../../../src/game/director';
import { validatePack, type Effect, type EventDef, type Pack, type Rules, type TileType, type TriggerRule } from '../../../src/game/pack';
import type { Rng } from '../../../src/game/rng';
import { bundledPackFiles } from '../../../src/play/bundled-pack';
import { files, fixture } from './pack/fixture';

type Json = Record<string, unknown>;

/** The shipped openoca pack, validated. */
export function classicPack(): Pack {
  return valid(bundledPackFiles('openoca'));
}

/** An event with plain effects. */
export function textEvent(id: string, effects: EventDef['effects'] = [], target: EventDef['target'] = 'current'): EventDef {
  return { id, title: id, text: id, target, effects };
}

/** A two-option event. */
export function choiceEvent(id: string, a: EventDef['effects'] = [], b: EventDef['effects'] = [], dflt?: 0 | 1): EventDef {
  return { id, title: id, text: id, target: 'current', options: [{ label: 'a', effects: a! }, { label: 'b', effects: b! }], ...(dflt !== undefined ? { default: dflt } : {}) };
}

export interface PackOptions {
  length?: number;
  /** Tiles by index: a tile type id, or a list of effects (a tile of type `fx` with those effects). */
  tiles?: Record<number, string | NonNullable<EventDef['effects']>>;
  tileTypes?: Record<string, TileType>;
  rules?: Partial<Rules>;
  triggers?: TriggerRule[];
  /** Event groups; `events` defaults to one empty text event. */
  events?: Record<string, EventDef[]>;
  /** Money's bounds (from 100). */
  money?: { initial?: number; min?: number; max?: number };
  /** More attributes after money, as written in attributes.json. */
  attributes?: Json[];
}

/** A small pack: a 10-tile board, money from 100, no triggers unless asked. */
export function makePack(o: PackOptions = {}): Pack {
  const docs = fixture();
  const rules = docs['rules.json'] as Json;
  Object.assign(rules, { max_chain: 6, min_lead_loops: 1, triggers: o.triggers ?? [] }, o.rules ?? {});
  docs['attributes.json'] = [
    { id: 'position', label: 'Casella', icon: 'pawn' },
    { id: 'money', label: 'Soldi', initial: o.money?.initial ?? 100, ...(o.money?.min !== undefined ? { min: o.money.min } : {}), ...(o.money?.max !== undefined ? { max: o.money.max } : {}), icon: 'coin' },
    ...(o.attributes ?? []),
  ];
  const types: Record<string, TileType> = {
    fx: { name: 'Effetto', effects: [], look: 'fx', relief: 'neutral' },
    ...(o.tileTypes ?? {}),
  };
  const tiles: Record<string, Json> = {};
  for (const [i, t] of Object.entries(o.tiles ?? {})) tiles[i] = typeof t === 'string' ? { type: t } : { type: 'fx', effects: t };
  docs['tile_types.json'] = types;
  docs['board.json'] = { length: o.length ?? 10, tiles };
  docs['events.json'] = { events: [textEvent('nothing')], ...(o.events ?? {}) };
  return valid(files(docs));
}

function valid(f: Map<string, Uint8Array>): Pack {
  const r = validatePack(f, { gameVersion: '0.1.0', language: 'it' });
  if (!r.ok) throw new Error(`fixture pack is not valid: ${JSON.stringify(r.problems.map(p => [p.file, p.path, p.code]))}`);
  return r.pack;
}

/** Randomness that returns the given values in order and fails loudly when it runs out. */
export function scriptedRng(values: number[]): Rng {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error(`scriptedRng: ran out after ${values.length} values`);
    return values[i++];
  };
}

/** The rng value that rolls `face` on a die with `faces` faces. */
export const die = (face: number, faces = 6): number => (face - 0.5) / faces;

/** Seats: human first, then AIs, ids a, b, c... */
export function seats(n: number): PlayerSetup[] {
  return Array.from({ length: n }, (_, i) => ({
    id: String.fromCharCode(97 + i), name: `P${i + 1}`, controller: i === 0 ? 'human' : 'ai', aiLevel: 'normal',
  }));
}

/** A started director over `pack`, with `n` seats and the given rng. */
export function started(pack: Pack, n: number, rng: Rng): Director {
  const d = new Director({ pack, players: seats(n), seed: 7, rng, matchId: '202612051306' });
  d.start();
  return d;
}

/** The log's types from `seq` on, for compact order assertions. */
export const typesFrom = (d: Director, seq = 0): string[] => d.log.slice(seq).map(e => e.type);

/** GDD 36: the three cards of a hand: half the die and planted, the die, double. */
const HAND: EventDef = {
  id: 'hand', title: 'hand', text: 'hand', target: 'current', cards: true, default: 1,
  options: [
    { label: 'dig', effects: [{ type: 'strike', hit: 0.5, steps: 0 }] },
    { label: 'peck', effects: [{ type: 'strike', hit: 1, steps: 1 }] },
    { label: 'charge', effects: [{ type: 'strike', hit: 2, steps: 2 }] },
  ],
};

/** GDD 36: a small board with a hand of cards and a fox to beat; `hunts`: she attacks once a round (GDD 35 rule 3). */
export function cardPack(o: { life?: number; length?: number; rest?: number | 'until_empty'; rounds?: number; rage?: number; hunts?: boolean; tiles?: Record<number, Effect[]> } = {}): Pack {
  const life = o.life ?? 30;
  return makePack({
    length: o.length ?? 30, tiles: o.tiles,
    attributes: [
      { id: 'rage', label: 'Rage', initial: o.rage ?? 0, min: 0, max: 3, icon: 'flame', show: 'steps' },
      { id: 'life', label: 'Fox', initial: life, min: 0, max: life, icon: 'heart', show: 'bar', entities: ['actor:fox'] },
    ],
    events: { hand: [HAND], hunt: [{ id: 'growl', title: 'g', text: 'g', target: 'all', effects: [] }] },
    triggers: [{ id: 'hand', at: 'loop_start', loop: 'turn', group: 'hand', launch: 'now' }],
    rules: {
      win: { type: 'defeat', actor: 'fox', attribute: 'life', at_most: 0 }, exact_finish: false, max_rounds: o.rounds ?? null,
      actors: [{ id: 'fox', name: 'Fox', icon: 'star', group: 'hunt', ...(o.hunts ? { presence: { chance: { min: 100, max: 100 }, every: 1, per: 'round' as const } } : {}) }],
      cards: { target: { actor: 'fox', attribute: 'life' }, rest: o.rest ?? 1, fury: { attribute: 'rage', at_least: 3, times: 2, set: 0 } },
    } as Partial<Rules>,
  });
}
