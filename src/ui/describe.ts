// Event → the line the players read. Pure: no DOM. Text comes from the strings
// table (src/ui/i18n.ts); tile and card text come from the pack.

import type { GameEvent } from '../game/director';
import type { PackDef } from '../game/pack';
import type { Translator } from '../game/i18n';

/** A player's display name by id. */
export type NameOf = (id: string) => string;

/** The label of an attribute id, from the pack. */
export function attributeLabel(pack: PackDef, id: string): string {
  return pack.attributes.find(a => a.id === id)?.label ?? id;
}

/** "+50" or "-30". */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

/**
 * The line shown for an event, or null when the event shows nothing by itself
 * (bookkeeping events, or ones another part of the screen already shows).
 */
export function describe(e: GameEvent, name: NameOf, pack: PackDef, tr: Translator): string | null {
  const t = tr.t.bind(tr);
  switch (e.type) {
    case 'rolled': return t('event_rolled', { name: name(e.playerId), total: e.total });
    case 'moved':
      if (e.cause === 'bankrupt') return t('event_bankrupt_return', { name: name(e.playerId) });
      if (e.bounced) return t('event_bounced', { name: name(e.playerId), to: e.to });
      return null;
    case 'tile':
      return e.tile.text ? t('event_tile', { title: e.tile.name ?? t('event_tile_default_title'), text: e.tile.text }) : null;
    case 'skipNext':
      return e.turns === 1 ? t('event_skip_next_one', { name: name(e.playerId) })
        : t('event_skip_next_many', { name: name(e.playerId), turns: e.turns });
    case 'skipped': return t('event_skipped', { name: name(e.playerId) });
    case 'trapped': return t('event_trapped', { name: name(e.playerId), index: e.index });
    case 'released': return t('event_released', { name: name(e.playerId), by: name(e.by) });
    case 'stuck': return t('event_stuck', { name: name(e.playerId) });
    case 'reroll': return t('event_reroll', { name: name(e.playerId) });
    case 'attribute':
      return e.applied === 0 ? null : t('event_attribute', {
        name: name(e.playerId), delta: signed(e.applied), label: attributeLabel(pack, e.attribute).toLowerCase(),
      });
    case 'bankrupt': return t('event_bankrupt', { name: name(e.playerId) });
    case 'finished': return t('event_finished', { name: name(e.playerId), rank: e.rank });
    case 'chainStopped': return t('event_chain_stopped', { name: name(e.playerId) });
    case 'matchOver': return t('event_match_over', { name: name(e.ranking[0]) });
    case 'roundStarted': return t('event_round', { round: e.round });
    default: return null;
  }
}
