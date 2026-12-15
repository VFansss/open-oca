// Event → the line the players read. Pure: no DOM. Text comes from the strings
// table (src/ui/i18n.ts); tile and card text come from the pack.

import type { GameEvent } from '../game/director';
import type { Pack, Text } from '../game/pack';
import type { Translator } from '../game/i18n';

/** A player's display name by id. */
export type NameOf = (id: string) => string;

/** Turns a pack text into the player's language (GDD 2, rule 3). */
export type ReadText = (t: Text) => string;

/** The label of an attribute id, from the pack. */
export function attributeLabel(pack: Pack, id: string, read: ReadText): string {
  const def = pack.attributes.get(id);
  return def ? read(def.label) : id;
}

/** "+50" or "-30". */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

/** What caused a move, as the player reads it: the tile's name or the event's title; null for a roll. */
export function causeLabel(cause: string, pack: Pack, read: ReadText): string | null {
  const [kind, id] = [cause.slice(0, cause.indexOf(':')), cause.slice(cause.indexOf(':') + 1)];
  if (kind === 'tile') {
    const tile = pack.board.tiles.get(Number(id));
    return tile ? read(tile.name) : null;
  }
  if (kind === 'event') {
    for (const list of pack.events.values()) {
      const ev = list.find(x => x.id === id);
      if (ev) return read(ev.title);
    }
  }
  return null;
}

/**
 * The line shown for an event, or null when the event shows nothing by itself
 * (bookkeeping events, or ones another part of the screen already shows). `short` gives the
 * game's short form (playtest of 2026-12-15): the player, the cause, the effect, without the
 * pack's prose ("Bruna · Reindeer · → 49 (+4)"); a line with no short form keeps its full one.
 */
export function describe(e: GameEvent, name: NameOf, pack: Pack, tr: Translator, read: ReadText, short = false): string | null {
  const t = (key: string, vars: Readonly<Record<string, string | number>> = {}): string =>
    tr.t(short && tr.has(`${key}_short`) ? `${key}_short` : key, vars);
  switch (e.type) {
    case 'rolled': return t('event_rolled', { name: name(e.playerId), total: e.total });
    case 'moved': {
      if (e.bounced) return t('event_bounced', { name: name(e.playerId), to: e.to });
      // A move a tile or an event caused says why (feedback request, 2026-12-06).
      const why = causeLabel(e.cause, pack, read);
      if (!why || e.to === e.from) return null;
      const n = Math.abs(e.to - e.from);
      return t(e.to > e.from ? 'event_moved_forward' : 'event_moved_back', { why, name: name(e.playerId), n, to: e.to, delta: signed(e.to - e.from) });
    }
    case 'landed': {
      const tile = pack.board.tiles.get(e.index);
      if (!tile) return null;
      return tile.text
        ? t('event_tile', { name: name(e.playerId), title: read(tile.name), text: read(tile.text) })
        : t('event_tile_plain', { name: name(e.playerId), title: read(tile.name), index: e.index });
    }
    case 'skipNext':
      return e.turns === 1 ? t('event_skip_next_one', { name: name(e.playerId) })
        : t('event_skip_next_many', { name: name(e.playerId), turns: e.turns });
    case 'skipped': return t('event_skipped', { name: name(e.playerId) });
    case 'trapped': return t('event_trapped', { name: name(e.playerId), index: e.index });
    case 'released': return t('event_released', { name: name(e.playerId), by: name(e.by) });
    case 'stuck': return e.total !== undefined
      ? t('event_stuck_roll', { name: name(e.playerId), total: e.total })
      : t('event_stuck', { name: name(e.playerId) });
    case 'trapEscaped': return t('event_trap_escaped', { name: name(e.playerId), total: e.total });
    case 'reroll': return t('event_reroll', { name: name(e.playerId) });
    case 'directorPresence': return e.fired ? t('event_director_plans') : null;
    case 'attribute':
      return e.applied === 0 ? null : t('event_attribute', {
        name: name(e.entity), delta: signed(e.applied), label: attributeLabel(pack, e.attribute, read).toLowerCase(),
      });
    case 'trapReleased': return t(e.reason === 'effect' ? 'event_released_effect' : 'event_released_alone', { name: name(e.playerId) });
    case 'kicked': return t('event_kicked', { name: name(e.playerId) });
    case 'joined': return t('event_joined', { name: e.name });
    case 'finished': return t('event_finished', { name: name(e.playerId), rank: e.rank });
    case 'chainStopped': return t('event_chain_stopped', { name: name(e.playerId) });
    case 'matchOver': return t('event_match_over', { name: name(e.ranking[0]) });
    case 'roundStarted': return t('event_round', { round: e.round });
    default: return null;
  }
}
