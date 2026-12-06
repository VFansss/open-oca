// Which attributes a player's row shows, and in which form.
// Implements design/gdd/attributes.md, UI Requirements 1–5 and rule 8.

import type { Attribute, Text } from '../game/pack';

/** One attribute as the row shows it; `label` only in the long form. */
export interface AttributeChip {
  id: string;
  label?: string;
  value: number;
  icon: string;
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
export function attributeChips(defs: readonly Attribute[], values: Readonly<Record<string, number>>, room: ChipRoom, read: (t: Text) => string): { chips: AttributeChip[]; more: number } {
  // Hidden attributes and those only the director has never reach a player's row (GDD 4, rule 8).
  const visible = defs.filter(d => d.visible !== false && (!d.entities || d.entities.includes('player')));
  const long = room.own && !room.compact;
  const chips = visible.slice(0, Math.max(0, room.max)).map(d => ({
    id: d.id, ...(long ? { label: read(d.label) } : {}), value: values[d.id] ?? d.initial, icon: d.icon,
  }));
  return { chips, more: visible.length - chips.length };
}
