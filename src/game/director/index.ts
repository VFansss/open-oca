// The global director (design/gdd/director.md, GDD 1) with the trigger rules of
// design/gdd/event-triggers.md (GDD 10) and the attributes of design/gdd/attributes.md
// (GDD 4). Pure and synchronous (ADR-0001): a valid pack, the seats and a seed
// in; a log, a readable state and "who must act with what" out.
//
// ── How it runs ─────────────────────────────────────────────────────────────────────
// Loops (turn, event, command) wait in a queue: the timeline. The loop being played
// sits on a stack; a loop launched "now" is pushed on top and suspends the one below
// with all its state, a pending choice included, until it ends (rule 6). Each loop
// keeps its own stack of tasks, so it resumes exactly where it stopped: in the middle
// of an effect list, at the end-of-list boundary, or waiting for a player.
//
// ── Phases (States and Transitions) ─────────────────────────────────────────────────
//   phase          waits for                          goes to
//   idle           start()                            running
//   running        nothing: runs loops                await_roll · await_choice · await_ack · over
//   await_roll     roll or timeout from the actor     running
//   await_choice   choose(i) or timeout               running
//   await_ack      ack or timeout                     running
//   paused         resume (only commands accepted)    the phase it was in
//   over           nothing                            —

import { ThresholdWatch, applyDelta, applySet, randomDelta } from '../attributes';
import { walk } from '../board';
import { canonical, Fnv64, fnv64, hashCanonical } from '../hash';
import { isTeamWin, parseSetupCode, resolveSetup, setupFingerprint, type Actor, type ActorPresence, type ClockSetting, type Effect, type EventDef, type Launch, type Pack, type PackTile, type Question, type Category, type TriggerRule } from '../pack';
import { makeRng, type Rng } from '../rng';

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
  | { type: 'loopDropped'; dropped: number; reason: 'actor_gone' | 'no_subject' | 'idle_question' }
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

/** A late player's setup as a command carries it: an id, a name, a controller and a level that exist. */
function validJoin(p: PlayerSetup | undefined): boolean {
  return !!p && typeof p.id === 'string' && p.id.length > 0 && p.id.length <= 40 && typeof p.name === 'string' && p.name.length <= 40
    && (p.controller === 'human' || p.controller === 'ai') && (p.aiLevel === undefined || ['easy', 'normal', 'hard'].includes(p.aiLevel));
}

/** D2: the drawn event's index, every one equally likely. */
export function drawIndex(r: number, n: number): number {
  return Math.floor(r * n);
}

/** The entity id of the director's own attributes (GDD 4, rule 1). */
export const DIRECTOR_ENTITY = 'director';

// ── Internals ──────────────────────────────────────────────────────────────────────

/**
 * An `all` event's shared state. `held`: the moves a trap held back from its targets; a target
 * freed later in the same event plays them at once (cross-review S2-1, user 2026-12-07).
 */
type Scope = {
  deferredEvents: Array<{ group: string; subject: string }>;
  deferredQuestions: Array<{ category: string; subject: string }>;
  deferredNow: Run[];
  held: Array<{ pid: string; effect: Effect; source: Source; depth: number }>;
};
type Source = { kind: 'tile'; index: number } | { kind: 'event'; id: string };

type Task =
  | { k: 'begin' }
  | { k: 'roll' }
  | { k: 'land'; pid: string; depth: number; scope: Scope | null }
  // `chosen`: the player an option was chosen for; `sub`: a list a `who` made for another player (no tile rules at its end).
  | { k: 'list'; pid: string; effects: readonly Effect[]; i: number; source: Source; depth: number; scope: Scope | null; events: string[]; questions: string[]; chosen?: string; sub?: boolean }
  | { k: 'boundary'; pid: string; source: Source; events: string[]; questions: string[]; scope: Scope | null; sub?: boolean }
  | { k: 'step2'; pid: string; source: Source }
  | { k: 'thresholds' }
  | { k: 'allEnd'; scope: Scope }
  | { k: 'runLoop'; run: Run }
  | { k: 'eventEffect'; group: string; subject: string }
  | { k: 'questionEffect'; category: string; subject: string }
  | { k: 'kick'; playerId: string };

/**
 * GDD 34 rules 15b and 17b: a question on a token its subject already holds, taken when drawn:
 * whether a right answer would roll again and whether a wrong one would lose the token.
 */
export interface HeldStakes { readonly reroll: boolean; readonly lose: boolean }

type Wait = { kind: 'roll' | 'choice' | 'ack'; actor: string };

interface Run {
  readonly id: number;
  readonly kind: LoopKind;
  readonly round: number;
  readonly subject: string | null;
  readonly group?: string;
  event?: EventDef;
  /** Launches of one trigger point share a batch: they keep their order at a shared place (rule 6, parity). */
  readonly batch: number;
  readonly command?: Command;
  tasks: Task[];
  wait: Wait | null;
  started: boolean;
  closing: boolean;
  rollsLeft: number;
  lastRoll: number;
  /** An extra turn from a `reroll` outside the player's own turn: it does not use up a `skip` (GDD 8, rule 8). */
  bonus?: boolean;
  /** GDD 36 rule 4: what the card played before this turn's roll makes of it. */
  strike?: { readonly hit: number; readonly steps: number };
  /** GDD 34 rule 17b: the rolls a turn already had from right answers on held tokens. */
  heldRerolls?: number;
  /** GDD 34 rule 8: a question loop's category. */
  readonly category?: string;
  /** GDD 35 rule 5: the actor whose event this is; its effects without `who` have the actor as subject. */
  actor?: string;
  /** GDD 34 rule 12: the drawn question and the pack index of the answer shown at each place. */
  question?: { readonly q: Question; readonly order: readonly number[]; readonly held: HeldStakes | null };
}

type Ref = 'current' | 'first' | 'none';

/** The global director. */
export class Director {
  readonly matchId: string;
  readonly seed: number;
  readonly players: readonly PlayerState[];
  /** The director's own attributes (entities: ["director"]). */
  readonly directorAttrs = new Map<string, number>();
  /** GDD 35 rule 1: each actor's attributes (entities: ["actor:<id>"]), by actor id. */
  readonly actorAttrs = new Map<string, Map<string, number>>();
  /** GDD 35 rule 14: the tiles that are not healthy. */
  private readonly tileStates = new Map<number, TileState>();
  readonly log: GameEvent[] = [];

  private readonly pack: Pack;
  private readonly setup: string | null;
  private readonly rng: Rng;
  private readonly timeOfDay: string | undefined;
  private readonly clock: ClockSetting | undefined;
  /** The period `time_of_day` conditions read: the start's, then the last `time` command's. */
  private period: string | undefined;
  private readonly setups: readonly PlayerSetup[];
  /** The last chain hash: h(−1) before the first entry (ADR-0001). */
  private chain: string;
  private started = false;
  private over = false;
  private paused = false;
  private roundValue = 0;
  private roundEndDone = false;
  private nextId = 0;
  private nextBatch = 0;
  /** Extra turns already put after the current loop, so the next one goes after them (GDD 8, rule 8). */
  private bonusQueued = 0;
  /** Player loops ended since the match started, for the actors' presence (GDD 35 rule 3). */
  private playerLoops = 0;
  /** The steps of each pawn's last walk, for `move_again` outside a turn (GDD 8, rule 7); 0 after a jump. */
  private readonly lastSteps = new Map<string, number>();
  private finishedCount = 0;
  private rankingValue: string[] | null = null;
  /** Planned loops after the current one, in order: the timeline (rule 5). */
  private queue: Run[] = [];
  /** The current loop on top, suspended loops below. */
  private readonly stack: Run[] = [];
  /** Events planned at the head of a future round, by round. */
  private readonly roundHead = new Map<number, Run[]>();
  /** Loops waiting for a later round (D3), in launch order. */
  private projected: Array<{ run: Run; rest: number }> = [];
  private readonly history: Run[] = [];
  /** F4 watches, one per threshold rule and entity. */
  private readonly watches = new Map<string, ThresholdWatch>();
  /** T3: the round of a rule's last firing, per rule and subject. */
  private readonly lastFired = new Map<string, number>();
  /** GDD 34 rule 11: each category's deck, shuffled, and how many of it were drawn. */
  private readonly decks = new Map<string, { order: number[]; next: number }>();
  /** GDD 33 rule 2: the questions given in place of the decks, and how many were asked. */
  private readonly given: readonly DrawnQuestion[] | undefined;
  private asked = 0;
  /** GDD 34 rule 22: who answered right after holding every token (only with `final_question`). */
  private readonly finalists = new Set<string>();

  constructor(opts: DirectorOptions) {
    if (opts.players.length < 1) throw new Error('Director: at least one player');
    this.pack = opts.pack;
    this.matchId = opts.matchId;
    this.seed = opts.seed >>> 0;
    this.rng = opts.rng ?? makeRng(this.seed);
    this.timeOfDay = opts.timeOfDay;
    this.period = opts.timeOfDay;
    this.clock = opts.clock;
    this.given = opts.questions && Object.freeze(opts.questions.map(q => Object.freeze({ id: q.id, order: Object.freeze([...q.order]) })));
    this.setups = opts.players.map(p => Object.freeze({ id: p.id, name: p.name, controller: p.controller, aiLevel: p.aiLevel ?? 'normal' }));
    this.setup = opts.setup ?? null;
    this.chain = chainStart(this.seed, this.pack.hash, this.config(), this.setup);
    const initial = (entity: string): Map<string, number> =>
      new Map([...this.pack.attributes.values()].filter(a => (a.entities ?? ['player']).includes(entity)).map(a => [a.id, a.initial]));
    this.players = opts.players.map(p => ({
      id: p.id, name: p.name, controller: p.controller, aiLevel: p.aiLevel ?? 'normal',
      pos: 0, skip: 0, trapped: null, finishedRank: null, left: false, attrs: initial('player'), resting: new Map(),
    }));
    for (const [k, v] of initial('director')) this.directorAttrs.set(k, v);
    for (const a of this.pack.rules.actors ?? []) this.actorAttrs.set(a.id, initial(`actor:${a.id}`));
    this.pack.rules.triggers.forEach((rule, i) => {
      if (rule.at !== 'attribute_threshold' || rule.attribute === undefined) return;
      const threshold = rule.at_most !== undefined ? { at_most: rule.at_most } : { at_least: rule.at_least! };
      for (const [entity, attrs] of this.entities()) {
        if (attrs.has(rule.attribute)) this.watches.set(`${i}:${entity}`, new ThresholdWatch(threshold, attrs.get(rule.attribute)!));
      }
    });
  }

  // ── Reading the state ────────────────────────────────────────────────────────────

  /** What the director waits for. */
  get phase(): Phase {
    if (this.over) return 'over';
    if (!this.started) return 'idle';
    if (this.paused) return 'paused';
    const w = this.top?.wait;
    return w ? (`await_${w.kind}` as Phase) : 'running';
  }

  /** The round being played, from 1. */
  get round(): number { return this.roundValue; }

  /** The finish tile. */
  get boardLength(): number { return this.pack.board.length; }

  /** The pack's tile at `index`, or undefined for a plain one. */
  tile(index: number): PackTile | undefined { return this.pack.board.tiles.get(index); }

  /** The loop being played, or null. */
  get current(): LoopInfo | null { return this.top ? info(this.top) : null; }

  /** The loops suspended under the current one, the most recent first. */
  get suspended(): LoopInfo[] { return this.stack.slice(0, -1).reverse().map(info); }

  /** The player who must act now, or null. */
  get actor(): PlayerState | null {
    const w = this.top?.wait;
    return w && !this.paused ? this.player(w.actor) : null;
  }

  /** GDD 36 rule 5: how long a used card rests, in hands, or until the hand is empty; null in a match without cards. */
  get cardsRest(): number | 'until_empty' | null { return this.pack.rules.cards?.rest ?? null; }

  /** GDD 36 rule 10: a card was played this turn and its die is the next thing: true until the roll. */
  get cardPlayed(): boolean {
    return this.top?.wait?.kind === 'roll' && this.top.strike !== undefined;
  }

  /** The event waiting for a choice or an ack, or null. */
  get pendingEvent(): EventDef | null {
    const t = this.top;
    return t?.wait && t.wait.kind !== 'roll' ? t.event ?? null : null;
  }

  /**
   * Per option of `ev`, the groups of the threshold rules that option would set off for
   * `playerId` (GDD 9, warning on a choice; cross-review D2-1). Only fixed changes count
   * (`delta`, `set`); a random range is not foreseen. Pure: it changes nothing.
   */
  optionThresholds(ev: EventDef, playerId: string): string[][] {
    const p = this.player(playerId);
    return (ev.options ?? []).map(o => {
      const after = new Map(p.attrs);
      for (const e of o.effects ?? []) {
        if (e.type !== 'attribute' || (e.delta === undefined && e.set === undefined)) continue;
        const def = this.pack.attributes.get(e.attribute)!;
        const old = after.get(e.attribute) ?? def.initial;
        const bounds = { min: def.min, max: def.max };
        after.set(e.attribute, (e.set !== undefined ? applySet(old, e.set, bounds) : applyDelta(old, e.delta!, bounds)).value);
      }
      const groups: string[] = [];
      for (const rule of this.pack.rules.triggers) {
        if (rule.at !== 'attribute_threshold' || rule.attribute === undefined) continue;
        const before = p.attrs.get(rule.attribute);
        const now = after.get(rule.attribute);
        if (before === undefined || now === undefined) continue;
        const crosses = rule.at_most !== undefined ? before > rule.at_most && now <= rule.at_most
          : before < rule.at_least! && now >= rule.at_least!;
        if (crosses && !groups.includes(rule.group)) groups.push(rule.group);
      }
      return groups;
    });
  }

  /**
   * GDD 34: the question waiting for an answer, with the place of the right one among the
   * shown answers, or null. The AI reads it (GDD 34 rule 26); the screen never shows `right`
   * before the answer.
   */
  get pendingQuestion(): { readonly questionId: string; readonly category: string; readonly answers: number; readonly right: number } | null {
    const t = this.top;
    if (!t?.question || t.wait?.kind !== 'choice') return null;
    return { questionId: t.question.q.id, category: t.category!, answers: t.question.order.length, right: t.question.order.indexOf(0) };
  }

  /** The question a question loop drew, by loop id, and the place of its right answer (for the screen, after the answer). */
  questionOf(loopId: number | null): { readonly category: string; readonly right: number; readonly held: HeldStakes | null } | undefined {
    if (loopId === null) return undefined;
    const run = [...this.stack, ...this.history].find(r => r.id === loopId);
    return run?.question ? { category: run.category!, right: run.question.order.indexOf(0), held: run.question.held } : undefined;
  }

  /** GDD 34 Q2: the seconds to think added to a question's reading time (Ruleset `answer_think_seconds`, 4 when not set). */
  get answerThinkSeconds(): number { return this.pack.rules.answer_think_seconds ?? 4; }

  /** GDD 34: the categories of the Mode played, in their order (empty outside the quiz). */
  get categories(): readonly Category[] { return this.pack.categories; }

  /** GDD 34 rule 21: how many category tokens a player holds. */
  tokens(playerId: string): number {
    const p = this.player(playerId);
    return this.pack.categories.filter(c => (p.attrs.get(c.attribute) ?? 0) >= 1).length;
  }

  /** The events of a group, as the pack lists them (for the AI's look ahead); empty for an unknown group. */
  groupEvents(group: string): readonly EventDef[] { return this.pack.events.get(group) ?? []; }

  /** The Ruleset's dice (GDD 8), for the AI's sense of a turn's worth of steps. */
  get dice(): { readonly count: number; readonly faces: number } { return this.pack.rules.dice; }

  /** The event an event loop drew, by loop id (for the screen and the log reader). */
  eventOf(loopId: number | null): EventDef | undefined {
    if (loopId === null) return undefined;
    const run = [...this.stack, ...this.history].find(r => r.id === loopId);
    return run?.event;
  }

  /** Player ids from first to last once the match is over; null before. */
  get ranking(): string[] | null { return this.rankingValue; }

  /** A player by id. */
  player(id: string): PlayerState {
    const p = this.players.find(q => q.id === id);
    if (!p) throw new Error(`unknown player ${id}`);
    return p;
  }

  /** Players still in the race: not finished, not gone (GDD 10, T4: G). */
  racing(): PlayerState[] {
    return this.players.filter(p => p.finishedRank === null && !p.left);
  }

  /** The planned loops after the current one, in order. */
  get planned(): LoopInfo[] { return this.queue.map(info); }

  /** GDD 36 rule 10: a loop that only deals a hand of cards: a part of its player's turn, not a stop of its own. */
  private isHand(r: Run): boolean {
    return r.kind === 'event' && r.group !== undefined && (this.pack.events.get(r.group)?.some(e => e.cards) ?? false);
  }

  /** The turn a hand's loop belongs to (GDD 36 rule 10); any other loop is itself. */
  turnLoop(loopId: number): number {
    const at = this.history.findIndex(r => r.id === loopId);
    const hand = at >= 0 ? this.history[at] : this.stack.find(r => r.id === loopId);
    if (!hand || !this.isHand(hand)) return loopId;
    // The hand is played over its turn: the turn ends after it, or is still under way.
    const turn = [...(at >= 0 ? this.history.slice(at + 1) : []), ...[...this.stack].reverse()].find(r => r.kind === 'turn' && r.subject === hand.subject);
    return turn?.id ?? loopId;
  }

  /**
   * The timeline: past loops, the current one, what is suspended, the queue, the
   * heads of later rounds and the projected loops, and the end when `max_rounds` is set.
   * `view` is the loop the screen shows: when it is already over in the rules, it is
   * shown as current and what came after it as future, with no event revealed.
   */
  timeline(pastCount = 3, futureCount = 8, view?: number): TimelineItem[] {
    // A started turn is skipped when its loop logged `skipped`; a turn not started yet
    // is skipped while its player still has turns to skip, in the order they come.
    const skippedLoops = new Set(this.log.filter(e => e.type === 'skipped').map(e => e.loopId));
    const toSkip = new Map(this.players.map(p => [p.id, p.skip]));
    const willSkip = (r: Run): boolean => {
      if (r.kind !== 'turn' || r.subject === null) return false;
      if (r.started) return skippedLoops.has(r.id);
      const left = toSkip.get(r.subject) ?? 0;
      if (left > 0) toSkip.set(r.subject, left - 1);
      return left > 0;
    };
    const row = (r: Run, status: TimelineItem['status'], shown = r.started): TimelineItem => ({
      key: `l${r.id}`, kind: r.kind, status, loopId: r.id, subject: r.subject, group: r.group,
      event: shown ? r.event : undefined, round: r.round, ...(r.category ? { category: r.category } : {}),
      ...(willSkip(r) ? { skipped: true } : {}),
    });
    // The screen may lag behind the rules: loops it has not shown yet are still future.
    const history = this.history.filter(r => !this.isHand(r)), stack = this.stack.filter(r => !this.isHand(r)), top = stack.at(-1);
    const seen = view === undefined ? undefined : this.turnLoop(view);
    const k = seen === undefined ? -1 : history.findIndex(r => r.id === seen);
    const items: TimelineItem[] = [];
    if (k >= 0) {
      for (const r of history.slice(Math.max(0, k - pastCount), k)) items.push(row(r, 'past'));
      items.push(row(history[k], 'current'));
      for (const r of history.slice(k + 1)) items.push(row(r, 'future', false));
      for (const r of [...stack].reverse()) items.push(row(r, 'future', false));
    } else {
      for (const r of history.slice(-pastCount)) items.push(row(r, 'past'));
      if (top) items.push(row(top, 'current'));
      for (const r of stack.slice(0, -1).reverse()) items.push(row(r, 'suspended'));
    }
    const max = this.pack.rules.max_rounds;
    const heads = [...this.roundHead.entries()].sort(([a], [b]) => a - b);
    const next = this.roundValue + 1;
    const headsNext = heads.filter(([r]) => r <= next).flatMap(([, list]) => list);
    const future: Array<Run | TimelineItem> = [...this.queue, ...headsNext];
    // The next round's turns are not planned yet: preview them in seat order, so a
    // player sees their next turn (and its skip) before the round starts.
    if (!this.over && (max === null || next <= max)) {
      for (const p of this.racing()) future.push({ key: `r${next}:${p.id}`, kind: 'turn', status: 'projected', subject: p.id, round: next });
    }
    // A projected loop that lands inside the next round (startRound: index rest − 1 of its plan)
    // is shown there, e.g. a director event planned after the next round's first turn (GDD 10).
    const inNext = this.projected.filter(p => p.rest <= this.racing().length + headsNext.length + 1);
    for (const p of [...inNext].reverse()) future.splice(Math.min(future.length, this.queue.length + headsNext.length + p.rest - 1), 0, p.run);
    future.push(...heads.filter(([r]) => r > next).flatMap(([, list]) => list));
    const shown = future.filter(r => r.kind !== 'turn' || this.isRacing(r.subject)).slice(0, futureCount);
    for (const r of shown) {
      if (!('key' in r)) { items.push(row(r, 'future')); continue; }
      const left = toSkip.get(r.subject!) ?? 0;
      if (left > 0) toSkip.set(r.subject!, left - 1);
      items.push(left > 0 ? { ...r, skipped: true } : r);
    }
    for (const p of this.projected.filter(x => !inNext.includes(x)).slice(0, Math.max(0, futureCount - shown.length))) items.push(row(p.run, 'projected'));
    if (max !== null && !this.over) items.push({ key: 'end', kind: 'end', status: 'future', subject: null, round: max });
    return items;
  }

  /** The chain hash of the last entry, or h(−1) before the first (ADR-0001). */
  get hash(): string { return this.chain; }

  /**
   * The match record: enough to replay this match anywhere (ADR-0001, Decision 1).
   * `bases` is the chain a derived pack was merged over (`loadPack`'s), named in the record.
   */
  record(gameVersion: string, bases: readonly PackRef[] = []): MatchRecord {
    const actions = this.log.flatMap(e => e.type === 'action' ? [{ atSeq: e.seq, action: e.action }] : []);
    const m = this.pack.manifest;
    const pack = { id: m.id, version: m.version, hash: this.pack.hash, ...(bases.length ? { bases: bases.map(b => ({ id: b.id, version: b.version })) } : {}) };
    return { format: 2, gameVersion, pack, config: this.config(), setup: this.setup, seed: this.seed, actions };
  }

  private config(): MatchConfig {
    // Only the fields a match has, so a match without them hashes as it always did.
    return {
      matchId: this.matchId, players: this.setups,
      ...(this.timeOfDay === undefined ? {} : { timeOfDay: this.timeOfDay }),
      ...(this.clock === undefined ? {} : { clock: this.clock }),
      ...(this.given === undefined ? {} : { questions: this.given }),
    };
  }

  /** The period `time_of_day` conditions read now (GDD 19 rule 6). */
  get timePeriod(): string | undefined {
    return this.period;
  }

  /** A plain copy of the match, for the UI, the checks and AC-19. */
  snapshot(): object {
    return {
      matchId: this.matchId, phase: this.phase, round: this.roundValue,
      stack: this.stack.map(r => ({ id: r.id, kind: r.kind, wait: r.wait, tasks: r.tasks.length, rollsLeft: r.rollsLeft })),
      queue: this.queue.map(r => r.id), projected: this.projected.map(p => [p.run.id, p.rest]),
      players: this.players.map(p => ({ id: p.id, pos: p.pos, skip: p.skip, trapped: p.trapped, finishedRank: p.finishedRank, left: p.left, attrs: Object.fromEntries(p.attrs) })),
      director: Object.fromEntries(this.directorAttrs), ranking: this.rankingValue, lastSeq: this.log.length - 1,
      actors: Object.fromEntries([...this.actorAttrs].map(([id, a]) => [id, Object.fromEntries(a)])), tiles: Object.fromEntries(this.tileStates),
    };
  }

  // ── Driving the match ────────────────────────────────────────────────────────────

  /** Starts the match: match_start rules, round 1, and runs until someone must act. */
  start(): void {
    if (this.started) throw new Error('Director: already started');
    this.started = true;
    this.emit({ type: 'matchStarted', seed: this.seed, players: this.players.map(p => p.id), pack: { id: this.pack.manifest.id, version: this.pack.manifest.version } });
    // GDD 34, Q1: each category's deck, shuffled in the Mode's category order; none when the questions are given.
    if (!this.given) for (const c of this.pack.categories) {
      const n = this.pack.questions.get(c.id)?.length ?? 0;
      this.decks.set(c.id, { order: shuffled(n, this.rng), next: 0 });
    }
    for (const l of this.evaluate('match_start', { ref: 'none' })) this.headOfRound(1, l, true);
    this.run();
  }

  /**
   * An input (rule 10). Returns false, with nothing changed and nothing logged,
   * when the action does not fit the phase, the actor or the authority.
   */
  act(action: Action): boolean {
    if (!this.accepts(action)) return false;
    this.emit({ type: 'action', action });
    if (action.type === 'command') this.command(action.command);
    else this.answer(action);
    this.run();
    return true;
  }

  private accepts(a: Action): boolean {
    if (!this.started || this.over) return false;
    if (a.type === 'command') {
      const c = a.command;
      if (c.kind === 'resume') return this.paused;
      if (c.kind === 'pause') return !this.paused;
      if (c.kind === 'kick') return this.players.some(p => p.id === c.playerId && !p.left);
      if (c.kind === 'join') return validJoin(c.player) && !this.players.some(p => p.id === c.player.id) && c.player.id !== DIRECTOR_ENTITY;
      if (c.kind === 'time') return Number.isInteger(c.minute) && c.minute >= 0 && c.minute < 1440 && typeof c.period === 'string';
      if (!this.pack.events.has(c.group)) return false;
      if (typeof c.launch === 'object' && 'round' in c.launch && c.launch.round <= this.roundValue) return false; // AC-06
      return c.subject === null || this.players.some(p => p.id === c.subject);
    }
    if (this.paused) return false;
    const w = this.top?.wait;
    if (!w) return false;
    if (a.type === 'timeout') return true;
    if (a.by !== w.actor) return false;
    if (a.type === 'roll') return w.kind === 'roll';
    if (a.type === 'ack') return w.kind === 'ack';
    const options = this.top!.event?.options;
    if (!(w.kind === 'choice' && !!options && Number.isInteger(a.option) && a.option >= 0 && a.option < options.length)) return false;
    if (this.top!.question) return a.target === undefined;
    if (!this.optionReady(a.option)) return false;
    // GDD 35 rules 13 and 31: an option with `who: chosen` needs a target it admits; another option none.
    const targets = this.optionTargets(a.option);
    return targets === null ? a.target === undefined : a.target !== undefined && targets.includes(a.target);
  }

  /**
   * GDD 35 rule 13: for option `k` of the pending choice, the players a `who: chosen` effect may
   * be given to, in seat order (empty: the option is not offered); null when it chooses nobody.
   */
  optionTargets(k: number): string[] | null {
    const run = this.top;
    const ev = run?.event;
    if (!run || !ev?.options || run.question || !ev.options[k]) return null;
    const chosen = ev.options[k].effects.find(e => 'who' in e && e.who === 'chosen');
    if (!chosen) return null;
    const among = ('among' in chosen ? chosen.among : undefined) ?? 'free';
    return this.racing().filter(p => p.id !== run.subject && (among === 'any' || (among === 'trapped') === (p.trapped !== null))).map(p => p.id);
  }

  /** GDD 36 rule 5: option `k` of the pending choice can be used now: false only for a card at rest. */
  optionReady(k: number): boolean {
    const run = this.top;
    if (!run?.event?.cards || run.subject === null) return true;
    return !this.player(run.subject).resting.has(cardKey(run.event.id, k));
  }

  /** The options of a hand its player cannot use now, in order (GDD 36 rule 5). */
  private restingOptions(ev: EventDef, playerId: string): number[] {
    const resting = this.player(playerId).resting;
    return (ev.options ?? []).map((_, k) => k).filter(k => resting.has(cardKey(ev.id, k)));
  }

  /** GDD 36 rule 5: card `k` is used: the others at rest come one hand nearer, this one starts its rest. */
  private useCard(ev: EventDef, playerId: string, k: number): void {
    const rest = this.pack.rules.cards?.rest ?? 0;
    const { resting } = this.player(playerId);
    for (const [key, left] of [...resting]) {
      if (left === 1) resting.delete(key);
      else if (left > 1) resting.set(key, left - 1);
    }
    if (rest !== 0) resting.set(cardKey(ev.id, k), rest === 'until_empty' ? -1 : rest);
    // Never a hand with nothing to play: a whole hand used comes back.
    if (this.restingOptions(ev, playerId).length === ev.options!.length) this.dealBack(playerId);
  }

  /** GDD 36 rule 6: every used card back in the hand; nothing to say when none was out. */
  private dealBack(playerId: string): void {
    const { resting } = this.player(playerId);
    if (resting.size === 0) return;
    resting.clear();
    this.emit({ type: 'dealt', playerId });
  }

  /** Closes the current wait: roll, choice, ack, or the default on timeout (rule 11). */
  private answer(a: Exclude<Action, { type: 'command' }>): void {
    const run = this.top!;
    const w = run.wait!;
    run.wait = null;
    if (w.kind === 'roll') { run.tasks.push({ k: 'roll' }); return; }
    const ev = run.event!;
    let effects: readonly Effect[];
    if (w.kind === 'choice' && run.question) {
      effects = this.answerQuestion(run, w.actor, a.type === 'choose' ? a.option : null);
    } else if (w.kind === 'choice') {
      let option = a.type === 'choose' ? a.option : (ev.default ?? 0);
      let target = a.type === 'choose' ? a.target : undefined;
      if (a.type !== 'choose') {
        // A timeout takes the default; an option with nobody to choose is not offered, so the first one that is (GDD 35 rule 13).
        const offered = (k: number): boolean => { const t = this.optionTargets(k); return this.optionReady(k) && (t === null || t.length > 0); };
        if (!offered(option)) option = ev.options!.findIndex((_, k) => offered(k));
        target = this.optionTargets(option)?.[0];
      }
      this.emit({ type: 'chose', playerId: w.actor, eventId: ev.id, option, target });
      effects = ev.options![option].effects;
      if (ev.cards) this.useCard(ev, w.actor, option);
      run.tasks.push({ ...this.list(w.actor, effects, { kind: 'event', id: ev.id }, 0, null), ...(target !== undefined ? { chosen: target } : {}) });
      return;
    } else {
      effects = ev.effects ?? [];
    }
    run.tasks.push(this.list(w.actor, effects, { kind: 'event', id: ev.id }, 0, null));
  }

  /**
   * A late player (GDD 1 rule 18): on the start tile with the starting attributes, last in the
   * turn order. Not in the round being played: rounds are planned from `racing()` when they
   * start, so its first turn is in the next one.
   */
  private join(setup: PlayerSetup): void {
    const attrs = new Map([...this.pack.attributes.values()].filter(a => (a.entities ?? ['player']).includes('player')).map(a => [a.id, a.initial]));
    const p: PlayerState = {
      id: setup.id, name: setup.name, controller: setup.controller, aiLevel: setup.aiLevel ?? 'normal',
      pos: 0, skip: 0, trapped: null, finishedRank: null, left: false, attrs, resting: new Map(),
    };
    (this.players as PlayerState[]).push(p);
    this.pack.rules.triggers.forEach((rule, i) => {
      if (rule.at !== 'attribute_threshold' || rule.attribute === undefined || !attrs.has(rule.attribute)) return;
      const threshold = rule.at_most !== undefined ? { at_most: rule.at_most } : { at_least: rule.at_least! };
      this.watches.set(`${i}:${p.id}`, new ThresholdWatch(threshold, attrs.get(rule.attribute)!));
    });
    this.emit({ type: 'joined', playerId: p.id, name: p.name, controller: p.controller, attrs: Object.fromEntries(attrs) });
  }

  private command(c: Command): void {
    switch (c.kind) {
      case 'pause': this.paused = true; this.emit({ type: 'paused' }); return;
      case 'resume': this.paused = false; this.emit({ type: 'resumed' }); return;
      case 'time': this.period = c.period; this.emit({ type: 'timeOfDay', minute: c.minute, period: c.period }); return;
      case 'kick': this.pushNow(this.newRun('command', c.playerId, undefined, this.newBatch(), c)); return;
      case 'join': this.join(c.player); return;
      case 'launch': {
        const run = this.newRun('event', c.subject, c.group, this.newBatch());
        this.emit({ type: 'launched', by: 'master', group: c.group, launch: c.launch, subject: c.subject, launched: run.id });
        // The master's "next" has no minimum lead (GDD 10, rule 9).
        if (c.launch === 'now') this.pushNow(run);
        else this.place(run, c.launch, this.top ? 'current' : 'none', false);
        return;
      }
    }
  }

  /**
   * Runs loops until someone must act, the match is paused, or it is over. In pause only
   * a command's loop runs, with its loop_start / loop_end rules (GDD 10, Edge Cases).
   */
  private run(): void {
    for (let guard = 0; guard < 1_000_000; guard++) {
      if (this.over || (this.paused && this.top?.kind !== 'command')) return;
      const top = this.top;
      if (!top) { if (!this.nextLoop()) return; continue; }
      if (!top.started) { this.startLoop(top); continue; }
      if (top.wait) return;
      const task = top.tasks.pop();
      if (task) this.exec(top, task);
      else this.finishLoop(top);
    }
    throw new Error('Director: runaway loop');
  }

  /** Takes the next loop, ends the round, or plans the next round. Returns false when the match ended. */
  private nextLoop(): boolean {
    const next = this.queue.shift();
    this.bonusQueued = 0;
    if (next) { this.stack.push(next); return true; }
    if (this.roundValue > 0 && !this.roundEndDone) {
      // Rule 14: round_end rules, then their "now" loops, then the end check.
      this.roundEndDone = true;
      for (const l of this.evaluate('round_end', { ref: 'none' })) this.insertAt(this.queue, 0, l);
      this.roundPresence();
      return true;
    }
    if (this.checkEnd(true)) return false;
    this.startRound();
    return true;
  }

  /** Rule 4: turns in seat order, the round's head events, the projected loops (D3); then round_start. */
  private startRound(): void {
    this.roundValue++;
    this.roundEndDone = false;
    const planned: Run[] = this.racing().map(p => this.newRun('turn', p.id, undefined, -1));
    const head = this.roundHead.get(this.roundValue) ?? [];
    this.roundHead.delete(this.roundValue);
    planned.unshift(...head);
    const still: Array<{ run: Run; rest: number }> = [];
    for (const p of this.projected) {
      const k = planned.length;
      if (p.rest <= k + 1) this.insertAt(planned, p.rest - 1, p.run);
      else still.push({ run: p.run, rest: p.rest - k });
    }
    this.projected = still;
    this.queue = planned;
    this.emit({ type: 'roundStarted' });
    for (const l of this.evaluate('round_start', { ref: 'first' })) this.insertAt(this.queue, 0, l);
  }

  // ── Loops ────────────────────────────────────────────────────────────────────────

  private startLoop(run: Run): void {
    run.started = true;
    const actor = run.kind === 'command' ? null : run.subject;
    this.emit({ type: 'loopStarted', kind: run.kind, subject: run.subject, group: run.group });
    if (run.kind === 'turn' && !this.isRacing(run.subject)) { this.drop(run, 'actor_gone'); return; }
    if (run.kind === 'event' && run.category !== undefined) {
      if (!this.isRacing(run.subject)) { this.drop(run, run.subject === null ? 'no_subject' : 'actor_gone'); return; }
      if (this.idleQuestion(run.subject!, run.category)) {
        // GDD 34 rule 17d: answered right or wrong, nothing would change; in the own turn the turn ends, as after an answer.
        this.emit({ type: 'questionSkipped', category: run.category, subject: run.subject! });
        const turn = this.turnOf(run.subject!);
        if (turn) turn.rollsLeft = 0;
        this.drop(run, 'idle_question');
        return;
      }
      this.drawQuestion(run);
    } else if (run.kind === 'event') {
      const list = this.pack.events.get(run.group!)!;
      const index = drawIndex(this.rng(), list.length);
      run.event = list[index];
      this.emit({ type: 'eventDrawn', group: run.group!, eventId: run.event.id, index, subject: run.subject });
      if (run.event.target === 'current' && run.actor === undefined && !this.isRacing(run.subject)) {
        this.drop(run, run.subject === null ? 'no_subject' : 'actor_gone');
        return;
      }
    }
    run.tasks.push(run.kind === 'command' ? { k: 'kick', playerId: (run.command as { playerId: string }).playerId } : { k: 'begin' });
    const nows = this.evaluate('loop_start', { ref: 'current', subject: actor, loopKind: run.kind });
    for (const l of [...nows].reverse()) run.tasks.push({ k: 'runLoop', run: l });
  }

  /** A loop's task list is empty: another roll, or the loop's end (rule 14). */
  private finishLoop(run: Run): void {
    if (!run.closing) {
      if (run.kind === 'turn' && run.rollsLeft > 0 && this.isRacing(run.subject) && (this.pack.board.wrap || this.player(run.subject!).pos < this.pack.board.length)) {
        run.wait = { kind: 'roll', actor: run.subject! };
        return;
      }
      run.closing = true;
      for (const p of this.racing()) {
        // GDD 11 rule 1; GDD 34 rule 21: on a board that wraps, finishing is collecting.
        if (this.pack.rules.win.type === 'collect' ? this.completed(p) : (!this.pack.board.wrap && p.pos === this.pack.board.length)) {
          p.finishedRank = ++this.finishedCount;
          p.trapped = null;
          this.emit({ type: 'finished', playerId: p.id, rank: p.finishedRank });
        }
      }
      this.emit({ type: 'loopEnded' });
      if (run.kind === 'turn') this.presence();
      const subject = run.kind === 'turn' || run.kind === 'event' ? run.subject : null;
      const nows = this.evaluate('loop_end', { ref: 'current', subject, loopKind: run.kind });
      for (const l of [...nows].reverse()) run.tasks.push({ k: 'runLoop', run: l });
      if (nows.length > 0) return;
    }
    this.stack.pop();
    this.history.push(run);
    if (this.checkEnd(false)) return;
    this.resumeTop();
  }

  /** The loop under a finished one comes back, or falls when its actor is gone. */
  private resumeTop(): void {
    const back = this.top;
    if (!back || back.closing) return;
    this.emit({ type: 'loopResumed', resumed: back.id });
    if (back.kind === 'turn' && !this.isRacing(back.subject)) {
      this.stack.pop();
      this.emit({ type: 'loopDropped', dropped: back.id, reason: 'actor_gone' });
      this.history.push(back);
      this.resumeTop();
    }
  }

  private drop(run: Run, reason: 'actor_gone' | 'no_subject' | 'idle_question'): void {
    this.emit({ type: 'loopDropped', dropped: run.id, reason });
    this.stack.pop();
    this.history.push(run);
    this.resumeTop();
  }

  /** Pushes a "now" loop over the current one; past `max_chain` nested loops it becomes "next" (Edge Cases). */
  private pushNow(run: Run): void {
    if (this.stack.length > this.pack.rules.max_chain) {
      this.emit({ type: 'launchDemoted', launched: run.id });
      this.insertAt(this.queue, 0, run);
      return;
    }
    const below = this.top;
    if (below && !below.closing && below.started) this.emit({ type: 'loopSuspended', suspended: below.id });
    this.stack.push(run);
  }

  // ── Tasks ────────────────────────────────────────────────────────────────────────

  private exec(run: Run, t: Task): void {
    switch (t.k) {
      case 'begin': return this.begin(run);
      case 'roll': return this.roll(run);
      case 'land': return this.land(run, t);
      case 'list': return this.step(run, t);
      case 'boundary': return this.boundary(run, t);
      case 'step2': {
        // GDD 35 rule 17: a gone tile has lost its type, and the rules that read it.
        const nows = t.source.kind === 'tile' && this.tileStates.get(t.source.index) !== 'gone' ? this.evaluate('tile_landed', { ref: 'current', subject: t.pid, tile: t.source.index }) : [];
        run.tasks.push({ k: 'thresholds' });
        for (const l of [...nows].reverse()) run.tasks.push({ k: 'runLoop', run: l });
        return;
      }
      case 'thresholds': {
        const nows = this.thresholds();
        for (const l of [...nows].reverse()) run.tasks.push({ k: 'runLoop', run: l });
        return;
      }
      case 'allEnd': {
        // Evento `all`: after the last target, one boundary: step 1, then step 2 (rule 8).
        run.tasks.push({ k: 'thresholds' });
        for (const l of [...t.scope.deferredNow].reverse()) run.tasks.push({ k: 'runLoop', run: l });
        for (const e of [...t.scope.deferredEvents].reverse()) run.tasks.push({ k: 'eventEffect', group: e.group, subject: e.subject });
        for (const q of [...t.scope.deferredQuestions].reverse()) run.tasks.push({ k: 'questionEffect', category: q.category, subject: q.subject });
        return;
      }
      case 'runLoop': return this.pushNow(t.run);
      case 'eventEffect': return this.pushNow(this.newRun('event', t.subject, t.group, this.newBatch()));
      case 'questionEffect': {
        const run = this.newRun('event', t.subject, undefined, this.newBatch(), undefined, t.category);
        return this.pushNow(run);
      }
      case 'kick': {
        const p = this.player(t.playerId);
        p.left = true;
        for (const key of [...this.lastFired.keys()]) if (key.endsWith(`|${p.id}`)) this.lastFired.delete(key);
        this.emit({ type: 'kicked', playerId: p.id });
        return;
      }
    }
  }

  /** A turn's or an event's first step (rules 7 and 9). */
  private begin(run: Run): void {
    if (run.kind === 'event') {
      const ev = run.event!;
      if (ev.target === 'all') {
        const targets = this.racing();
        this.emit({ type: 'eventShown', eventId: ev.id, targets: targets.map(p => p.id) });
        const scope: Scope = { deferredEvents: [], deferredQuestions: [], deferredNow: [], held: [] };
        run.tasks.push({ k: 'allEnd', scope });
        for (const p of [...targets].reverse()) run.tasks.push(this.list(p.id, ev.effects ?? [], { kind: 'event', id: ev.id }, 0, scope));
        return;
      }
      if (run.actor !== undefined) {
        // GDD 35 rule 5: an actor's own event plays at once, with the actor as its subject.
        this.emit({ type: 'eventShown', eventId: ev.id, targets: [] });
        run.tasks.push(this.list(`actor:${run.actor}`, ev.effects ?? [], { kind: 'event', id: ev.id }, 0, null));
        return;
      }
      const resting = ev.cards ? this.restingOptions(ev, run.subject!) : [];
      this.emit({ type: 'eventShown', eventId: ev.id, targets: [run.subject!], ...(resting.length ? { resting } : {}) });
      run.wait = { kind: ev.options ? 'choice' : 'ack', actor: run.subject! };
      return;
    }
    const p = this.player(run.subject!);
    if (p.trapped !== null && this.trapEscape(p.trapped)) {
      // A trap with an escape roll: the turn rolls, and the roll decides (roll()).
    } else if (p.trapped !== null) {
      const behind = this.racing().some(q => q !== p && q.trapped === null && q.pos < p.pos);
      if (behind) { this.emit({ type: 'stuck', playerId: p.id, index: p.trapped }); return; }
      p.trapped = null;
      this.emit({ type: 'trapReleased', playerId: p.id, reason: 'unreachable' });
    } else if (p.skip > 0 && !run.bonus) {
      p.skip--;
      this.emit({ type: 'skipped', playerId: p.id, left: p.skip });
      return;
    }
    run.rollsLeft = 1;
  }

  private roll(run: Run): void {
    const p = this.player(run.subject!);
    run.rollsLeft--;
    const { count, faces } = this.pack.rules.dice;
    const dice = Array.from({ length: count }, () => 1 + Math.floor(this.rng() * faces));
    const total = dice.reduce((a, b) => a + b, 0);
    run.lastRoll = total;
    this.emit({ type: 'rolled', playerId: p.id, dice, total });
    if (p.trapped !== null) {
      const index = p.trapped;
      if ((this.trapEscape(index) === 'even') !== (total % 2 === 0)) { this.emit({ type: 'stuck', playerId: p.id, index, total }); return; }
      p.trapped = null;
      this.emit({ type: 'trapEscaped', playerId: p.id, index, total });
    }
    const strike = run.strike;
    run.strike = undefined;
    const steps = strike ? this.playStrike(p, total, strike) : total;
    if (steps === 0) return; // a planted pawn does not land again on its tile (GDD 36 rule 4)
    this.moveBy(p, steps, 'roll');
    run.tasks.push({ k: 'land', pid: p.id, depth: 1, scope: null });
  }

  /**
   * GDD 36, formulas K1–K2: a card's roll hits the target for `ceil(die × hit)`, `fury.times` as
   * hard when the player is furious (then the fury is spent), and returns the steps to walk, `die × steps`.
   */
  private playStrike(p: PlayerState, total: number, strike: { readonly hit: number; readonly steps: number }): number {
    const cards = this.pack.rules.cards!;
    const f = cards.fury;
    const fury = f !== undefined && (p.attrs.get(f.attribute) ?? 0) >= f.at_least;
    const damage = strikeDamage(total, strike.hit, fury ? f.times : 1);
    const steps = total * strike.steps;
    this.emit({ type: 'strike', playerId: p.id, total, damage, steps, fury });
    const attrs = this.actorAttrs.get(cards.target.actor);
    const def = this.pack.attributes.get(cards.target.attribute);
    if (attrs && def && damage > 0) {
      const c = applyDelta(attrs.get(def.id) ?? def.initial, -damage, { min: def.min, max: def.max });
      attrs.set(def.id, c.value);
      this.emit({ type: 'attribute', entity: `actor:${cards.target.actor}`, attribute: def.id, ...c, cause: 'strike' });
    }
    if (fury) {
      const rage = this.pack.attributes.get(f.attribute)!;
      const c = applySet(p.attrs.get(rage.id) ?? rage.initial, f.set, { min: rage.min, max: rage.max });
      p.attrs.set(rage.id, c.value);
      this.emit({ type: 'attribute', entity: p.id, attribute: rage.id, ...c, cause: 'fury' });
    }
    return steps;
  }

  /** The escape roll of the trap on tile `index` (GDD 2, `trap.escape`), or undefined when only another player frees it. */
  private trapEscape(index: number): 'even' | 'odd' | undefined {
    for (const e of this.tileEffects(index)) if (e.type === 'trap') return e.escape;
    return undefined;
  }

  /** D4: a landing fires its tile unless the chain is past `max_chain`. */
  private land(run: Run, t: Extract<Task, { k: 'land' }>): void {
    const p = this.player(t.pid);
    if (t.depth > this.pack.rules.max_chain) { this.emit({ type: 'chainStopped', playerId: p.id }); return; }
    const tile = this.pack.board.tiles.get(p.pos);
    this.emit({ type: 'landed', playerId: p.id, index: p.pos, tileType: tile?.type ?? null });
    // GDD 35 rule 18c: a tile at risk gives way under whoever stops on it.
    if (this.pack.rules.flood?.collapse_on_landing && this.tileStates.get(p.pos) === 'at_risk') {
      this.tileStates.set(p.pos, 'gone');
      this.emit({ type: 'tileState', tile: p.pos, state: 'gone' });
    }
    run.tasks.push(this.list(p.id, this.tileEffects(p.pos), { kind: 'tile', index: p.pos }, t.depth, t.scope));
  }

  /** A tile's effects; a gone tile has the Ruleset's `gone_effects` instead (GDD 35 rule 17). */
  private tileEffects(index: number): readonly Effect[] {
    if (this.tileStates.get(index) === 'gone') return this.pack.rules.flood?.gone_effects ?? [];
    return this.pack.board.tiles.get(index)?.effects ?? [];
  }

  private list(pid: string, effects: readonly Effect[], source: Source, depth: number, scope: Scope | null): Extract<Task, { k: 'list' }> {
    return { k: 'list', pid, effects, i: 0, source, depth, scope, events: [], questions: [] };
  }

  /** Rule 8: one effect at a time, each to the end (a move lands before the next effect). */
  private step(run: Run, t: Extract<Task, { k: 'list' }>): void {
    if (t.i >= t.effects.length) {
      run.tasks.push({ k: 'boundary', pid: t.pid, source: t.source, events: t.events, questions: t.questions, scope: t.scope, ...(t.sub ? { sub: true } : {}) });
      return;
    }
    const e = t.effects[t.i];
    run.tasks.push({ ...t, i: t.i + 1 });
    const cause = t.source.kind === 'tile' ? `tile:${t.source.index}` : `event:${t.source.id}`;
    // GDD 35: the tiles' state, and an actor's own attributes, have no player subject.
    if (e.type === 'flood' || e.type === 'drain') { this.changeTiles(e, t.pid); return; }
    if (e.type === 'attribute' && e.actor !== undefined) {
      const def = this.pack.attributes.get(e.attribute)!;
      const attrs = this.actorAttrs.get(e.actor);
      if (!attrs) return;
      const old = attrs.get(e.attribute) ?? def.initial;
      const c = e.set !== undefined ? applySet(old, e.set, def) : applyDelta(old, e.delta ?? randomDelta(e.min!, e.max!, this.rng()), def);
      attrs.set(e.attribute, c.value);
      this.emit({ type: 'attribute', entity: `actor:${e.actor}`, attribute: e.attribute, ...c, cause });
      return;
    }
    const who = 'who' in e ? e.who ?? 'self' : 'self';
    if (who !== 'self') {
      // GDD 35 rule 13: the effect, without its `who`, in a list of its own for each player it names, in order.
      const one = { ...e, who: undefined, among: undefined } as Effect;
      const targets = this.targets(who, t.pid, t.chosen);
      if (targets.length === 0) return;
      for (const pid of [...targets].reverse()) run.tasks.push({ ...this.list(pid, [one], t.source, t.depth, t.scope), sub: true });
      return;
    }
    const p = this.players.find(q => q.id === t.pid);
    if (!p) return; // an actor's own event: a player effect needs a `who`
    const landNext = (): void => { run.tasks.push({ k: 'land', pid: p.id, depth: t.depth + 1, scope: t.scope }); };
    // A move a trap holds back; in an `all` event's own list it waits for a release in that event.
    const held = (effect: Effect): boolean => {
      if (!this.holdsInTrap(p)) return false;
      if (t.scope && t.source.kind === 'event') t.scope.held.push({ pid: p.id, effect, source: t.source, depth: t.depth });
      return true;
    };
    switch (e.type) {
      case 'attribute': {
        const def = this.pack.attributes.get(e.attribute)!;
        const old = p.attrs.get(e.attribute) ?? def.initial;
        const bounds = { min: def.min, max: def.max };
        const c = e.set !== undefined ? applySet(old, e.set, bounds)
          : applyDelta(old, e.delta ?? randomDelta(e.min!, e.max!, this.rng()), bounds);
        p.attrs.set(e.attribute, c.value);
        this.emit({ type: 'attribute', entity: p.id, attribute: e.attribute, ...c, cause });
        return;
      }
      case 'move': {
        const by = e.by ?? (e.min! + Math.floor(this.rng() * (e.max! - e.min! + 1)));
        if (held({ type: 'move', by })) return; // the drawn number, not a new draw
        this.moveBy(p, by, cause);
        return landNext();
      }
      case 'move_to':
        if (held(e)) return;
        this.placePawn(p, e.to, cause);
        return landNext();
      case 'move_again': {
        // In a turn: the turn's roll. Outside one (a director move onto a goose): the walk that brought the pawn here.
        const turn = this.turnOf(p.id);
        const steps = turn ? turn.lastRoll : this.lastSteps.get(p.id) ?? 0;
        if (steps === 0 || held(e)) return;
        this.moveBy(p, steps, cause);
        return landNext();
      }
      case 'skip':
        p.skip += e.turns;
        this.emit({ type: 'skipNext', playerId: p.id, turns: e.turns });
        return;
      case 'trap':
        for (const q of this.players) {
          if (q !== p && q.trapped === p.pos) {
            q.trapped = null;
            this.emit({ type: 'released', playerId: q.id, by: p.id });
            this.playHeld(run, t.scope, q.id);
          }
        }
        p.trapped = p.pos;
        this.emit({ type: 'trapped', playerId: p.id, index: p.pos });
        return;
      case 'release':
        if (p.trapped === null) return;
        p.trapped = null;
        this.emit({ type: 'trapReleased', playerId: p.id, reason: 'effect' });
        return;
      case 'reroll': {
        const turn = this.turnOf(p.id);
        if (turn) turn.rollsLeft++;
        else {
          // Outside the player's own turn (a director move onto "tira ancora"): an extra turn right after
          // the current loop, after any extra turn already put there (user decision 2026-12-06, cross-review S2-2).
          const extra = this.newRun('turn', p.id, undefined, -1);
          extra.bonus = true;
          this.queue.splice(this.bonusQueued++, 0, extra);
        }
        this.emit({ type: 'reroll', playerId: p.id });
        return;
      }
      case 'strike': {
        // GDD 36 rule 4: it waits for this turn's roll; outside the player's own turn there is none.
        const turn = this.turnOf(p.id);
        if (turn) turn.strike = { hit: e.hit, steps: e.steps };
        return;
      }
      case 'deal':
        this.dealBack(p.id);
        return;
      case 'event':
        t.events.push(e.group);
        return;
      case 'question':
        // GDD 34 rule 8: asked at the list's end, like an event, and only to a player in the race.
        t.questions.push(e.category);
        return;
    }
  }

  /** Rule 8, the end-of-list boundary: step 1 (the list's events), step 2 (tile rules, thresholds). */
  private boundary(run: Run, t: Extract<Task, { k: 'boundary' }>): void {
    if (t.scope) {
      // Inside an `all` event: set aside what would play "now"; tile rules still fire on arrival.
      for (const g of t.events) t.scope.deferredEvents.push({ group: g, subject: t.pid });
      for (const c of t.questions) t.scope.deferredQuestions.push({ category: c, subject: t.pid });
      if (t.source.kind === 'tile' && !t.sub && this.tileStates.get(t.source.index) !== 'gone') t.scope.deferredNow.push(...this.evaluate('tile_landed', { ref: 'current', subject: t.pid, tile: t.source.index }));
      return;
    }
    run.tasks.push(t.sub ? { k: 'thresholds' } : { k: 'step2', pid: t.pid, source: t.source });
    for (const g of [...t.events].reverse()) run.tasks.push({ k: 'eventEffect', group: g, subject: t.pid });
    for (const c of [...t.questions].reverse()) run.tasks.push({ k: 'questionEffect', category: c, subject: t.pid });
  }

  /** The turn loop of a player on the stack (for `reroll` and `move_again` inside an event). */
  private turnOf(pid: string): Run | undefined {
    for (let i = this.stack.length - 1; i >= 0; i--) if (this.stack[i].kind === 'turn' && this.stack[i].subject === pid) return this.stack[i];
    return undefined;
  }

  // ── Trigger rules (GDD 10) ───────────────────────────────────────────────────────

  /**
   * Evaluates the rules of one point in pack order and launches what fires. Returns
   * the loops to play "now", in launch order; the others are already placed.
   */
  private evaluate(at: TriggerPoint, ctx: { ref: Ref; subject?: string | null; tile?: number; loopKind?: LoopKind }): Run[] {
    const batch = this.newBatch();
    const nows: Run[] = [];
    this.pack.rules.triggers.forEach(rule => {
      if (rule.at !== at || at === 'attribute_threshold') return;
      let subjects: Array<string | null> = [ctx.subject ?? null];
      if (at === 'match_start' || at === 'round_start' || at === 'round_end') {
        const fe = rule.for_each ?? 'none';
        subjects = fe === 'none' ? [null] : this.racing().map(p => p.id);
        if (fe === 'random' && subjects.length > 0 && this.fixedConditions(rule, null, ctx)) subjects = [subjects[Math.floor(this.rng() * subjects.length)]];
        else if (fe === 'random') subjects = [];
      }
      for (const s of subjects) {
        const run = this.fire(rule, s, ctx, batch, rule.for_each === 'random');
        if (run) nows.push(run);
      }
    });
    return nows;
  }

  /**
   * The actors' presence (GDD 35 rules 2–4; GDD 10 rule 11 before): at the end of a turn loop, each
   * actor counted per player loop whose `every` divides the loops so far draws a chance inside its
   * window; on a hit, an event of its group right after the next loop, so the timeline shows it one
   * loop ahead. Actors draw in list order, each on its own.
   */
  private presence(): void {
    const actors = this.pack.rules.actors;
    if (!actors || actors.length === 0) return;
    const loops = ++this.playerLoops;
    let placed = 0;
    for (const a of actors) {
      const p = a.presence;
      if (p && (p.per ?? 'player_loop') === 'player_loop' && loops % p.every === 0 && this.roundValue >= (a.from_round ?? 1)) placed += this.actorDraw(a, p, placed);
    }
  }

  /** GDD 35 rule 3: at `round_end`, the actors counted per round whose `every` divides the round. */
  private roundPresence(): void {
    let placed = 0;
    for (const a of this.pack.rules.actors ?? []) {
      const p = a.presence;
      if (p && p.per === 'round' && this.roundValue % p.every === 0 && this.roundValue >= (a.from_round ?? 1)) placed += this.actorDraw(a, p, placed);
    }
  }

  /**
   * One actor's draw: the presence (a whole percent: the log hashes integers only), then the chance.
   * `placed` events of earlier actors at this point already wait after the next loop: this one goes
   * after them (rule 4). Returns 1 when it planned an event.
   */
  private actorDraw(a: Actor, p: ActorPresence, placed: number): number {
    const { min, max } = p.chance;
    const presence = min + Math.floor(this.rng() * (max - min + 1));
    const fired = this.rng() * 100 < presence;
    let launched: number | null = null;
    if (fired) {
      const run = this.newRun('event', null, a.group, this.newBatch());
      run.actor = a.id;
      launched = run.id;
      if (this.queue.length > 0) this.queue.splice(1 + placed, 0, run);
      else this.projected.push({ run, rest: 2 + placed });
    }
    this.emit({ type: 'actorPresence', actor: a.id, presence, fired, launched });
    return fired ? 1 : 0;
  }

  /** The `attribute_threshold` point at an end-of-list boundary (GDD 4, F4; rule 8 step 2). */
  private thresholds(): Run[] {
    const batch = this.newBatch();
    const nows: Run[] = [];
    this.pack.rules.triggers.forEach((rule, i) => {
      if (rule.at !== 'attribute_threshold') return;
      for (const [entity, attrs] of this.entities()) {
        const w = this.watches.get(`${i}:${entity}`);
        const player = entity !== DIRECTOR_ENTITY && !entity.startsWith('actor:');
        if (!w || (player && !this.isRacing(entity))) continue;
        // Arriving wins: a pawn on the finish has arrived at this loop's end, no threshold sends it back (user, cross-review S2-3).
        if (player && !this.pack.board.wrap && this.player(entity).pos === this.pack.board.length) continue;
        if (!w.evaluate(attrs.get(rule.attribute!)!)) continue;
        const run = this.fire(rule, entity, { ref: 'current' }, batch, false);
        if (run) nows.push(run);
      }
    });
    return nows;
  }

  private fixedConditions(rule: TriggerRule, subject: string | null, ctx: { tile?: number; loopKind?: LoopKind }): boolean {
    if (rule.round && !roundMatch(this.roundValue, rule.round)) return false;
    if (rule.at === 'tile_landed') {
      if (rule.tiles && !rule.tiles.includes(ctx.tile!)) return false;
      if (rule.tile_types && !rule.tile_types.includes(this.pack.board.tiles.get(ctx.tile!)?.type ?? '')) return false;
    }
    if ((rule.at === 'loop_start' || rule.at === 'loop_end') && (rule.loop ?? 'turn') !== ctx.loopKind) return false;
    if (rule.subject && rule.subject !== 'any') {
      // GDD 35 rule 20: only a subject in the race, free or trapped.
      const p = subject === null ? undefined : this.players.find(q => q.id === subject);
      if (!p || !this.isRacing(p.id) || (rule.subject === 'trapped') !== (p.trapped !== null)) return false;
    }
    if (rule.time_of_day && (this.period === undefined || !rule.time_of_day.includes(this.period))) return false;
    if (rule.cooldown_rounds !== undefined) {
      const last = this.lastFired.get(cooldownKey(rule, subject));
      if (last !== undefined && this.roundValue < last + rule.cooldown_rounds) return false; // T3
    }
    return true;
  }

  /** T1: fixed conditions, then chance; on fire, logs `triggerFired` and launches. */
  private fire(rule: TriggerRule, subject: string | null, ctx: { ref: Ref; tile?: number; loopKind?: LoopKind }, batch: number, fixedChecked: boolean): Run | null {
    if (!fixedChecked && !this.fixedConditions(rule, subject, ctx)) return null;
    const chance = rule.chance ?? 1;
    if (chance === 0 || (chance < 1 && !(this.rng() < chance))) return null;
    if (rule.cooldown_rounds !== undefined) this.lastFired.set(cooldownKey(rule, subject), this.roundValue);
    const launch = rule.launch ?? 'next';
    const run = this.newRun('event', subject, rule.group, batch);
    this.emit({ type: 'triggerFired', rule: rule.id, at: rule.at, subject, group: rule.group, launch, launched: run.id });
    // "now": the caller plays it (suspending, or at loop_end before the end check) or puts it at the head.
    if (launch === 'now') return run;
    this.place(run, launch, ctx.ref, true);
    return null;
  }

  /** Rule 6 and D3: where a non-"now" launch enters. `lead` applies T4 (pack rules only). */
  private place(run: Run, launch: Exclude<Launch, 'now'>, ref: Ref, lead: boolean): void {
    if (typeof launch === 'object' && 'round' in launch) { this.headOfRound(Math.max(launch.round, this.roundValue + 1), run, false); return; }
    if (typeof launch === 'object' && 'in_rounds' in launch) { this.headOfRound(this.roundValue + launch.in_rounds, run, false); return; }
    let n = launch === 'next' ? 1 : launch.in_loops;
    const g = this.racing().length;
    if (lead && g > 0) n = Math.min(99, Math.max(n, (this.pack.rules.min_lead_loops ?? 1) * g)); // T4
    if (ref === 'first' && this.queue.length === 0) ref = 'none';
    if (ref === 'none') { this.projected.push({ run, rest: n }); return; }
    const offset = ref === 'first' ? 1 : 0;
    const planned = this.queue.length - offset;
    if (n <= planned + 1) this.insertAt(this.queue, n - 1 + offset, run);
    else this.projected.push({ run, rest: n - planned });
  }

  private headOfRound(round: number, run: Run, front: boolean): void {
    const list = this.roundHead.get(round) ?? [];
    if (front) this.insertAt(list, 0, run); else list.push(run);
    this.roundHead.set(round, list);
  }

  /** Rule 6, parity: launches of the same point keep their order; a later launch goes before. */
  private insertAt(list: Run[], index: number, run: Run): void {
    let i = Math.min(index, list.length);
    while (i < list.length && list[i].batch === run.batch && run.batch >= 0) i++;
    list.splice(i, 0, run);
  }

  // ── The end (rule 14) ────────────────────────────────────────────────────────────

  /** At `loop_end` only arrivals and `empty` end the match; `max_rounds` only before planning a round. */
  private checkEnd(beforeRound: boolean): boolean {
    const win = this.pack.rules.win;
    if (win.type === 'defeat') {
      // GDD 36 rule 1: the enemy down wins, also on the very roll that arrives; anybody arrived loses.
      if ((this.actorAttrs.get(win.actor)?.get(win.attribute) ?? Infinity) <= win.at_most) return this.endMatch('win');
      if (this.finishedCount > 0) return this.endMatch('lost');
      if (this.racing().length === 0) return this.endMatch('empty');
      const last = this.pack.rules.max_rounds;
      return beforeRound && last !== null && this.roundValue >= last ? this.endMatch('rounds') : false;
    }
    if (win.type === 'team') {
      // GDD 35 rules 22–25: everyone (or one) arrived wins; the losing attribute, or the last round, loses.
      const needed = win.need === 'one' ? 1 : Math.max(1, this.players.filter(p => !p.left || p.finishedRank !== null).length);
      if (this.finishedCount >= needed) return this.endMatch('win');
      if (win.lose && (this.actorAttrs.get(win.lose.actor)?.get(win.lose.attribute) ?? -Infinity) >= win.lose.at_least) return this.endMatch('lost');
      if (this.racing().length === 0) return this.endMatch(this.finishedCount > 0 ? 'win' : 'empty');
      const last = this.pack.rules.max_rounds;
      if (beforeRound && last !== null && this.roundValue >= last) return this.endMatch('rounds');
      return false;
    }
    const needed = win.type === 'percent' ? Math.max(1, Math.ceil(win.value * this.players.length)) : 1;
    if (this.finishedCount >= needed) return this.endMatch('win');
    if (this.racing().length === 0) return this.endMatch(this.finishedCount === 0 ? 'empty' : 'allFinished');
    const max = this.pack.rules.max_rounds;
    if (beforeRound && max !== null && this.roundValue >= max) return this.endMatch('rounds');
    return false;
  }

  /**
   * GDD 11 rule 9: who left goes last, then arrival order, then position; seat order
   * breaks the rest. Attributes never rank (decision 2026-12-05: money is a means).
   */
  private endMatch(reason: EndReason): true {
    // GDD 34 rule 24: in a match of tokens they rank, then laps, before the tile.
    const collect = this.pack.rules.win.type === 'collect';
    const laps = (p: PlayerState): number => (this.pack.lapsAttribute ? p.attrs.get(this.pack.lapsAttribute) ?? 0 : 0);
    this.rankingValue = [...this.players].sort((a, b) =>
      Number(a.left) - Number(b.left)
      || (a.finishedRank ?? Infinity) - (b.finishedRank ?? Infinity)
      || (collect ? this.tokens(b.id) - this.tokens(a.id) || laps(b) - laps(a) : 0)
      || b.pos - a.pos).map(p => p.id);
    const dropped = [
      ...this.stack, ...this.queue, ...[...this.roundHead.values()].flat(), ...this.projected.map(p => p.run),
    ].map(r => r.id).sort((a, b) => a - b);
    this.over = true;
    if (this.team) this.emit({ type: 'teamResult', won: reason === 'win' });
    this.emit({ type: 'matchOver', reason, ranking: this.rankingValue, dropped });
    return true;
  }

  // ── Questions (GDD 34) ───────────────────────────────────────────────────────────

  /** Rules 11–12: the top of the category's deck (shuffled again when it ran out), its answers shuffled; the next one given in a challenge (GDD 33 rule 2). */
  private drawQuestion(run: Run): void {
    const cat = this.pack.categories.find(c => c.id === run.category)!;
    const list = this.pack.questions.get(cat.id)!;
    if (this.given) {
      const next = this.given[this.asked++];
      const q = next && list.find(x => x.id === next.id);
      if (!q || !isOrder(next.order, q.answers.length)) throw new Error(`Director: question ${this.asked} of the list is not one of category ${cat.id}`);
      this.ask(run, cat, q, next.order);
      return;
    }
    const deck = this.decks.get(cat.id)!;
    if (deck.next >= deck.order.length) {
      deck.order = shuffled(list.length, this.rng);
      deck.next = 0;
      this.emit({ type: 'deckReshuffled', category: cat.id });
    }
    const q = list[deck.order[deck.next++]];
    this.ask(run, cat, q, shuffled(q.answers.length, this.rng));
  }

  /** Puts a question on the loop's card, its answers in `order`. */
  private ask(run: Run, cat: Category, q: Question, order: readonly number[]): void {
    run.question = { q, order, held: this.heldStakes(run.subject, cat) };
    run.event = {
      id: q.id, title: cat.name, text: q.text, target: 'current',
      options: order.map(i => ({ label: q.answers[i], effects: [] })),
    };
    this.emit({ type: 'questionDrawn', category: cat.id, questionId: q.id, order: [...order], subject: run.subject });
  }

  /**
   * Rules 13–17 and 22: the answer, right or wrong (a timeout is wrong); a right one gives the
   * category's token when missing. On a token already held, a right answer may roll again
   * (`held_token_rerolls` a turn, rule 17b) and a wrong one may lose it (`held_token_lost_on_wrong`,
   * rule 15b). In the player's own turn the turn ends, unless a right answer rolls again.
   * Returns the effects to apply.
   */
  private answerQuestion(run: Run, pid: string, option: number | null): readonly Effect[] {
    const { q, order } = run.question!;
    const correct = option !== null && order[option] === 0;
    this.emit({ type: 'answered', playerId: pid, questionId: q.id, index: option, correct });
    const p = this.player(pid);
    const cat = this.pack.categories.find(c => c.id === run.category)!;
    const rules = this.pack.rules;
    const held = (p.attrs.get(cat.attribute) ?? 0) >= 1;
    const complete = this.tokens(pid) === this.pack.categories.length;
    if (correct && complete && rules.final_question) this.finalists.add(pid);
    const turn = this.turnOf(pid);
    if (turn) {
      turn.rollsLeft = 0;
      const heldReroll = held && (turn.heldRerolls ?? 0) < (rules.held_token_rerolls ?? 0);
      if (correct && (rules.correct_answer_rolls_again || heldReroll)) {
        if (!rules.correct_answer_rolls_again) turn.heldRerolls = (turn.heldRerolls ?? 0) + 1;
        turn.rollsLeft = 1;
        this.emit({ type: 'reroll', playerId: pid });
      }
    }
    if (correct && !held) return [{ type: 'attribute', attribute: cat.attribute, set: 1 }];
    if (!correct && held && rules.held_token_lost_on_wrong) return [{ type: 'attribute', attribute: cat.attribute, set: 0 }];
    return [];
  }

  /** Rules 15b and 17b: what a question on a token the subject already holds puts at stake; null when not held. */
  private heldStakes(pid: string | null, cat: { readonly attribute: string }): HeldStakes | null {
    if (pid === null || (this.player(pid).attrs.get(cat.attribute) ?? 0) < 1) return null;
    const rules = this.pack.rules;
    const turn = this.turnOf(pid);
    const reroll = turn !== undefined && (rules.correct_answer_rolls_again === true || (turn.heldRerolls ?? 0) < (rules.held_token_rerolls ?? 0));
    return { reroll, lose: rules.held_token_lost_on_wrong === true };
  }

  /**
   * Rule 17d: with `skip_idle_questions`, a question on a held token that could neither roll
   * again nor lose it, and is not the final question, changes nothing: it is not asked.
   */
  private idleQuestion(pid: string, category: string): boolean {
    const rules = this.pack.rules;
    if (!rules.skip_idle_questions) return false;
    const stakes = this.heldStakes(pid, this.pack.categories.find(c => c.id === category)!);
    if (!stakes || stakes.reroll || stakes.lose) return false;
    return !(rules.final_question && this.tokens(pid) === this.pack.categories.length);
  }

  /** Rule 21: holds every token (and, with `final_question`, answered right after that). */
  private completed(p: PlayerState): boolean {
    if (this.pack.categories.length === 0 || this.tokens(p.id) < this.pack.categories.length) return false;
    return !this.pack.rules.final_question || this.finalists.has(p.id);
  }

  // ── Targets and tiles (GDD 35) ───────────────────────────────────────────────────

  /**
   * Rule 13: the players a `who` names, in seat order. `others` and `all` are the players in the
   * race; `leader` the one furthest on (the first seat on a tie); `last` the free one furthest back
   * (the last seat on a tie); `chosen` the player chosen with the option, while in the race.
   */
  private targets(who: Exclude<NonNullable<Extract<Effect, { type: 'move' }>['who']>, 'self'>, subject: string, chosen: string | undefined): string[] {
    const racing = this.racing();
    switch (who) {
      case 'chosen': return chosen !== undefined && this.isRacing(chosen) ? [chosen] : [];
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

  /**
   * Rules 15–16: `flood` takes `count` tiles one step down (healthy → at risk → gone), `drain` takes
   * `count` tiles at risk back to healthy. Never the start or the finish. `where` picks among the
   * tiles it may change: at random (the director's generator, tiles in number order), the `ahead_span`
   * tiles ahead of the leader, or the nearest to the subject (forward first on a tie, no draw).
   */
  private changeTiles(e: Extract<Effect, { type: 'flood' | 'drain' }>, subject: string): void {
    const flood = this.pack.rules.flood;
    let count: number;
    if (e.type === 'flood' && e.count === 'level') {
      const lv = flood?.level;
      const value = lv ? this.actorAttrs.get(lv.actor)?.get(lv.attribute) ?? 1 : 1;
      const table = flood?.per_level ?? [1];
      count = table[Math.min(table.length, Math.max(1, value)) - 1];
    } else count = e.count as number;
    const length = this.pack.board.length;
    const may = (i: number): boolean => e.type === 'flood' ? this.tileStates.get(i) !== 'gone' : this.tileStates.get(i) === 'at_risk';
    let pool = Array.from({ length: Math.max(0, length - 1) }, (_, k) => k + 1).filter(may);
    const where = e.where ?? 'random';
    const chosen: number[] = [];
    if (where === 'near_subject') {
      const from = this.players.find(p => p.id === subject)?.pos ?? 0;
      pool.sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || b - a);
      chosen.push(...pool.slice(0, count));
    } else {
      if (where === 'ahead') {
        const lead = Math.max(0, ...this.racing().map(p => p.pos));
        const span = flood?.ahead_span ?? 8;
        pool = pool.filter(i => i > lead && i <= lead + span);
      }
      for (let k = 0; k < count && pool.length > 0; k++) chosen.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
    }
    for (const i of chosen.sort((a, b) => a - b)) {
      const now = this.tileStates.get(i);
      const next: TileState | 'ok' = e.type === 'drain' ? 'ok' : now === 'at_risk' ? 'gone' : 'at_risk';
      if (next === 'ok') this.tileStates.delete(i); else this.tileStates.set(i, next);
      this.emit({ type: 'tileState', tile: i, state: next });
    }
  }

  /** GDD 35 rule 10: an actor's attribute now; undefined if the actor has none of that name. */
  actorAttribute(actor: string, attribute: string): number | undefined {
    return this.actorAttrs.get(actor)?.get(attribute);
  }

  /** Rule 14: the state of tile `index` (`ok` when healthy). */
  tileState(index: number): TileState | 'ok' {
    return this.tileStates.get(index) ?? 'ok';
  }

  /** Rule 14: every tile that is not healthy, in tile order. */
  get unhealthyTiles(): ReadonlyArray<readonly [number, TileState]> {
    return [...this.tileStates].sort((a, b) => a[0] - b[0]);
  }

  /** Rules 23–24: what the team needs, everyone or one arrived; null in a match that is not a team's. */
  get teamNeed(): 'all' | 'one' | null {
    const w = this.pack.rules.win;
    return w.type === 'team' ? w.need : null;
  }

  /** Rule 10: the match is played as one team (`win.type: "team"`, or GDD 36's `defeat`). */
  get team(): boolean {
    return isTeamWin(this.pack.rules.win);
  }

  /** GDD 36 rule 1: the enemy the team must bring down, and how much of it is left; null in another match. */
  get enemy(): { readonly actor: string; readonly attribute: string; readonly left: number } | null {
    const w = this.pack.rules.win;
    if (w.type !== 'defeat') return null;
    return { actor: w.actor, attribute: w.attribute, left: Math.max(0, (this.actorAttrs.get(w.actor)?.get(w.attribute) ?? 0) - w.at_most) };
  }

  /** GDD 36 rule 7: the times a strike of this player hits now: `fury.times` when furious, else 1. */
  furyOf(playerId: string): number {
    const f = this.pack.rules.cards?.fury;
    return f && (this.player(playerId).attrs.get(f.attribute) ?? 0) >= f.at_least ? f.times : 1;
  }

  /** Rule 25: the team's result once the match is over; null before, or in a match that is not a team's. */
  get teamWon(): boolean | null {
    const e = this.log.findLast(x => x.type === 'teamResult');
    return e && e.type === 'teamResult' ? e.won : null;
  }

  // ── Small helpers ────────────────────────────────────────────────────────────────

  private get top(): Run | undefined { return this.stack[this.stack.length - 1]; }

  private isRacing(id: string | null): boolean {
    if (id === null) return false;
    const p = this.players.find(q => q.id === id);
    return !!p && p.finishedRank === null && !p.left;
  }

  private entities(): Array<[string, Map<string, number>]> {
    return [...this.players.map(p => [p.id, p.attrs] as [string, Map<string, number>]), [DIRECTOR_ENTITY, this.directorAttrs],
      ...[...this.actorAttrs].map(([id, attrs]) => [`actor:${id}`, attrs] as [string, Map<string, number>])];
  }

  private newBatch(): number { return this.nextBatch++; }

  private newRun(kind: LoopKind, subject: string | null, group: string | undefined, batch: number, command?: Command, category?: string): Run {
    return {
      id: this.nextId++, kind, round: this.roundValue, subject, group, batch, command,
      tasks: [], wait: null, started: false, closing: false, rollsLeft: 0, lastRoll: 0,
      ...(category !== undefined ? { category } : {}),
    };
  }

  /**
   * A trapped pawn stays in its trap: a move from an effect does not pull it out
   * (bug of 2026-12-06: a director "everyone back 2" freed a player from the well).
   */
  private holdsInTrap(p: PlayerState): boolean {
    if (p.trapped === null) return false;
    this.emit({ type: 'stuck', playerId: p.id, index: p.trapped });
    return true;
  }

  /** A target freed inside an `all` event: the moves the trap held back from it play now (S2-1). */
  private playHeld(run: Run, scope: Scope | null, pid: string): void {
    if (!scope) return;
    const mine = scope.held.filter(h => h.pid === pid);
    if (mine.length === 0) return;
    scope.held = scope.held.filter(h => h.pid !== pid);
    for (const h of [...mine].reverse()) run.tasks.push(this.list(pid, [h.effect], h.source, h.depth, scope));
  }

  private moveBy(p: PlayerState, steps: number, cause: string): void {
    const from = p.pos;
    // GDD 35 rule 18b: a gone tile takes `cross_cost` steps to cross.
    const cross = this.pack.rules.flood?.cross_cost ?? 1;
    const cost = cross > 1 ? (i: number): number => (this.tileStates.get(i) === 'gone' ? cross : 1) : undefined;
    const w = walk(this.pack.board.length, this.pack.rules.exact_finish, from, steps, this.pack.board.wrap, cost);
    p.pos = w.to;
    this.lastSteps.set(p.id, steps);
    p.trapped = null;
    this.emit({ type: 'moved', playerId: p.id, from, to: w.to, path: w.path, bounced: w.bounced, cause });
    if (w.laps > 0) {
      // GDD 34 rules 2 and 4: each lap is a +1 of the Mode's laps attribute, with its bounds and thresholds.
      this.emit({ type: 'lapped', playerId: p.id, laps: w.laps });
      const id = this.pack.lapsAttribute;
      const def = id ? this.pack.attributes.get(id) : undefined;
      if (id && def) {
        const c = applyDelta(p.attrs.get(id) ?? def.initial, w.laps, { min: def.min, max: def.max });
        p.attrs.set(id, c.value);
        this.emit({ type: 'attribute', entity: p.id, attribute: id, ...c, cause: 'lap' });
      }
    }
  }

  private placePawn(p: PlayerState, to: number, cause: string): void {
    const from = p.pos;
    p.pos = to;
    this.lastSteps.set(p.id, 0);
    p.trapped = null;
    this.emit({ type: 'moved', playerId: p.id, from, to, path: [to], bounced: false, cause });
  }

  /** Appends a sealed, frozen entry: h(N) = fnv64(h(N−1) + canonical(entry without h)). */
  private emit(body: LogBody): void {
    // One object per entry (ADR-0001's replay budget): built, hashed, then sealed with h last.
    const entry: Record<string, unknown> = { matchId: this.matchId, seq: this.log.length, round: this.roundValue, loopId: this.top?.id ?? null };
    for (const k of Object.keys(body)) {
      const x = (body as Record<string, unknown>)[k];
      if (x !== undefined) entry[k] = frozenCopy(x);
    }
    this.chain = chainHash(this.chain, entry);
    entry.h = this.chain;
    this.log.push(Object.freeze(entry) as unknown as GameEvent);
  }
}

/** GDD 36, K1: what a card's roll takes from the enemy: `ceil(die × hit) × times`. */
export function strikeDamage(total: number, hit: number, times: number): number {
  return Math.ceil(total * hit) * times;
}

/** GDD 36 rule 5: a card of a hand, by its event and its place in it. */
function cardKey(eventId: string, option: number): string {
  return `${eventId}:${option}`;
}

/** GDD 34, Q1: the indices 0…n−1 shuffled by Fisher–Yates from the last one down, n−1 draws. */
export function shuffled(n: number, rng: Rng): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** True when `order` names each of 0…n−1 once: a question's answers in some order. */
export function isOrder(order: readonly number[], n: number): boolean {
  return order.length === n && new Set(order).size === n && order.every(i => Number.isInteger(i) && i >= 0 && i < n);
}

/** ADR-0001: the next link of the chain. */
function chainHash(prev: string, entryWithoutH: object): string {
  return hashCanonical(new Fnv64().text(prev), entryWithoutH).hex;
}

/**
 * A frozen plain-data copy, so a frozen log never freezes the caller's objects: what a
 * JSON round trip gives (undefined keys dropped, undefined in an array as null), in one pass.
 */
function frozenCopy<T>(v: T): T {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return Object.freeze(v.map(x => (x === undefined ? null : frozenCopy(x)))) as T;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v)) {
    const x = (v as Record<string, unknown>)[k];
    if (x !== undefined) out[k] = frozenCopy(x);
  }
  return Object.freeze(out) as T;
}


/** h(−1): the chain starts from seed, pack, config and, when there is one, the setup code (ADR-0001, ADR-0004). */
function chainStart(seed: number, packHash: string, config: MatchConfig, setup: string | null): string {
  return fnv64(canonical(setup === null ? { seed, pack: packHash, config } : { seed, pack: packHash, config, setup }));
}

/**
 * Plays a record again from zero (ADR-0001). Throws when the pack is not the
 * recorded one, the files of its Setup changed (ADR-0004), or a recorded action is
 * refused or comes at another seq. `pack` is the whole pack; the record's setup code
 * picks the Ruleset and theme again.
 */
export function replay(pack: Pack, record: MatchRecord): Director {
  if (record.format !== 2) throw new Error(`replay: unknown record format ${String(record.format)}`);
  const m = pack.manifest;
  if (m.id !== record.pack.id || m.version !== record.pack.version || pack.hash !== record.pack.hash) {
    // GDD 3, rule 9: the message names both versions, and the bases a derived pack needs.
    const over = record.pack.bases?.length ? ` (over ${record.pack.bases.map(b => `${b.id} ${b.version}`).join(', ')})` : '';
    throw new Error(`replay: the record needs pack ${record.pack.id} ${record.pack.version}${over}, hash ${record.pack.hash}; this pack is ${m.id} ${m.version}, hash ${pack.hash}`);
  }
  let played = pack;
  if (record.setup !== null) {
    const code = parseSetupCode(record.setup);
    if (!code) throw new Error(`replay: not a setup code: ${record.setup}`);
    const fp = setupFingerprint(pack, code.choice.ruleset, code.choice.theme);
    // GDD 14, Edge Cases: same version, other files → setup_fingerprint_mismatch.
    if (fp !== code.fingerprint || !pack.rulesets.has(code.choice.ruleset)) throw new Error(`replay: setup_fingerprint_mismatch: the record played ${record.setup}, this pack gives ${fp}`);
    played = resolveSetup(pack, code.choice).pack;
  }
  const d = new Director({
    pack: played, players: record.config.players, seed: record.seed, matchId: record.config.matchId, timeOfDay: record.config.timeOfDay, clock: record.config.clock,
    ...(record.config.questions ? { questions: record.config.questions } : {}),
    ...(record.setup !== null ? { setup: record.setup } : {}),
  });
  d.start();
  for (const r of record.actions) {
    if (d.log.length !== r.atSeq) throw new Error(`replay: action recorded at seq ${r.atSeq} comes at ${d.log.length}`);
    if (!d.act(r.action)) throw new Error(`replay: action at seq ${r.atSeq} refused`);
  }
  return d;
}

/**
 * Checks a received log against its record: each entry's own chain and the replayed
 * one. Returns the first seq that differs, or ok (ADR-0001, Validation Criteria).
 */
export function verify(pack: Pack, record: MatchRecord, log: readonly GameEvent[]): { ok: true } | { ok: false; firstBadSeq: number } {
  let truth: readonly GameEvent[];
  try { truth = replay(pack, record).log; } catch { return { ok: false, firstBadSeq: 0 }; }
  let prev = chainStart(record.seed >>> 0, record.pack.hash, record.config, record.setup);
  const n = Math.max(log.length, truth.length);
  for (let i = 0; i < n; i++) {
    const got = log[i], want = truth[i];
    if (!got || !want || got.seq !== i) return { ok: false, firstBadSeq: i };
    const { h, ...rest } = got;
    prev = chainHash(prev, rest);
    if (h !== prev || h !== want.h) return { ok: false, firstBadSeq: i };
  }
  return { ok: true };
}

function info(r: Run): LoopInfo {
  return { id: r.id, kind: r.kind, round: r.round, subject: r.subject, group: r.group, event: r.event, ...(r.category ? { category: r.category } : {}) };
}

/** T2: `from ≤ round ≤ to` and `(round − from) mod every = 0`. */
export function roundMatch(round: number, f: { from?: number; to?: number; every?: number }): boolean {
  const from = f.from ?? 1, every = f.every ?? 1;
  return round >= from && (f.to === undefined || round <= f.to) && (round - from) % every === 0;
}

function cooldownKey(rule: TriggerRule, subject: string | null): string {
  return rule.for_each === 'random' ? rule.id : `${rule.id}|${subject ?? ''}`;
}
