// What the director shows and takes (design/gdd/director.md, GDD 1; ADR-0001): the seats, the
// loops, the actions, the log's entries, the match record and the timeline's rows.

import type { ClockSetting, EventDef, Launch, Pack, TriggerRule } from '../pack';
import type { Rng } from '../rng';

/** Who controls a seat. */
export type Controller = 'human' | 'ai';

/** AI difficulty: the AI reads it; the director only stores it. */
export type AiLevel = 'easy' | 'normal' | 'hard';

/** One seat as the match starts (GDD 13, provisional). */
export interface PlayerSetup {
  readonly id: string;
  readonly name: string;
  readonly controller: Controller;
  readonly aiLevel?: AiLevel;
}

/** A player during the match. */
export interface PlayerState {
  readonly id: string;
  readonly name: string;
  readonly controller: Controller;
  readonly aiLevel: AiLevel;
  pos: number;
  /** Turns still to skip. */
  skip: number;
  /** The trap tile the player is stuck on, or null. */
  trapped: number | null;
  /** Finishing order (1 for the first), or null while racing. */
  finishedRank: number | null;
  /** True once kicked or gone: the player is no longer in the race. */
  left: boolean;
  /** Attribute values, by id (GDD 4: only declared attributes exist). */
  readonly attrs: Map<string, number>;
  /** GDD 36 rule 5: the cards this player used, by `<event>:<option>`, and the hands each still sits out (−1: until the hand is empty). */
  readonly resting: Map<string, number>;
}

/** The three kinds of loop (rule 3). */
export type LoopKind = 'turn' | 'event' | 'command';

/** A loop as the timeline and the log see it. */
export interface LoopInfo {
  readonly id: number;
  readonly kind: LoopKind;
  /** The round it was planned for. */
  readonly round: number;
  /** A turn's player, an event's `current`; null when there is none. */
  readonly subject: string | null;
  /** An event loop's group. */
  readonly group?: string;
  /** An event loop's event, once drawn (rule 9: drawn when the loop starts); a question's card for a question loop. */
  readonly event?: EventDef;
  /** GDD 34 rule 8: a question loop's category. */
  readonly category?: string;
}

/** What the director waits for. */
export type Phase = 'idle' | 'running' | 'await_roll' | 'await_choice' | 'await_ack' | 'paused' | 'over';

/** A command from the host or the goose master (GDD 28, 29; provisional). */
export type Command =
  | { readonly kind: 'kick'; readonly playerId: string }
  | { readonly kind: 'pause' }
  | { readonly kind: 'resume' }
  /** GDD 19 rule 7: the clock holder says the hour; `period` is what `time_of_day` conditions read. */
  | { readonly kind: 'time'; readonly minute: number; readonly period: string }
  | { readonly kind: 'launch'; readonly group: string; readonly launch: Launch; readonly subject: string | null }
  /**
   * GDD 1 rule 18 (late join, ADR-0012): a new player with a new pawn on the start tile. It
   * plays from the next round; a player who already finished, left or is in the match is refused.
   */
  | { readonly kind: 'join'; readonly player: PlayerSetup };

/** An input (rule 10). `by` is the author; a `timeout` comes from whoever holds the clock. */
export type Action =
  | { readonly type: 'roll'; readonly by: string }
  /** `target`: the player an option with `who: chosen` effects was chosen for (GDD 35 rule 13). */
  | { readonly type: 'choose'; readonly by: string; readonly option: number; readonly target?: string }
  | { readonly type: 'ack'; readonly by: string }
  | { readonly type: 'timeout' }
  | { readonly type: 'command'; readonly by: string; readonly command: Command };

/** Why the match ended. */
export type EndReason = 'win' | 'rounds' | 'allFinished' | 'empty' | 'lost';

/** GDD 35 rule 14: a tile's state; a tile not in the map is healthy. */
export type TileState = 'at_risk' | 'gone';

/** A trigger point (GDD 10, rule 2). */
export type TriggerPoint = TriggerRule['at'];

/** The fields every log entry has (rule 16). */
export interface LogBase {
  readonly matchId: string;
  readonly seq: number;
  readonly round: number;
  readonly loopId: number | null;
  /** ADR-0001: the chain hash sealing this entry and everything before it. */
  readonly h: string;
}

/** Every change, in order (rule 16). */
export type GameEvent = LogBase & LogBody;

/** What the record needs to set a match up again (ADR-0001, `MatchRecord.config`). */
export interface MatchConfig {
  readonly matchId: string;
  readonly players: readonly PlayerSetup[];
  readonly timeOfDay?: string;
  /** GDD 19 rule 4: the clock the match keeps, for the guests and the replay's look. */
  readonly clock?: ClockSetting;
  /** GDD 33 rule 2: the questions of a challenge, in order. */
  readonly questions?: readonly DrawnQuestion[];
}

/**
 * GDD 33 rule 2: a question already drawn: its id, and the pack index of the answer shown at each
 * place. A challenge is a list of these and not a seed: one more question in the pack would
 * change what a seed draws (ADR-0015 decision 4).
 */
export interface DrawnQuestion {
  readonly id: string;
  readonly order: readonly number[];
}

/** An accepted action and the seq of its log entry. */
export interface RecordedAction {
  readonly atSeq: number;
  readonly action: Action;
}

/** A pack named by id and version. */
export interface PackRef {
  readonly id: string;
  readonly version: string;
}

/** All it takes to play a match again anywhere: replay, reconnection, ghost (ADR-0001). */
export interface MatchRecord {
  /** 2 since ADR-0004: the record names its Setup. */
  readonly format: 2;
  readonly gameVersion: string;
  /** The pack played, and the chain of bases it was merged over, nearest first (GDD 3, rule 9). */
  readonly pack: { readonly id: string; readonly version: string; readonly hash: string; readonly bases?: readonly PackRef[] };
  readonly config: MatchConfig;
  /**
   * The setup code (GDD 14 rule 27): Mode, Ruleset, theme, players and the fingerprint of the
   * files used. Null for a match on a Pack given as it is (tests, tools).
   */
  readonly setup: string | null;
  readonly seed: number;
  readonly actions: readonly RecordedAction[];
}

/** A log entry without the fields the director fills in. */
export type LogBody =
  | { type: 'matchStarted'; seed: number; players: string[]; pack: { id: string; version: string } }
  | { type: 'action'; action: Action }
  | { type: 'roundStarted' }
  | { type: 'loopStarted'; kind: LoopKind; subject: string | null; group?: string }
  | { type: 'loopSuspended'; suspended: number }
  | { type: 'loopResumed'; resumed: number }
  | { type: 'loopDropped'; dropped: number; reason: 'actor_gone' | 'no_subject' | 'idle_question' | 'actor_held' }
  | { type: 'loopEnded' }
  | { type: 'eventDrawn'; group: string; eventId: string; index: number; subject: string | null }
  /** `resting`: on a hand of cards, the options its player cannot use now (GDD 36 rule 5). */
  | { type: 'eventShown'; eventId: string; targets: string[]; resting?: number[] }
  | { type: 'triggerFired'; rule: string; at: TriggerPoint; subject: string | null; group: string; launch: Launch; launched: number }
  | { type: 'launched'; by: 'master'; group: string; launch: Launch; subject: string | null; launched: number }
  | { type: 'launchDemoted'; launched: number }
  | { type: 'rolled'; playerId: string; dice: number[]; total: number }
  | { type: 'moved'; playerId: string; from: number; to: number; path: number[]; bounced: boolean; cause: string }
  | { type: 'landed'; playerId: string; index: number; tileType: string | null }
  | { type: 'chose'; playerId: string; eventId: string; option: number; target?: string }
  | { type: 'attribute'; entity: string; attribute: string; requested: number; applied: number; value: number; cause: string }
  | { type: 'skipNext'; playerId: string; turns: number }
  | { type: 'skipped'; playerId: string; left: number }
  | { type: 'trapped'; playerId: string; index: number }
  | { type: 'released'; playerId: string; by: string }
  | { type: 'trapReleased'; playerId: string; reason: 'unreachable' | 'effect' }
  | { type: 'stuck'; playerId: string; index: number; total?: number }
  | { type: 'trapEscaped'; playerId: string; index: number; total: number }
  | { type: 'reroll'; playerId: string }
  /** GDD 34 rule 2: a walk went from the last tile to tile 1 (`laps` times in this walk). */
  | { type: 'lapped'; playerId: string; laps: number }
  /** GDD 34 rules 11–12: the question drawn, and where each of its answers is shown (`order[i]` is the pack's answer index). */
  | { type: 'questionDrawn'; category: string; questionId: string; order: number[]; subject: string | null }
  /** GDD 34 rule 11: a category's deck ran out and was shuffled again. */
  | { type: 'deckReshuffled'; category: string }
  /** GDD 34 rule 17d: a question with nothing at stake, not asked (`skip_idle_questions`). */
  | { type: 'questionSkipped'; category: string; subject: string }
  /** GDD 34 rule 13: the answer shown at `index` (null: the time ran out), and whether it was the right one. */
  | { type: 'answered'; playerId: string; questionId: string; index: number | null; correct: boolean }
  /** GDD 35 rule 7: an actor's presence, the chance drawn in its window, and the event it planned. */
  | { type: 'actorPresence'; actor: string; presence: number; fired: boolean; launched: number | null }
  /** GDD 35 rule 6b: an actor is held; `left`: the moves it will miss. */
  | { type: 'actorHeld'; actor: string; left: number }
  /** GDD 35 rule 6b: a held actor's move came and did nothing; `left`: the moves it still misses. */
  | { type: 'actorMissed'; actor: string; left: number }
  /** GDD 35 rule 15: a tile changed state (`ok`: healthy again). */
  | { type: 'tileState'; tile: number; state: TileState | 'ok' }
  /** GDD 36 rule 4: a card's roll: the die, the damage dealt, the steps to walk, and whether fury made it harder. */
  | { type: 'strike'; playerId: string; total: number; damage: number; steps: number; fury: boolean }
  /** GDD 36 rule 6: the player's used cards are back in the hand. */
  | { type: 'dealt'; playerId: string }
  /** GDD 35 rule 25: the team's result, just before `matchOver`. */
  | { type: 'teamResult'; won: boolean }
  | { type: 'chainStopped'; playerId: string }
  | { type: 'finished'; playerId: string; rank: number }
  | { type: 'kicked'; playerId: string }
  /** GDD 1 rule 18: a player came in mid-match, on the start tile, with the starting attributes. */
  | { type: 'joined'; playerId: string; name: string; controller: Controller; attrs: Record<string, number> }
  | { type: 'paused' }
  | { type: 'resumed' }
  /** GDD 19 rule 7: the hour of the match (minutes from midnight) and its period. */
  | { type: 'timeOfDay'; minute: number; period: string }
  | { type: 'matchOver'; reason: EndReason; ranking: string[]; dropped: number[] };

/** A timeline row for the UI (GDD 20, provisional). */
export interface TimelineItem {
  readonly key: string;
  readonly kind: LoopKind | 'end';
  readonly status: 'past' | 'current' | 'suspended' | 'future' | 'projected';
  readonly loopId?: number;
  readonly subject: string | null;
  readonly group?: string;
  /** An event loop's event, shown once the loop has started. */
  readonly event?: EventDef;
  /** GDD 34: a question loop's category. */
  readonly category?: string;
  readonly round: number;
  /** A turn that is (or will be) skipped: its player does not play it (request 17). */
  readonly skipped?: boolean;
}

/** What the director needs from outside: no clock and no randomness of its own (rule 1). */
export interface DirectorOptions {
  readonly pack: Pack;
  readonly players: readonly PlayerSetup[];
  /** Unsigned 32-bit seed; `>>> 0` is applied (ADR-0001). */
  readonly seed: number;
  readonly matchId: string;
  /** The period at the start, for `time_of_day` conditions (GDD 19 rule 6); `time` commands change it. */
  readonly timeOfDay?: string;
  /** GDD 19 rule 4: the match's clock, sealed in the chain and the record; the director never reads it. */
  readonly clock?: ClockSetting;
  /** GDD 33 rule 2: the questions to ask, in order, in place of the decks; sealed in the chain and the record. */
  readonly questions?: readonly DrawnQuestion[];
  /** Tests only: a scripted generator in place of mulberry32 from `seed`. */
  readonly rng?: Rng;
  /** The setup code of the Setup `pack` comes from (GDD 14 rule 27; ADR-0004): sealed in the chain and the record. */
  readonly setup?: string;
}

/** The entity id of the director's own attributes (GDD 4, rule 1). */
export const DIRECTOR_ENTITY = 'director';

/**
 * GDD 34 rules 15b and 17b: a question on a token its subject already holds, taken when drawn:
 * whether a right answer would roll again and whether a wrong one would lose the token.
 */
export interface HeldStakes { readonly reroll: boolean; readonly lose: boolean }
