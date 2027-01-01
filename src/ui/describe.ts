// Event → the line the players read. Pure: no DOM. Text comes from the strings
// table (src/ui/i18n.ts); tile and card text come from the pack.

import type { GameEvent } from '../game/director';
import { isTeamWin, type Pack, type Text } from '../game/pack';
import type { Translator } from '../game/i18n';
import { categoryTokenIcon } from './attribute-chips';

/** The prefix of an actor's entity id (GDD 35 rule 6). */
const ACTOR_PREFIX = 'actor:';

/** A player's display name by id. */
export type NameOf = (id: string) => string;

/** Turns a pack text into the player's language (GDD 2, rule 3). */
export type ReadText = (t: Text) => string;

/** The label of an attribute id, from the pack. */
export function attributeLabel(pack: Pack, id: string, read: ReadText): string {
  const def = pack.attributes.get(id);
  return def ? read(def.label) : id;
}

/** GDD 34: the category a question belongs to, by the question's id; null when the pack has no such question. */
export function questionOf(pack: Pack, questionId: string): { readonly category: string; readonly text: Text } | null {
  for (const [category, list] of pack.questions) {
    const q = list.find(x => x.id === questionId);
    if (q) return { category, text: q.text };
  }
  return null;
}

/** GDD 34 rule 7: a category's name in the player's language, its id when the pack lacks it. */
export function categoryName(pack: Pack, id: string, read: ReadText): string {
  const c = pack.categories.find(x => x.id === id);
  return c ? read(c.name) : id;
}

/**
 * GDD 35 rule 7: an actor's name in the player's language. The actor an older `director` block
 * becomes has no name of its own: it is "The director" of the strings table.
 */
export function actorName(pack: Pack, id: string, read: ReadText, t: (key: string) => string): string {
  const a = pack.rules.actors?.find(x => x.id === id);
  const own = a ? read(a.name) : '';
  return own !== '' ? own : id === 'director' ? t('actor_director') : id;
}

/**
 * GDD 35 rule 7: the actor whose group an event belongs to, or null. A card for nobody in
 * particular (the flood's rain) is told under that actor's name and colour.
 */
export function actorOfEvent(pack: Pack, eventId: string): { readonly id: string; readonly group: string; readonly color?: string } | null {
  for (const [group, list] of pack.events) {
    if (!list.some(x => x.id === eventId)) continue;
    return pack.rules.actors?.find(a => a.group === group) ?? null;
  }
  return null;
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
 * What an event does, in the pack's own words, for the second line of a message whose first is the
 * short form (GDD 21 rule 7): the text of the tile landed on. Null when there is nothing to add.
 */
export function effectText(e: GameEvent, pack: Pack, read: ReadText): string | null {
  const text = e.type === 'landed' ? pack.board.tiles.get(e.index)?.text : undefined;
  return text === undefined ? null : read(text);
}

/**
 * The line shown for an event, or null when the event shows nothing by itself
 * (bookkeeping events, or ones another part of the screen already shows). `short` gives the
 * game's short form (playtest of 2026-12-15): the player, the cause, the effect, without the
 * pack's prose ("Bruna · Reindeer · → 49 (+4)"); a line with no short form keeps its full one.
 */
export function describe(e: GameEvent, nameOf: NameOf, pack: Pack, tr: Translator, read: ReadText, short = false): string | null {
  const t = (key: string, vars: Readonly<Record<string, string | number>> = {}): string =>
    tr.t(short && tr.has(`${key}_short`) ? `${key}_short` : key, vars);
  // An actor's attribute (the flood's water, GDD 35 rule 6) is told under the actor's name.
  const name = (id: string): string => id.startsWith(ACTOR_PREFIX) ? actorName(pack, id.slice(ACTOR_PREFIX.length), read, tr.t.bind(tr)) : nameOf(id);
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
    case 'actorPresence': return e.fired ? t('event_actor_plans', { name: actorName(pack, e.actor, read, t) }) : null;
    // GDD 35 rule 6b: an enemy of the cards says it under its life, and the tile that holds it has its text.
    case 'actorHeld': return pack.rules.win.type === 'defeat' ? null : t('event_actor_held', { name: actorName(pack, e.actor, read, t) });
    case 'actorMissed': return t('event_actor_missed', { name: actorName(pack, e.actor, read, t) });
    // GDD 36 rule 10: the blow in numbers; the enemy's life and the fury spent on it are the same news.
    case 'strike': return t(e.fury ? 'event_strike_fury' : 'event_strike', {
      name: name(e.playerId), damage: tr.t(e.damage === 1 ? 'strike_damage_one' : 'strike_damage', { n: e.damage }),
      steps: e.steps === 0 ? tr.t('strike_steps_none') : tr.t(e.steps === 1 ? 'strike_steps_one' : 'strike_steps', { n: e.steps }),
    });
    case 'dealt': return t('event_dealt', { name: name(e.playerId) });
    // A card played from a hand is news like a roll; the options of another card are shown on it.
    case 'chose': {
      const card = [...pack.events.values()].flat().find(x => x.id === e.eventId);
      const label = card?.cards ? card.options?.[e.option]?.label : undefined;
      return label === undefined ? null : t('event_chose', { name: name(e.playerId), label: read(label) });
    }
    case 'attribute': {
      if (e.cause === 'strike' || e.cause === 'fury') return null;
      // A hidden attribute (the quiz's laps, GDD 34 rule 4) has no line of its own.
      const def = pack.attributes.get(e.attribute);
      if (def?.visible === false) return null;
      const label = attributeLabel(pack, e.attribute, read).toLowerCase();
      if (e.applied === 0) {
        if (e.requested < 0 && def?.min !== undefined && e.value <= def.min) {
          return t('event_attribute_at_min', { name: name(e.entity), label, value: e.value });
        }
        return null;
      }
      return t('event_attribute', { name: name(e.entity), delta: signed(e.applied), label });
    }
    case 'trapReleased': return t(e.reason === 'effect' ? 'event_released_effect' : 'event_released_alone', { name: name(e.playerId) });
    case 'kicked': return t('event_kicked', { name: name(e.playerId) });
    case 'joined': return t('event_joined', { name: e.name });
    case 'finished': return pack.rules.win.type === 'collect'
      ? t('event_finished_collect', { name: name(e.playerId) })
      // A team match has no places: whoever arrives is safe (GDD 35 rule 15).
      : pack.rules.win.type === 'team' ? t('event_finished_team', { name: name(e.playerId) })
      // GDD 36 rule 1: nobody had to get there.
      : pack.rules.win.type === 'defeat' ? t('event_finished_defeat', { name: name(e.playerId) })
      : t('event_finished', { name: name(e.playerId), rank: e.rank });
    // GDD 34 (AC-14): each answer has its line; the token, its attribute line under it.
    case 'answered': {
      const q = questionOf(pack, e.questionId);
      const category = q ? categoryName(pack, q.category, read) : '';
      const key = e.correct ? 'event_answered_right' : e.index === null ? 'event_answered_timeout' : 'event_answered_wrong';
      return t(key, { name: name(e.playerId), category });
    }
    case 'lapped': return t('event_lapped', { name: name(e.playerId), laps: e.laps });
    case 'questionSkipped': return t(categoryTokenIcon(pack, e.category) === 'car' ? 'event_question_skipped_car' : 'event_question_skipped',
      { name: name(e.subject), category: categoryName(pack, e.category, read) });
    case 'deckReshuffled': return t('event_deck_reshuffled', { category: categoryName(pack, e.category, read) });
    case 'chainStopped': return t('event_chain_stopped', { name: name(e.playerId) });
    // A team match ends on its team result, not on a winner (GDD 35 rule 18).
    case 'matchOver': return isTeamWin(pack.rules.win) ? null : t('event_match_over', { name: name(e.ranking[0]) });
    case 'teamResult': return t(e.won ? 'event_team_won' : 'event_team_lost');
    case 'tileState': return t(e.state === 'at_risk' ? 'event_tile_at_risk' : e.state === 'gone' ? 'event_tile_gone' : 'event_tile_ok', { index: e.tile });
    case 'roundStarted': return t('event_round', { round: e.round });
    default: return null;
  }
}
