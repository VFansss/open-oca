// Factories for the game tests: small packs and scripted randomness, so each test
// states only what it is about.

import classicJson from '../../../assets/openoca/packs/pack_classic.json';
import { Director, type PlayerSetup } from '../../../src/game/director';
import type { CardDef, PackDef, RulesDef, TileDef } from '../../../src/game/pack';
import type { Rng } from '../../../src/game/rng';

/** The shipped classic pack. */
export const classicPack = (): PackDef => structuredClone(classicJson) as unknown as PackDef;

/** A card with plain effects. */
export function textCard(id: string, effects: CardDef['effects'] = [], target: CardDef['target'] = 'current'): CardDef {
  return { id, title: id, text: id, target, effects };
}

/** A two-option card. */
export function choiceCard(id: string, a: CardDef['effects'] = [], b: CardDef['effects'] = []): CardDef {
  return { id, title: id, text: id, target: 'current', options: [{ label: 'a', effects: a! }, { label: 'b', effects: b! }] };
}

export interface PackOptions {
  length?: number;
  tiles?: Record<number, TileDef>;
  rules?: Partial<RulesDef>;
  imprevisti?: CardDef[];
  director?: CardDef[];
}

/** A small pack: a 10-tile board, money from 100, no director events unless asked. */
export function makePack(o: PackOptions = {}): PackDef {
  return {
    id: 'test', name: 'test', version: 1,
    rules: {
      dice: { count: 1, faces: 6 }, win: { type: 'first' }, max_rounds: null, exact_finish: true,
      director_event_chance: 0, bankruptcy: { attribute: 'money', at_most: 0, reset_to: 100, send_to: 0 }, max_chain: 6,
      ...o.rules,
    },
    attributes: [{ id: 'money', label: 'Soldi', initial: 100 }],
    board: { length: o.length ?? 10, tiles: Object.fromEntries(Object.entries(o.tiles ?? {})) },
    cards: {
      imprevisti: o.imprevisti ?? [textCard('nothing')],
      director: o.director ?? [textCard('dir-gift', [{ type: 'attribute', attribute: 'money', delta: 5 }])],
    },
    director_deck: 'director',
  };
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
export function started(pack: PackDef, n: number, rng: Rng): Director {
  const d = new Director({ pack, players: seats(n), rng, matchId: '202612051306' });
  d.start();
  return d;
}
