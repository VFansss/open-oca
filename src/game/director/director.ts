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

//
// ── Its parts ───────────────────────────────────────────────────────────────────────
// This file is the flow: loops, tasks, effects and the log. What only reads the match, or
// stands on its own, is beside it: `plan` (the loops to come), `timeline`, `triggers`
// (conditions), `targets` (players and tiles reached), `questions`, `victory`, `draws`,
// `chain` (the log's hashes), `record` (replay and verify).

import { applyDelta, applySet, randomDelta, type ThresholdWatch } from '../attributes';
import { walk } from '../board';
import { isTeamWin, type Actor, type ActorPresence, type Category, type ClockSetting, type Effect, type EventDef, type Pack, type PackTile, type TriggerRule } from '../pack';
import { makeRng, type Rng } from '../rng';
import { chainHash, chainStart, frozenCopy } from './chain';
import { drawIndex, strikeDamage } from './draws';
import { info, inRace, type Ref, type Run, type Scope, type Source, type Task } from './loops';
import { LoopPlan } from './plan';
import { heldStakes, isIdleQuestion, QuestionDecks } from './questions';
import { playersNamed, tileChanges, type TileSource } from './targets';
import { timelineOf, turnLoop, type TimelineSource } from './timeline';
import { conditionsHold, cooldownKey, optionThresholds, watchOf, type TriggerSource } from './triggers';
import {
  DIRECTOR_ENTITY, type Action, type Command, type DirectorOptions, type DrawnQuestion, type EndReason, type GameEvent, type HeldStakes, type LogBody, type LoopInfo,
  type LoopKind, type MatchConfig, type MatchRecord, type PackRef, type Phase, type PlayerSetup, type PlayerState, type TileState, type TimelineItem, type TriggerPoint,
} from './types';
import { endOf, finalOrder, tokensOf } from './victory';

/** A late player's setup as a command carries it: an id, a name, a controller and a level that exist. */
function validJoin(p: PlayerSetup | undefined): boolean {
  return !!p && typeof p.id === 'string' && p.id.length > 0 && p.id.length <= 40 && typeof p.name === 'string' && p.name.length <= 40
    && (p.controller === 'human' || p.controller === 'ai') && (p.aiLevel === undefined || ['easy', 'normal', 'hard'].includes(p.aiLevel));
}

/** GDD 36 rule 5: a card of a hand, by its event and its place in it. */
function cardKey(eventId: string, option: number): string {
  return `${eventId}:${option}`;
}

/** The global director. */
export class Director {
  readonly matchId: string;
  readonly seed: number;
  readonly players: readonly PlayerState[];
  /** The director's own attributes (entities: ["director"]). */
  readonly directorAttrs = new Map<string, number>();
  /** GDD 35 rule 1: each actor's attributes (entities: ["actor:<id>"]), by actor id. */
  readonly actorAttrs = new Map<string, Map<string, number>>();
  /** GDD 35 rule 6b: the moves each held actor still misses. */
  private readonly heldActors = new Map<string, number>();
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
  /** Player loops ended since the match started, for the actors' presence (GDD 35 rule 3). */
  private playerLoops = 0;
  /** The steps of each pawn's last walk, for `move_again` outside a turn (GDD 8, rule 7); 0 after a jump. */
  private readonly lastSteps = new Map<string, number>();
  private finishedCount = 0;
  private rankingValue: string[] | null = null;
  /** The loops still to come (rule 5). */
  private readonly plan = new LoopPlan();
  /** The current loop on top, suspended loops below. */
  private readonly stack: Run[] = [];
  private readonly history: Run[] = [];
  /** F4 watches, one per threshold rule and entity. */
  private readonly watches = new Map<string, ThresholdWatch>();
  /** T3: the round of a rule's last firing, per rule and subject. */
  private readonly lastFired = new Map<string, number>();
  /** GDD 33 rule 2: the questions given in place of the decks. */
  private readonly given: readonly DrawnQuestion[] | undefined;
  private readonly questions: QuestionDecks;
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
    this.questions = new QuestionDecks(this.pack, this.rng, this.given);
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
      for (const [entity, attrs] of this.entities()) {
        if (attrs.has(rule.attribute)) this.watches.set(`${i}:${entity}`, watchOf(rule, attrs.get(rule.attribute)!));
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
    return optionThresholds(this.pack, ev, this.player(playerId));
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
  tokens(playerId: string): number { return tokensOf(this.pack, this.player(playerId)); }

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

  /**
   * True for the one card that opens every turn (a `loop_start` rule on the turn with no condition
   * but its subject, a group of one event: GDD 35 rule 20): the table soon knows it by heart. For the screen's pace.
   */
  opensEveryTurn(ev: EventDef): boolean {
    return this.pack.rules.triggers.some(t => t.at === 'loop_start' && (t.loop ?? 'turn') === 'turn' && (t.chance ?? 1) === 1
      && !t.round && !t.time_of_day && t.cooldown_rounds === undefined
      && this.groupEvents(t.group).length === 1 && this.groupEvents(t.group)[0].id === ev.id);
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
  racing(): PlayerState[] { return this.players.filter(inRace); }

  /** The planned loops after the current one, in order. */
  get planned(): LoopInfo[] { return this.plan.queue.map(info); }

  /** The turn a hand's loop belongs to (GDD 36 rule 10); any other loop is itself. */
  turnLoop(loopId: number): number { return turnLoop(this.reading, loopId); }

  /**
   * The timeline: past loops, the current one, what is suspended, the queue, the
   * heads of later rounds and the projected loops, and the end when `max_rounds` is set.
   * `view` is the loop the screen shows: when it is already over in the rules, it is
   * shown as current and what came after it as future, with no event revealed.
   */
  timeline(pastCount = 3, futureCount = 8, view?: number): TimelineItem[] {
    return timelineOf(this.reading, pastCount, futureCount, view);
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
      queue: this.plan.queue.map(r => r.id), projected: this.plan.projected.map(p => [p.run.id, p.rest]),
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
    this.questions.shuffle(); // GDD 34, Q1
    for (const l of this.evaluate('match_start', { ref: 'none' })) this.plan.headOfRound(1, l, true);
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
      this.watches.set(`${i}:${p.id}`, watchOf(rule, attrs.get(rule.attribute)!));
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
        else this.plan.place(run, c.launch, this.top ? 'current' : 'none', this.roundValue, null);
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
    const next = this.plan.take();
    if (next) { this.stack.push(next); return true; }
    if (this.roundValue > 0 && !this.roundEndDone) {
      // Rule 14: round_end rules, then their "now" loops, then the end check.
      this.roundEndDone = true;
      for (const l of this.evaluate('round_end', { ref: 'none' })) this.plan.first(l);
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
    this.plan.startRound(this.roundValue, this.racing().map(p => this.newRun('turn', p.id, undefined, -1)));
    this.emit({ type: 'roundStarted' });
    for (const l of this.evaluate('round_start', { ref: 'first' })) this.plan.first(l);
  }

  // ── Loops ────────────────────────────────────────────────────────────────────────

  private startLoop(run: Run): void {
    run.started = true;
    const actor = run.kind === 'command' ? null : run.subject;
    this.emit({ type: 'loopStarted', kind: run.kind, subject: run.subject, group: run.group });
    if (run.kind === 'turn' && !this.isRacing(run.subject)) { this.drop(run, 'actor_gone'); return; }
    if (run.kind === 'event' && run.category !== undefined) {
      if (!this.isRacing(run.subject)) { this.drop(run, run.subject === null ? 'no_subject' : 'actor_gone'); return; }
      if (isIdleQuestion(this.pack, this.player(run.subject!), this.category(run.category), this.turnOf(run.subject!))) {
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
      const held = run.actor === undefined ? 0 : this.heldActors.get(run.actor) ?? 0;
      if (held > 0) {
        // GDD 35 rule 6b: the move comes and is drawn as ever, so the luck after it stays the same (ADR-0015), and does nothing.
        this.heldActors.set(run.actor!, held - 1);
        this.emit({ type: 'actorMissed', actor: run.actor!, left: held - 1 });
        this.drop(run, 'actor_held');
        return;
      }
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

  private drop(run: Run, reason: Extract<LogBody, { type: 'loopDropped' }>['reason']): void {
    this.emit({ type: 'loopDropped', dropped: run.id, reason });
    this.stack.pop();
    this.history.push(run);
    this.resumeTop();
  }

  /** Pushes a "now" loop over the current one; past `max_chain` nested loops it becomes "next" (Edge Cases). */
  private pushNow(run: Run): void {
    if (this.stack.length > this.pack.rules.max_chain) {
      this.emit({ type: 'launchDemoted', launched: run.id });
      this.plan.first(run);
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
    if (e.type === 'flood' || e.type === 'drain') {
      for (const [tile, state] of tileChanges(this.reading, e, t.pid)) {
        if (state === 'ok') this.tileStates.delete(tile); else this.tileStates.set(tile, state);
        this.emit({ type: 'tileState', tile, state });
      }
      return;
    }
    if (e.type === 'hold') {
      const left = Math.max(this.heldActors.get(e.actor) ?? 0, e.times); // two holds at once do not add up
      this.heldActors.set(e.actor, left);
      this.emit({ type: 'actorHeld', actor: e.actor, left });
      return;
    }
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
      const targets = playersNamed(who, this.racing(), t.pid, t.chosen);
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
          this.plan.extraTurn(extra);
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
        if (fe === 'random' && subjects.length > 0 && conditionsHold(this.reading, rule, null, ctx)) subjects = [subjects[Math.floor(this.rng() * subjects.length)]];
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
      this.plan.afterNext(run, placed);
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

  /** T1: fixed conditions, then chance; on fire, logs `triggerFired` and launches. */
  private fire(rule: TriggerRule, subject: string | null, ctx: { ref: Ref; tile?: number; loopKind?: LoopKind }, batch: number, fixedChecked: boolean): Run | null {
    if (!fixedChecked && !conditionsHold(this.reading, rule, subject, ctx)) return null;
    const chance = rule.chance ?? 1;
    if (chance === 0 || (chance < 1 && !(this.rng() < chance))) return null;
    if (rule.cooldown_rounds !== undefined) this.lastFired.set(cooldownKey(rule, subject), this.roundValue);
    const launch = rule.launch ?? 'next';
    const run = this.newRun('event', subject, rule.group, batch);
    this.emit({ type: 'triggerFired', rule: rule.id, at: rule.at, subject, group: rule.group, launch, launched: run.id });
    // "now": the caller plays it (suspending, or at loop_end before the end check) or puts it at the head.
    if (launch === 'now') return run;
    const g = this.racing().length;
    this.plan.place(run, launch, ctx.ref, this.roundValue, g > 0 ? (this.pack.rules.min_lead_loops ?? 1) * g : null); // T4
    return null;
  }

  // ── The end (rule 14) ────────────────────────────────────────────────────────────

  /** Ends the match when it is over (GDD 11); `beforeRound`: a round is about to be planned. */
  private checkEnd(beforeRound: boolean): boolean {
    const reason = endOf({ pack: this.pack, players: this.players, actorAttrs: this.actorAttrs, round: this.roundValue, finished: this.finishedCount }, beforeRound);
    if (reason === null) return false;
    this.endMatch(reason);
    return true;
  }

  private endMatch(reason: EndReason): void {
    const ranking = finalOrder(this.pack, this.players);
    this.rankingValue = ranking;
    const dropped = [...this.stack, ...this.plan.waiting()].map(r => r.id).sort((a, b) => a - b);
    this.over = true;
    if (this.team) this.emit({ type: 'teamResult', won: reason === 'win' });
    this.emit({ type: 'matchOver', reason, ranking, dropped });
  }

  // ── Questions (GDD 34) ───────────────────────────────────────────────────────────

  private category(id: string): Category {
    return this.pack.categories.find(c => c.id === id)!;
  }

  /** Rules 11–12: the next question of the loop's category goes on its card. */
  private drawQuestion(run: Run): void {
    const cat = this.category(run.category!);
    const { q, order } = this.questions.draw(cat, () => this.emit({ type: 'deckReshuffled', category: cat.id }));
    run.question = { q, order, held: heldStakes(this.pack, this.player(run.subject!), cat, this.turnOf(run.subject!)) };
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
    const cat = this.category(run.category!);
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

  /** Rule 21: holds every token (and, with `final_question`, answered right after that). */
  private completed(p: PlayerState): boolean {
    if (this.pack.categories.length === 0 || this.tokens(p.id) < this.pack.categories.length) return false;
    return !this.pack.rules.final_question || this.finalists.has(p.id);
  }

  // ── Tiles and team (GDD 35, 36) ──────────────────────────────────────────────────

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

  /** The match as the read-only parts see it (timeline, conditions, tiles). */
  private get reading(): TimelineSource & TriggerSource & TileSource {
    return {
      pack: this.pack, players: this.players, log: this.log, round: this.roundValue, over: this.over, history: this.history, stack: this.stack, plan: this.plan,
      period: this.period, lastFired: this.lastFired, actorAttrs: this.actorAttrs, tileStates: this.tileStates, rng: this.rng,
    };
  }

  private get top(): Run | undefined { return this.stack[this.stack.length - 1]; }

  private isRacing(id: string | null): boolean {
    if (id === null) return false;
    const p = this.players.find(q => q.id === id);
    return !!p && inRace(p);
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
