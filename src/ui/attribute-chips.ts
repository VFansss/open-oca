// Which attributes a player's row shows, and in which form.
// Implements design/gdd/attributes.md, UI Requirements 1–5 and rule 8.

import type { Attribute, Category, Pack, Text } from '../game/pack';
import type { GaugeLook } from './gauge';

/** One attribute as the row shows it; `label` only in the long form. */
export interface AttributeChip {
  id: string;
  label?: string;
  value: number;
  icon: string;
  /** GDD 4 rule 10: drawn as notches or as a bar toward `max`; a number without it. */
  gauge?: GaugeLook;
}

/** How much room the row has. */
export interface ChipRoom {
  /** The row of the player at this screen: long form when there is room. */
  own: boolean;
  /** A phone-sized screen: always the short form. */
  compact: boolean;
  /** How many chips fit before the rest folds into "+N". */
  max: number;
}

/**
 * The chips of one row: visible attributes in pack order, long form only for the
 * own player on a large screen, at most `max` of them; `more` counts the rest.
 */
export function attributeChips(defs: readonly Attribute[], values: Readonly<Record<string, number>>, room: ChipRoom, read: (t: Text) => string, categories: readonly Category[] = []): { chips: AttributeChip[]; more: number } {
  // Hidden attributes and those only the director has never reach a player's row (GDD 4, rule 8);
  // a quiz's tokens are drawn apart, as one strip (GDD 34, `tokenSlots`).
  const tokens = new Set(categories.map(c => c.attribute));
  const visible = defs.filter(d => d.visible !== false && (!d.entities || d.entities.includes('player')) && !tokens.has(d.id));
  const long = room.own && !room.compact;
  const chips = visible.slice(0, Math.max(0, room.max)).map(d => ({
    id: d.id, ...(long ? { label: read(d.label) } : {}), value: values[d.id] ?? d.initial, icon: d.icon,
    ...((d.show === 'steps' || d.show === 'bar') && d.max !== undefined ? { gauge: { as: d.show, max: d.max } } : {}),
  }));
  return { chips, more: visible.length - chips.length };
}

/** One category's token in a row (GDD 34 rule 7): its colour, its name, and whether the player holds it. */
export interface TokenSlot {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly held: boolean;
}

/** The tokens strip of a row, one slot per category in the Mode's order; empty outside the quiz. */
export function tokenSlots(categories: readonly Category[], values: Readonly<Record<string, number>>, read: (t: Text) => string): TokenSlot[] {
  return categories.map(c => ({ id: c.id, name: read(c.name), color: c.color, held: (values[c.attribute] ?? 0) >= 1 }));
}

/** The category uses the icon declared by the attribute that stores its token. */
export function categoryTokenIcon(pack: Pack, category: string): 'car' | 'feather' {
  const attribute = pack.categories.find(c => c.id === category)?.attribute;
  return attribute && pack.attributes.get(attribute)?.icon === 'car' ? 'car' : 'feather';
}
