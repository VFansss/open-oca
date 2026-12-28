// The match controller: plays the director's events back one at a time, at the
// pace the screen needs, lets AI seats act after a short think, and lets a human
// act only once the screen has caught up. Pure TypeScript (no DOM, no three.js):
// what to draw is the sink's job. Implements design/game-brief.md, Core loop.
//
// ── State machine ───────────────────────────────────────────────────────────────────
//   state        meaning                                   leaves when
//   ───────────  ────────────────────────────────────────  ─────────────────────────────────
//   'playing'    an event's animation is running           its duration has passed
//   'caughtUp'   every event shown; the director waits     an AI acts (after thinkSeconds)
//                for a seat                                or the human acts
//   'done'       the match is over and fully shown         never

import { aiAction, standInAction, type AiTuning } from '../game/ai';
import type { Action, Director, GameEvent } from '../game/director';
import type { EventDef, Text } from '../game/pack';
import type { Rng } from '../game/rng';
import type { Speed } from './match-setup';
import type { StartWatch } from './stopwatch';

/** Seconds each kind of event holds the screen; from data/config_timing.json's `match` block. */
export interface Timing {
  hopSeconds: number;
  rollSeconds: number;
  cardSeconds: number;
  directorCardSeconds: number;
  eventSeconds: number;
  loopSeconds: number;
  attributeSeconds: number;
  thinkSeconds: number;
  endSeconds: number;
  /** Reading speed for a card shown to read: its words take words / this seconds. */
  readingWordsPerSecond: number;
  /** Time added to a card's reading time, so the player has a little more than enough. */
  readingExtraSeconds: number;
  /** Turbo: how many times faster the turns of the others run; one's own turn keeps its pace. */
  turboSpeed: number;
  /** Turbo 2: the same, faster. */
  hyperSpeed: number;
  /** An AI's choice comes this long after its card appears; the reading countdown starts after it. */
  aiChoiceSeconds: number;
  /** Reading speed for a special tile's name and text. */
  tileWordsPerSecond: number;
  /** The longest a special tile holds the screen, however long its text. */
  tileMaxSeconds: number;
  /** GDD 34 Q2: reading speed of a question and its answers; the time to answer is words / this + the Ruleset's think. */
  questionWordsPerSecond: number;
  /** GDD 34 rule 16: how long the right answer (and a wrong pick) stays shown after the answer. */
  answerRevealSeconds: number;
  /** GDD 34 rule 26: an AI answers a question this long after it appears. */
  aiAnswerSeconds: number;
  /** GDD 36 rule 10: an AI plays a card this long after its hand opens. */
  handSeconds: number;
  /** GDD 36 rule 10: the card played stays on the table this long, then the die rolls by itself. */
  cardPlaySeconds: number;
  /** GDD 36 rule 10: the damage and the steps of a card's roll stay this long. */
  strikeSeconds: number;
}

/** GDD 34 rule 14: the time left to answer the question on screen, and its whole length. */
export interface AnswerClock {
  readonly loopId: number;
  readonly left: number;
  readonly total: number;
}

/** The event holding the screen, how long it holds it and how much has passed: what the progress bar draws. */
export interface Hold {
  readonly event: GameEvent;
  readonly total: number;
  readonly elapsed: number;
}

/** What draws and shows the events. */
export interface PlaybackSink {
  /** Called once per event, in order, when its turn on screen comes. */
  show(e: GameEvent): void;
  /** The words a card shows besides the event's own (its outcome lines, GDD 35 rule 7b): they lengthen its reading time. */
  cardWords?(e: GameEvent): number;
}

export type ControllerState = 'playing' | 'caughtUp' | 'done';

/**
 * How a match over the network changes the controller (GDD 6, ADR-0009). Left out, every
 * human seat plays on this device, the AI seats act here and inputs go to the director.
 */
export interface NetHooks {
  /** The human seats played on this device: only their turns are `humanTurn`. */
  readonly localSeats?: ReadonlySet<string>;
  /** False on a guest: the AI seats are the host's, their actions arrive with the batches. */
  readonly ai?: boolean;
  /** Where a local human's input goes: the guest session sends it to the host. */
  readonly act?: (action: Action) => boolean;
  /**
   * The human seats the host's AI plays while their guest is away (GDD 6 rule 8d): paced and
   * shown as an AI's. On the host they act here; on a guest they arrive with the batches.
   */
  readonly standIn?: () => ReadonlySet<string>;
  /**
   * Online, the seconds a card to OK holds every screen alike (config `network.card_seconds_online`);
   * then the device of the one who answers it says OK by itself, so everyone moves on together
   * (playtest of 2026-12-14). Left out or 0, the card waits for the OK as offline.
   */
  readonly cardSeconds?: number;
}

/** How long a guest waits for the host's answer to a card's own roll before it sends it again. */
const ROLL_AGAIN_SECONDS = 3;

/** Paces a match for the screen. */
export class MatchController {
  private cursor = 0;
  /** Events before this index are shown at once and quietly: the match before a guest came in. */
  private instantUntil = 0;
  private busy = 0;
  private think = 0;
  private viewLoop: number | undefined;
  private holding: GameEvent | null = null;
  private holdTotal = 0;
  private viewSubject: string | null = null;
  /** The number of events shown when the timed OK was sent: a guest sends it once, not on every step until the host answers. */
  private ackedAt = -1;
  /** The same for the roll that follows a played card (GDD 36 rule 10), and the seconds since: a roll lost on the way goes again. */
  private rolledAt = -1;
  private rolledAgo = 0;
  /** The question's countdown (GDD 34 rule 14), from its card on screen to the answer; `real`, in a ghost challenge, reads it from the real clock. */
  private clock: { loopId: number; left: number; total: number; real?: () => number } | null = null;
  /** GDD 33, G1: how long each answer of a ghost challenge took, in milliseconds. */
  private readonly times: number[] = [];
  /**
   * The screen's speed (presentation-pacing rules 5 and 5b): 'off' shows everything; 'turbo' leaves
   * the others' cards off the screen and runs their turns a little faster; 'hyper' (Turbo 2) shows
   * only their moves, faster still. The turn of a human here is the same at every speed.
   */
  speed: Speed = 'off';
  /**
   * The player's reading time (GDD 24 rule 5): a card's and a special tile's reading time are
   * multiplied by it, 1 to 2. Screen time only: the match is the same.
   */
  readingScale = 1;
  /**
   * Set in a ghost challenge (GDD 33 rules 4 and 5): the pawn steps by itself, with no die, and a
   * question's countdown is this stopwatch's real time, which no pause and no hidden tab stops.
   */
  race: StartWatch | null = null;

  constructor(
    readonly director: Director,
    private readonly timing: Timing,
    /** Turns a pack text into the player's language (GDD 2, rule 3). */
    private readonly read: (t: Text) => string,
    private readonly ai: AiTuning,
    private readonly aiRng: Rng,
    private readonly sink: PlaybackSink,
    private readonly net: NetHooks = {},
  ) {}

  /** Where the controller is (see the table above). */
  get state(): ControllerState {
    if (this.busy > 0 || this.cursor < this.director.log.length) return 'playing';
    return this.director.phase === 'over' ? 'done' : 'caughtUp';
  }

  /** The loop the screen is showing: pass it to director.timeline(). */
  get viewLoopId(): number | undefined { return this.viewLoop; }

  /** True when the screen has caught up and a human seat must act. */
  get humanTurn(): boolean {
    const actor = this.director.actor;
    return this.state === 'caughtUp' && actor?.controller === 'human' && (!this.net.localSeats || this.net.localSeats.has(actor.id));
  }

  /** The event holding the screen and its progress, or null when nothing holds it. */
  get hold(): Hold | null {
    if (this.busy <= 0 || !this.holding) return null;
    return { event: this.holding, total: this.holdTotal, elapsed: this.holdTotal - this.busy };
  }

  /**
   * Starts on a match already under way (a guest coming in mid-match, GDD 6 rule 8): every event
   * before the turn on screen is shown at once and quietly, so the screen is where the match is,
   * without replaying it; the turn on screen plays at its pace.
   */
  catchUp(): void {
    const log = this.director.log;
    let last = log.length - 1;
    while (last > 0 && log[last].type !== 'loopStarted') last--;
    this.instantUntil = Math.max(this.cursor, last);
  }

  /** How many of the director's events the screen has shown. */
  get shown(): number {
    return this.cursor;
  }

  /** True while the screen catches up (`catchUp`): the sink draws the result, not the show. */
  get catching(): boolean {
    return this.cursor < this.instantUntil;
  }

  /**
   * The countdown of the question on screen (GDD 34 rule 14), or null when none runs. It runs in
   * real time, the same on every screen: turbo does not shorten it.
   */
  get answerClock(): AnswerClock | null { return this.clock; }

  /** GDD 33, G1: the milliseconds each answer of a ghost challenge took; a time run out counts whole. */
  get answerTimes(): readonly number[] { return this.times; }

  /** GDD 33, G2: the answering time so far in a ghost challenge, the open question included. */
  get answeringMs(): number {
    const c = this.clock;
    return this.times.reduce((a, b) => a + b, 0) + (c?.real && this.asking(c) ? Math.min(c.total * 1000, c.real()) : 0);
  }

  /** Runs the real clock of a ghost challenge while the match stands still in the pause menu (GDD 33 rule 5). */
  tickPaused(): void {
    if (this.race) this.tickClock(0);
  }

  /** Ends the current hold at once: the next event comes on the next step. */
  skip(): void {
    this.busy = 0;
  }

  /** True while the turn or the event on screen is not a human's: an AI's, or an actor's. */
  private get othersTurn(): boolean {
    return this.viewSubject === null || this.playsAi(this.viewSubject);
  }

  /**
   * How many times faster than normal the screen runs now (rule 5): 1 in a human's turn, whatever
   * the speed, and in turbo while a card to read is open, since everybody reads it.
   */
  get pace(): number {
    if (this.speed === 'off' || !this.othersTurn) return 1;
    if (this.speed === 'hyper') return this.timing.hyperSpeed;
    const h = this.busy > 0 ? this.holding : null;
    const reading = h !== null && (h.type === 'eventShown' || h.type === 'chose' || h.type === 'answered') && !this.skipsCard(h);
    return reading ? 1 : this.timing.turboSpeed;
  }

  /** Advances by `realDt` seconds, which are `pace` times more of the match's. */
  step(realDt: number): void {
    const dt = realDt * this.pace;
    if (this.busy > 0) {
      // The die tumbles at its own pace even in turbo: the game waits for it to stop (2026-12-06).
      this.busy = Math.max(0, this.busy - (this.holding?.type === 'rolled' ? realDt : dt));
      if (this.busy > 0) return;
    }
    while (this.busy === 0 && this.cursor < this.director.log.length) {
      const instant = this.catching;
      const e = this.director.log[this.cursor];
      if (e.type === 'loopStarted') { this.viewLoop = e.loopId ?? undefined; this.viewSubject = e.subject; }
      // `catching` stays true for the sink while it shows an instant event.
      if (e.type === 'eventShown' && this.director.questionOf(e.loopId)) {
        const ev = this.director.eventOf(e.loopId);
        const total = ev ? questionSeconds(ev, this.timing, this.director.answerThinkSeconds, this.read) : 0;
        this.clock = { loopId: e.loopId!, left: total, total, ...(this.race ? { real: this.race() } : {}) };
      }
      if (e.type === 'answered') this.clock = null;
      this.sink.show(e);
      this.cursor++;
      this.busy = instant ? 0 : this.duration(e);
      this.holding = e;
      this.holdTotal = this.busy;
    }
    this.tickClock(realDt);
    // Online, a card to OK closes by itself once its time is over, on every screen alike.
    if (this.net.cardSeconds && this.humanTurn && this.director.phase === 'await_ack' && this.ackedAt !== this.cursor) {
      this.ackedAt = this.cursor;
      this.send({ type: 'ack', by: this.director.actor!.id });
    }
    // GDD 36 rule 10: the card is the decision; its die rolls by itself, nothing more to press.
    this.rolledAgo += realDt;
    // GDD 33 rule 4: nor is there anything to press for the step of a ghost challenge.
    const byItself = this.director.cardPlayed || (this.race !== null && this.director.phase === 'await_roll');
    if (this.humanTurn && byItself && (this.rolledAt !== this.cursor || this.rolledAgo > ROLL_AGAIN_SECONDS)) {
      this.rolledAt = this.cursor;
      this.rolledAgo = 0;
      this.send({ type: 'roll', by: this.director.actor!.id });
    }
    if (this.state !== 'caughtUp' || this.net.ai === false) return;
    const actor = this.director.actor;
    const action = actor && this.standsIn(actor.id) ? standInAction(this.director, this.ai) : aiAction(this.director, this.aiRng, this.ai);
    if (!action) { this.think = 0; return; }
    // A question's time runs out on its clock, not after a think (GDD 34 rule 14).
    if (action.type === 'timeout' && this.director.pendingQuestion) { this.think = 0; return; }
    // A choice already had its time on screen (aiChoiceSeconds): it comes at once.
    if (action.type === 'choose') { this.think = 0; this.director.act(action); return; }
    this.think += dt;
    if (this.think >= this.timing.thinkSeconds) {
      this.think = 0;
      this.director.act(action);
    }
  }

  /**
   * Runs the question's countdown by `realDt`. When it runs out, the device that holds the
   * clock (this one offline, the host online: GDD 1 rule 11, GDD 6) sends `timeout`, a wrong
   * answer (rule 14); a guest only shows it.
   */
  private tickClock(realDt: number): void {
    const c = this.clock;
    if (!c) return;
    const d = this.director;
    if (!this.asking(c)) {
      // Answered (its event not shown yet) or gone: the clock stops where it is.
      if (d.current?.id !== c.loopId && this.cursor >= d.log.length) this.clock = null;
      return;
    }
    c.left = Math.max(0, c.real ? c.total - c.real() / 1000 : c.left - realDt);
    if (c.left > 0 || this.net.ai === false) return;
    if (d.act({ type: 'timeout' }) && c.real) this.times.push(Math.round(c.total * 1000));
  }

  /** True while the question of clock `c` waits for its answer. */
  private asking(c: { readonly loopId: number }): boolean {
    return this.director.current?.id === c.loopId && this.director.pendingQuestion !== null;
  }

  /**
   * A human seat's input. Ignored (returns false) while the screen is still playing,
   * when no human must act, or when the action does not match what the director waits for.
   */
  humanAct(action: Action): boolean {
    if (!this.humanTurn || action.type === 'timeout' || action.type === 'command') return false;
    // Online a card to OK closes by itself, for everyone at once: no OK by hand.
    if (action.type === 'ack' && this.net.cardSeconds) return false;
    const c = this.clock;
    if (action.type !== 'choose' || !c?.real || !this.asking(c)) return this.send(action);
    // GDD 33 rule 5: back from a hidden tab, a tap may come before the next step: the time already run out counts.
    const ms = c.real();
    if (ms >= c.total * 1000) { this.tickClock(0); return false; }
    const sent = this.send(action);
    if (sent) this.times.push(Math.round(ms));
    return sent;
  }

  /** Sends a local human's input: to the host on a guest, to the director here otherwise. */
  private send(action: Action): boolean {
    return this.net.act ? this.net.act(action) : this.director.act(action);
  }

  /** True when `e` shows a card whose options an AI player will pick from. */
  aiChoice(e: GameEvent): boolean {
    if (e.type !== 'eventShown' || e.targets.length !== 1) return false;
    const ev = this.director.eventOf(e.loopId);
    return !!ev?.options && ev.target !== 'all' && this.playsAi(e.targets[0]);
  }

  /** True when the stand-in AI plays seat `id` for its guest who left (GDD 6 rule 8d). */
  private standsIn(id: string): boolean {
    return this.net.standIn?.().has(id) ?? false;
  }

  /** True when an AI plays `id`: an AI seat, or a human one the stand-in plays. */
  private playsAi(id: string): boolean {
    return this.director.player(id).controller === 'ai' || this.standsIn(id);
  }

  /** True when `e` shows a card to OK that closes by itself after `cardSeconds` (online). */
  timedCard(e: GameEvent): boolean {
    return !!this.net.cardSeconds && this.humanAnswer(e) && !this.director.eventOf(e.loopId)?.options;
  }

  /** True when a human plays `id` on another device. */
  private remoteHuman(id: string): boolean {
    return !!this.net.localSeats && !this.net.localSeats.has(id) && !this.playsAi(id);
  }

  /** True when `e` shows a card its human subject must answer (a choice or an OK). */
  humanAnswer(e: GameEvent): boolean {
    if (e.type !== 'eventShown' || e.targets.length !== 1) return false;
    const ev = this.director.eventOf(e.loopId);
    return !!ev && ev.target !== 'all' && !this.playsAi(e.targets[0]);
  }

  /**
   * True when Turbo 2 keeps `e` off the screen (rule 5b): it belongs to a turn no human here
   * plays (an AI's or the director's) and no human must answer it. Its card, the pick and the
   * toast are not shown; the pawns still move and their tags still rise.
   */
  quiet(e: GameEvent): boolean {
    if (this.speed !== 'hyper' || this.humanAnswer(e)) return false;
    const subject = e.type === 'loopStarted' ? e.subject : this.viewSubject;
    return subject === null || this.playsAi(subject);
  }

  /**
   * True when the card of `e` stays off the screen: in Turbo 2 every quiet one, in turbo the ones
   * drawn by an AI (rule 5): a message says what it drew or chose. A card for everybody is no
   * enemy's card, and a card played from a hand is a move, like a roll: turbo shows them.
   */
  skipsCard(e: GameEvent): boolean {
    if (e.type !== 'eventShown' && e.type !== 'chose' && e.type !== 'answered') return false;
    if (this.quiet(e)) return true;
    if (this.speed !== 'turbo') return false;
    const ev = this.director.eventOf(e.loopId);
    if (!ev || ev.cards || ev.target === 'all') return false;
    return e.type === 'eventShown' ? e.targets.length === 1 && this.playsAi(e.targets[0]) : this.playsAi(e.playerId);
  }

  /** The seconds to read a short message, a special tile's or a skipped card's: its words at the tile reading speed, capped. */
  private messageSeconds(texts: readonly Text[]): number {
    const t = this.timing;
    const words = texts.map(this.read).join(' ').split(/\s+/).filter(Boolean).length;
    return Math.max(t.eventSeconds, Math.min(t.tileMaxSeconds, words / t.tileWordsPerSecond) * this.readingScale);
  }

  /** How long an event holds the screen, in seconds of the match (`pace` of them a second). */
  duration(e: GameEvent): number {
    const t = this.timing;
    if (this.quiet(e)) {
      if (e.type === 'eventShown' || e.type === 'chose' || e.type === 'answered') return 0;
      if (e.type === 'landed') return this.director.tile(e.index) ? t.eventSeconds : 0;
    } else if (this.skipsCard(e)) {
      const ev = this.director.eventOf(e.loopId)!;
      // The pick's message says it all: a card with a choice waits for it.
      if (e.type === 'eventShown') return ev.options ? 0 : this.messageSeconds([ev.title]);
      if (e.type === 'chose') return this.messageSeconds([ev.title, ev.options?.[e.option]?.label ?? '']);
    }
    switch (e.type) {
      case 'moved': return hopCount(e) * t.hopSeconds;
      case 'rolled': return this.race ? 0 : t.rollSeconds;
      case 'eventShown': {
        const ev = this.director.eventOf(e.loopId);
        if (!ev) return t.cardSeconds;
        // An AI's answer to a question comes after ai_answer_seconds, so the others read it (GDD 34 rule 26).
        if (this.aiChoice(e) && this.director.questionOf(e.loopId)) return t.aiAnswerSeconds;
        // An AI's choice: the card stays a short moment, then the AI picks and the countdown starts on 'chose'.
        // The card of every turn is known by heart, as a hand is.
        if (this.aiChoice(e)) return ev.cards || this.director.opensEveryTurn(ev) ? t.handSeconds : t.aiChoiceSeconds;
        // Online, a card to OK holds every screen alike, then closes by itself.
        if (this.timedCard(e)) return this.net.cardSeconds!;
        // A card a human must answer waits for the answer, not for a countdown: the buttons work at once.
        if (this.humanAnswer(e)) return 0;
        // An `all` event waits for nobody: it holds the screen like the prototype's director card.
        const base = ev.target === 'all' ? t.directorCardSeconds : t.cardSeconds;
        const extra = (this.sink.cardWords?.(e) ?? 0) / t.readingWordsPerSecond;
        return Math.max(base, (readingSeconds(ev, t, this.read) + extra) * this.readingScale);
      }
      case 'chose': {
        // After an AI's pick, or a pick made on another device, the card and the pick stay for
        // their reading time, with the bar: a quick answer there never hides the card here (BUG-008).
        const ev = this.director.eventOf(e.loopId);
        // A hand is the same every turn: the card played shows, nobody reads it again (GDD 36 rule 10).
        if (ev?.cards) return t.cardPlaySeconds;
        if (!ev || !(this.playsAi(e.playerId) || this.remoteHuman(e.playerId))) return t.eventSeconds;
        // The card of every turn: only the option picked is news (GDD 30 rule 2, GDD 35 rule 20).
        if (this.director.opensEveryTurn(ev)) return Math.max(t.cardPlaySeconds, this.messageSeconds([ev.options?.[e.option]?.label ?? '']));
        return Math.max(t.cardSeconds, readingSeconds(ev, t, this.read) * this.readingScale);
      }
      case 'action': {
        // An OK given on another device to a card that waited for it: the card stays for its reading time (BUG-008).
        const ev = this.director.eventOf(e.loopId);
        if (e.action.type !== 'ack' || !ev || this.net.cardSeconds || !this.remoteHuman(e.action.by)) return 0;
        return Math.max(t.cardSeconds, readingSeconds(ev, t, this.read) * this.readingScale);
      }
      // The right answer shown, and a wrong pick (GDD 34 rule 16).
      case 'answered': return t.answerRevealSeconds;
      case 'loopStarted': return t.loopSeconds;
      case 'strike': return t.strikeSeconds;
      // A blow and the fury spent on it are told by the strike itself (GDD 36 rule 10).
      case 'attribute': return e.cause === 'strike' || e.cause === 'fury' ? 0 : t.attributeSeconds;
      case 'matchOver': return t.endSeconds;
      case 'landed': {
        // A special tile holds the screen long enough to read what it does (feedback request, 2026-12-06).
        const tile = this.director.tile(e.index);
        if (!tile) return t.eventSeconds;
        return this.messageSeconds([tile.name, tile.text ?? '']);
      }
      case 'skipped': case 'stuck': case 'trapped': case 'released': case 'trapReleased': case 'trapEscaped':
      case 'finished': case 'reroll': case 'skipNext': case 'chainStopped': case 'kicked': case 'joined': case 'questionSkipped': case 'actorMissed':
        return t.eventSeconds;
      // The same line `describe` writes: none against an enemy of the cards.
      case 'actorHeld': return this.director.enemy ? 0 : t.eventSeconds;
      default: return 0;
    }
  }
}

/**
 * How many hop times a move takes on screen: one per tile walked; a single jump
 * to a tile further than the next one is one tall arc of three (world: movePawn); a lap past the
 * last tile of a board that wraps adds the hop over its arrow.
 */
export function hopCount(e: Extract<GameEvent, { type: 'moved' }>): number {
  if (e.path.length === 1 && Math.abs(e.to - e.from) > 1) return 3;
  // Past the last tile of a board that wraps the pawn hops over the arrow too (GDD 34 rule 5).
  const laps = e.path.filter((t, i) => t === 1 && (i === 0 ? e.from : e.path[i - 1]) > 2).length;
  return e.path.length + laps;
}

/** The time to read an event's card (title, text and option labels) at the reading speed, plus the extra time. */
export function readingSeconds(ev: EventDef, t: Timing, read: (x: Text) => string): number {
  const text = [ev.title, ev.text, ...(ev.options ?? []).map(o => o.label)].map(read).join(' ');
  const words = text.split(/\s+/).filter(w => w.length > 0).length;
  return words / t.readingWordsPerSecond + t.readingExtraSeconds;
}

/** GDD 34 Q2: the time to answer a question, its words (text and answers) at the question reading speed plus `think`. */
export function questionSeconds(ev: EventDef, t: Timing, think: number, read: (x: Text) => string): number {
  const text = [ev.text, ...(ev.options ?? []).map(o => o.label)].map(read).join(' ');
  const words = text.split(/\s+/).filter(w => w.length > 0).length;
  return words / t.questionWordsPerSecond + think;
}
