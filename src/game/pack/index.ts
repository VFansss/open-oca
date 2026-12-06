// The pack format: everything a game's rules and content are made of, as DATA.
// Implements design/gdd/game-concept.md, pillar 3 ("Le regole vivono nei pack") and the
// anti-pillar "NOT script nei pack": a pack holds numbers and text, never code.

/** What an effect does to an entity. */
export type Effect =
  | { type: 'attribute'; attribute: string; delta: number }
  | { type: 'move'; by: number }
  | { type: 'move_to'; to: number }
  | { type: 'skip'; turns: number }
  | { type: 'reroll' };

/** A choice inside a card: a label and its consequences. */
export interface CardOption {
  label: string;
  effects: Effect[];
}

/** An "imprevisto" or a director event: plain text, or a choice. */
export interface CardDef {
  id: string;
  title: string;
  text: string;
  /** `current`: the player whose loop it is (or a random player for a director event); `all`: every player still racing. */
  target: 'current' | 'all';
  /** Applied when the card has no options. */
  effects?: Effect[];
  /** A choice: exactly two options. Only for `target: current`. */
  options?: CardOption[];
}

/** Visual hint for a tile; the engine never changes rules by look. */
export type TileLook =
  | 'goose' | 'bridge' | 'inn' | 'well' | 'maze' | 'prison' | 'skull'
  | 'dice' | 'forward' | 'back' | 'coins' | 'card';

/** What landing on a tile does. */
export type TileDef =
  | { type: 'goose'; name?: string; text?: string }
  | { type: 'jump'; to: number; look?: TileLook; name?: string; text?: string }
  | { type: 'skip'; turns: number; look?: TileLook; name?: string; text?: string }
  | { type: 'trap'; look?: TileLook; name?: string; text?: string }
  | { type: 'move'; by?: number; min?: number; max?: number; name?: string; text?: string }
  | { type: 'reroll'; name?: string; text?: string }
  | { type: 'attribute'; attribute: string; delta: number; name?: string; text?: string }
  | { type: 'card'; deck: string; name?: string; text?: string };

/** How a match is won. */
export type WinRule =
  | { type: 'first' }
  | { type: 'percent'; value: number };

/** An attribute the pack declares (design/gdd/attributes.md, rule 2). */
export interface AttributeDef {
  id: string;
  label: string;
  initial: number;
  /** Lower bound; without it, -9 999. */
  min?: number;
  /** Upper bound; without it, 9 999. */
  max?: number;
  /** The icon its feedback shows, from the engine's icon set (`coin` by default). */
  icon?: string;
  /** False hides it from the screen; the log still has every change. Default true. */
  visible?: boolean;
}

/** The match rules an oca master sets. */
export interface RulesDef {
  dice: { count: number; faces: number };
  win: WinRule;
  /** Rounds before the match ends anyway; null for none. */
  max_rounds: number | null;
  /** Overshooting the last tile bounces back. */
  exact_finish: boolean;
  /** Chance, per player slot in a round, that the director inserts an event after it. */
  director_event_chance: number;
  /** When the attribute crosses down to `at_most` or less, the player goes to `send_to` with it set to `reset_to`. */
  bankruptcy: { attribute: string; at_most: number; reset_to: number; send_to: number } | null;
  /** Deepest chain of tile effects resolved in one landing (a guard against loops). */
  max_chain: number;
}

/** A whole pack. */
export interface PackDef {
  id: string;
  name: string;
  version: number;
  rules: RulesDef;
  attributes: AttributeDef[];
  /** Tiles 0..length; 0 is the start, `length` the finish. Keys are tile indexes. */
  board: { length: number; tiles: Record<string, TileDef> };
  /** Decks by id. `imprevisti` for tiles, `director` for director events (by convention). */
  cards: Record<string, CardDef[]>;
  /** The deck the director draws its events from. */
  director_deck: string;
}

/**
 * Checks a pack for mistakes an author can make.
 * @returns a list of human-readable problems; empty when the pack is valid.
 */
export function validatePack(pack: PackDef): string[] {
  const errors: string[] = [];
  const len = pack.board?.length;
  if (!Number.isInteger(len) || len < 2) errors.push('board.length must be an integer >= 2');
  const attrIds = new Set(pack.attributes.map(a => a.id));
  const r = pack.rules;
  if (r.dice.count < 1 || r.dice.faces < 2) errors.push('rules.dice needs count >= 1 and faces >= 2');
  if (r.director_event_chance < 0 || r.director_event_chance > 1) errors.push('rules.director_event_chance must be in [0, 1]');
  if (r.win.type === 'percent' && (r.win.value <= 0 || r.win.value > 1)) errors.push('rules.win.value must be in (0, 1]');
  if (r.max_rounds !== null && (!Number.isInteger(r.max_rounds) || r.max_rounds < 1)) errors.push('rules.max_rounds must be null or >= 1');
  if (r.max_chain < 1) errors.push('rules.max_chain must be >= 1');
  if (r.bankruptcy && !attrIds.has(r.bankruptcy.attribute)) errors.push(`rules.bankruptcy: unknown attribute "${r.bankruptcy.attribute}"`);
  if (!pack.cards[pack.director_deck]) errors.push(`director_deck "${pack.director_deck}" is not a deck`);

  const inBoard = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= len;
  const checkEffects = (where: string, effects: Effect[]): void => {
    for (const e of effects) {
      if (e.type === 'attribute' && !attrIds.has(e.attribute)) errors.push(`${where}: unknown attribute "${e.attribute}"`);
      if (e.type === 'move_to' && !inBoard(e.to)) errors.push(`${where}: moveTo ${e.to} is off the board`);
      if (e.type === 'skip' && e.turns < 1) errors.push(`${where}: skip needs turns >= 1`);
    }
  };

  for (const [key, tile] of Object.entries(pack.board.tiles)) {
    const i = Number(key);
    const where = `tile ${key}`;
    if (!Number.isInteger(i) || i < 1 || i >= len) { errors.push(`${where}: index must be between 1 and ${len - 1}`); continue; }
    if (tile.type === 'jump' && !inBoard(tile.to)) errors.push(`${where}: jump to ${tile.to} is off the board`);
    if (tile.type === 'skip' && tile.turns < 1) errors.push(`${where}: skip needs turns >= 1`);
    if (tile.type === 'attribute' && !attrIds.has(tile.attribute)) errors.push(`${where}: unknown attribute "${tile.attribute}"`);
    if (tile.type === 'card' && !pack.cards[tile.deck]) errors.push(`${where}: unknown deck "${tile.deck}"`);
    if (tile.type === 'move') {
      const fixed = tile.by !== undefined;
      const ranged = tile.min !== undefined && tile.max !== undefined;
      if (fixed === ranged) errors.push(`${where}: move needs either "by" or both "min" and "max"`);
      if (ranged && tile.min! > tile.max!) errors.push(`${where}: move min > max`);
    }
  }

  for (const [deck, cards] of Object.entries(pack.cards)) {
    if (cards.length === 0) errors.push(`deck "${deck}" is empty`);
    for (const c of cards) {
      const where = `card ${deck}/${c.id}`;
      if (c.options) {
        if (c.options.length !== 2) errors.push(`${where}: a choice needs exactly 2 options`);
        if (c.target !== 'current') errors.push(`${where}: a choice must target "current"`);
        c.options.forEach((o, k) => checkEffects(`${where} option ${k}`, o.effects));
      } else if (!c.effects) {
        errors.push(`${where}: needs "effects" or "options"`);
      }
      if (c.effects) checkEffects(where, c.effects);
    }
  }
  return errors;
}
