// The "regista globale": the global loop that runs one local loop at a time (a
// player's turn, a director event) and logs every change as a numbered event.
// Implements design/gdd/game-concept.md, Core Mechanics 1, 2, 3 and design/game-brief.md.
// Pure TypeScript: no DOM, no three.js, so it runs headless (tests, a future server).
//
// ── State machine ───────────────────────────────────────────────────────────────────
// `phase` is the only state an outside caller acts on:
//
//   phase          what it waits for                 act(...)   goes to
//   ─────────────  ────────────────────────────────  ─────────  ────────────────────────────
//   'idle'         start()                           —          awaitRoll · over
//   'awaitRoll'    the current player to roll        roll       awaitRoll (reroll / next
//                                                               player) · awaitChoice ·
//                                                               awaitAck · over
//   'awaitChoice'  the current player to pick 0 or 1 choose     same targets as roll
//   'awaitAck'     the current player to read a card ack        same targets as roll
//   'over'         nothing; the match has ended      —          —
//
// Between waits the director runs loops on its own (skipped turns, players stuck
// in a trap, director events), so each act() may emit many events.

import { Attributes, ThresholdWatch, applyDelta, applySet } from '../attributes';
import { Board } from '../board';
import type { CardDef, Effect, PackDef, TileDef } from '../pack';
import { pick, randInt, type Rng } from '../rng';

/** Who controls a seat. */
export type Controller = 'human' | 'ai';

/** AI difficulty: the AI module reads it; the director only stores it. */
export type AiLevel = 'easy' | 'normal' | 'hard';

/** One seat at the table, as the match starts. */
export interface PlayerSetup {
  id: string;
  name: string;
  controller: Controller;
  aiLevel?: AiLevel;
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
  readonly attrs: Attributes;
}

/** An entry in the timeline: one local loop. */
export interface LoopEntry {
  readonly id: number;
  readonly kind: 'player' | 'director';
  readonly round: number;
  /** The player whose loop it is, or the director event's target. */
  readonly playerId: string;
  /** A director event's card, picked when the round is planned. */
  readonly card?: CardDef;
  readonly attrs: Attributes;
}

/** What the director waits for. */
export type Phase = 'idle' | 'awaitRoll' | 'awaitChoice' | 'awaitAck' | 'over';

/** An input from the player whose turn it is. */
export type Action = { type: 'roll' } | { type: 'choose'; option: number } | { type: 'ack' };

/** Every change, in order. `seq` starts at 0 and grows by one per event. */
export type GameEvent = { seq: number; round: number; loopId: number | null } & (
  | { type: 'matchStarted'; matchId: string; players: string[] }
  | { type: 'roundStarted' }
  | { type: 'loopStarted'; kind: LoopEntry['kind']; playerId: string }
  | { type: 'rolled'; playerId: string; dice: number[]; total: number }
  | { type: 'moved'; playerId: string; from: number; to: number; path: number[]; bounced: boolean; cause: string }
  | { type: 'tile'; playerId: string; index: number; tile: TileDef }
  | { type: 'card'; playerId: string; card: CardDef; targets: string[] }
  | { type: 'chose'; playerId: string; cardId: string; option: number }
  | { type: 'attribute'; playerId: string; attribute: string; requested: number; applied: number; value: number; cause: AttributeCause }
  | { type: 'skipNext'; playerId: string; turns: number }
  | { type: 'skipped'; playerId: string; left: number }
  | { type: 'trapped'; playerId: string; index: number }
  | { type: 'released'; playerId: string; by: string }
  | { type: 'stuck'; playerId: string; index: number }
  | { type: 'reroll'; playerId: string }
  | { type: 'chainStopped'; playerId: string }
  | { type: 'bankrupt'; playerId: string; attribute: string }
  | { type: 'finished'; playerId: string; rank: number }
  | { type: 'loopEnded' }
  | { type: 'matchOver'; reason: 'win' | 'rounds' | 'allFinished'; ranking: string[] }
);

/** What caused an attribute change: a tile, a card's effects, or the bankruptcy rule. */
export type AttributeCause = 'tile' | 'card' | 'bankrupt';

/** An event without the fields the director fills in. */
type NewEvent = GameEvent extends infer E ? (E extends GameEvent ? Omit<E, 'seq' | 'round' | 'loopId'> : never) : never;

/** A timeline row for the UI. */
export interface TimelineItem {
  readonly key: string;
  readonly kind: 'player' | 'director' | 'end';
  readonly status: 'past' | 'current' | 'future' | 'projected';
  readonly playerId?: string;
  readonly round: number;
  /** Director events show their card once current or past. */
  readonly card?: CardDef;
  readonly attrs: Record<string, number>;
}

/** Options the director needs from outside: no clock and no randomness of its own. */
export interface DirectorOptions {
  pack: PackDef;
  players: PlayerSetup[];
  rng: Rng;
  /** The match's id, e.g. the start tick "202612051306". */
  matchId: string;
}

/** The global director. */
export class Director {
  readonly matchId: string;
  readonly board: Board;
  readonly players: PlayerState[];
  /** The director's own attributes (thin stand-in: the engine supports them everywhere). */
  readonly attrs = new Attributes();
  readonly events: GameEvent[] = [];

  private readonly pack: PackDef;
  private readonly rng: Rng;
  private phaseValue: Phase = 'idle';
  private roundValue = 0;
  private schedule: LoopEntry[] = [];
  private currentValue: LoopEntry | null = null;
  private readonly history: LoopEntry[] = [];
  private nextLoopId = 0;
  private rollsLeft = 0;
  private chain = 0;
  private lastRoll = 0;
  private pendingCardValue: CardDef | null = null;
  private finishedCount = 0;
  private rankingValue: string[] | null = null;
  /** The bankruptcy threshold, one watch per player (design/gdd/attributes.md, F4). */
  private readonly bankruptcyWatch = new Map<string, ThresholdWatch>();

  constructor(opts: DirectorOptions) {
    if (opts.players.length < 1) throw new Error('Director: at least one player');
    this.pack = opts.pack;
    this.rng = opts.rng;
    this.matchId = opts.matchId;
    this.board = new Board(opts.pack);
    const initial = Object.fromEntries(opts.pack.attributes.map(a => [a.id, a.initial]));
    this.players = opts.players.map(p => ({
      id: p.id, name: p.name, controller: p.controller, aiLevel: p.aiLevel ?? 'normal',
      pos: 0, skip: 0, trapped: null, finishedRank: null, attrs: new Attributes(initial),
    }));
    const b = opts.pack.rules.bankruptcy;
    if (b) for (const p of this.players) this.bankruptcyWatch.set(p.id, new ThresholdWatch({ at_most: b.at_most }, p.attrs.get(b.attribute)));
  }

  /** What the director waits for. */
  get phase(): Phase { return this.phaseValue; }
  /** The round being played, from 1. */
  get round(): number { return this.roundValue; }
  /** The loop being played, or null. */
  get current(): LoopEntry | null { return this.currentValue; }
  /** The card waiting for a choice or an ack, or null. */
  get pendingCard(): CardDef | null { return this.pendingCardValue; }
  /** Player ids from first to last, once the match is over; null before. */
  get ranking(): string[] | null { return this.rankingValue; }
  /** The player who must act now, or null. */
  get actor(): PlayerState | null {
    if (this.phaseValue === 'idle' || this.phaseValue === 'over' || !this.currentValue) return null;
    return this.player(this.currentValue.playerId);
  }

  /** A player by id. */
  player(id: string): PlayerState {
    const p = this.players.find(q => q.id === id);
    if (!p) throw new Error(`unknown player ${id}`);
    return p;
  }

  /** Starts the match: plans round 1 and runs until someone must act. */
  start(): void {
    if (this.phaseValue !== 'idle') throw new Error('Director: already started');
    this.emit({ type: 'matchStarted', matchId: this.matchId, players: this.players.map(p => p.id) });
    this.phaseValue = 'awaitRoll'; // left by run() as soon as a loop begins
    this.run(true);
  }

  /**
   * The current player's input.
   * @throws when the action does not match the phase (see the table above).
   */
  act(action: Action): void {
    const expected = { roll: 'awaitRoll', choose: 'awaitChoice', ack: 'awaitAck' }[action.type];
    if (this.phaseValue !== expected) throw new Error(`Director: "${action.type}" in phase ${this.phaseValue}`);
    if (action.type === 'choose') {
      const options = this.pendingCardValue?.options;
      if (!options || !Number.isInteger(action.option) || action.option < 0 || action.option >= options.length) {
        throw new Error(`Director: no option ${action.option}`); // validated before any state changes
      }
    }
    const p = this.actor!;
    this.phaseValue = 'awaitRoll';
    let waiting = false;
    if (action.type === 'roll') {
      waiting = this.doRoll(p);
    } else {
      const card = this.pendingCardValue!;
      this.pendingCardValue = null;
      if (action.type === 'choose') {
        this.emit({ type: 'chose', playerId: p.id, cardId: card.id, option: action.option });
        waiting = this.applyEffects(p, card.options![action.option].effects, true); // checked above
      } else if (card.effects) {
        waiting = this.applyEffects(p, card.effects, true);
      }
    }
    if (!waiting) {
      this.checkThresholds();
      this.run(false);
    }
  }

  /**
   * The timeline: a few past loops, the current one, what is planned, the next round
   * projected, and the end.
   * @param viewLoopId the loop shown as current. The UI passes the loop its animation has
   *   reached, which can be behind the director; by default, the director's own current loop.
   */
  timeline(pastCount = 3, futureCount = 8, viewLoopId?: number): TimelineItem[] {
    const items: TimelineItem[] = [];
    const all = [...this.history, ...(this.currentValue ? [this.currentValue] : []), ...this.schedule];
    const viewId = viewLoopId ?? this.currentValue?.id ?? (this.history.at(-1)?.id ?? -1) + 1;
    const show = (e: LoopEntry, status: TimelineItem['status']): TimelineItem => ({
      key: `l${e.id}`, kind: e.kind, status, playerId: e.playerId, round: e.round,
      card: e.kind === 'director' && (status === 'past' || status === 'current') ? e.card : undefined,
      attrs: e.attrs.toJSON(),
    });
    for (const e of all.filter(e => e.id < viewId).slice(-pastCount)) items.push(show(e, 'past'));
    const cur = all.find(e => e.id === viewId);
    if (cur) items.push(show(cur, 'current'));
    const future = all.filter(e => e.id > viewId && (e.kind === 'director' || !this.player(e.playerId).finishedRank));
    for (const e of future.slice(0, futureCount)) items.push(show(e, 'future'));
    const room = futureCount - Math.min(future.length, futureCount);
    const max_rounds = this.pack.rules.max_rounds;
    const nextRoundExists = this.phaseValue !== 'over' && (max_rounds === null || this.roundValue < max_rounds);
    if (room > 0 && nextRoundExists) {
      this.racing().slice(0, room).forEach((p, k) => items.push({
        key: `r${this.roundValue + 1}-${k}`, kind: 'player', status: 'projected', playerId: p.id,
        round: this.roundValue + 1, attrs: {},
      }));
    }
    if (max_rounds !== null && this.phaseValue !== 'over') {
      items.push({ key: 'end', kind: 'end', status: 'future', round: max_rounds, attrs: { roundsLeft: max_rounds - this.roundValue } });
    }
    return items;
  }

  /** A plain copy of the match, for the UI and the checks. */
  snapshot(): object {
    return {
      matchId: this.matchId, phase: this.phaseValue, round: this.roundValue,
      current: this.currentValue && { id: this.currentValue.id, kind: this.currentValue.kind, playerId: this.currentValue.playerId },
      pendingCard: this.pendingCardValue?.id ?? null,
      players: this.players.map(p => ({ id: p.id, pos: p.pos, skip: p.skip, trapped: p.trapped, finishedRank: p.finishedRank, attrs: p.attrs.toJSON() })),
      ranking: this.rankingValue, lastSeq: this.events.length - 1,
    };
  }

  // ── The loop machinery ────────────────────────────────────────────────────────────

  /** Runs loops until a player must act or the match ends. `fresh` means no loop is open yet. */
  private run(fresh: boolean): void {
    let open = !fresh && this.currentValue !== null;
    while (this.phaseValue !== 'over') {
      if (open) {
        const p = this.currentValue!.kind === 'player' ? this.player(this.currentValue!.playerId) : null;
        if (p && p.finishedRank === null && p.pos !== this.board.length && this.rollsLeft > 0) {
          this.phaseValue = 'awaitRoll';
          return;
        }
        this.endLoop();
        open = false;
        continue;
      }
      if (!this.beginNextLoop()) return; // the match ended while planning
      open = true;
      if (this.phaseValue !== 'awaitRoll' || this.rollsLeft === 0) continue;
      return; // a player must roll
    }
  }

  /** Opens the next loop. Returns false when the match ended. */
  private beginNextLoop(): boolean {
    while (this.schedule.length === 0) {
      if (!this.startRound()) return false;
    }
    const e = this.schedule.shift()!;
    if (e.kind === 'player' && this.player(e.playerId).finishedRank !== null) return this.beginNextLoop();
    this.currentValue = e;
    this.rollsLeft = 0;
    this.chain = 0;
    this.emit({ type: 'loopStarted', kind: e.kind, playerId: e.playerId });
    if (e.kind === 'director') {
      this.applyDirectorCard(e);
      return true;
    }
    const p = this.player(e.playerId);
    if (p.trapped !== null) {
      this.emit({ type: 'stuck', playerId: p.id, index: p.trapped });
    } else if (p.skip > 0) {
      p.skip--;
      this.emit({ type: 'skipped', playerId: p.id, left: p.skip });
    } else {
      this.rollsLeft = 1;
      this.phaseValue = 'awaitRoll';
    }
    return true;
  }

  /** Plans the next round. Returns false when the round limit ended the match. */
  private startRound(): boolean {
    const max = this.pack.rules.max_rounds;
    if (max !== null && this.roundValue >= max) {
      this.endMatch('rounds');
      return false;
    }
    this.roundValue++;
    this.emit({ type: 'roundStarted' });
    const racing = this.racing();
    if (racing.length === 0) {
      this.endMatch('allFinished');
      return false;
    }
    const deck = this.pack.cards[this.pack.director_deck];
    const chance = this.pack.rules.director_event_chance;
    for (const p of racing) {
      this.schedule.push(this.entry('player', p.id));
      if (chance > 0 && this.rng() < chance) {
        this.schedule.push(this.entry('director', pick(this.rng, racing).id, pick(this.rng, deck)));
      }
    }
    return true;
  }

  private entry(kind: LoopEntry['kind'], playerId: string, card?: CardDef): LoopEntry {
    return { id: this.nextLoopId++, kind, round: this.roundValue, playerId, card, attrs: new Attributes() };
  }

  /**
   * An evaluation point (design/gdd/attributes.md, rule 9): the end of an effect list
   * that nothing waits on. The bankruptcy threshold fires for each player who crossed it,
   * after every change of the list.
   */
  private checkThresholds(): void {
    const b = this.pack.rules.bankruptcy;
    if (!b) return;
    for (const p of this.racing()) {
      if (!this.bankruptcyWatch.get(p.id)!.evaluate(p.attrs.get(b.attribute))) continue;
      this.emit({ type: 'bankrupt', playerId: p.id, attribute: b.attribute });
      this.setAttribute(p, b.attribute, b.reset_to, 'bankrupt');
      this.place(p, b.send_to, 'bankrupt');
      p.trapped = null;
      p.skip = 0;
    }
  }

  /** Closes the current loop: finishing, the win. */
  private endLoop(): void {
    const rules = this.pack.rules;
    for (const p of this.racing()) {
      if (p.pos === this.board.length) {
        p.finishedRank = ++this.finishedCount;
        p.trapped = null;
        this.emit({ type: 'finished', playerId: p.id, rank: p.finishedRank });
      }
    }
    this.emit({ type: 'loopEnded' });
    this.history.push(this.currentValue!);
    this.currentValue = null;
    this.rollsLeft = 0;

    const win = rules.win;
    const needed = win.type === 'first' ? 1 : Math.max(1, Math.ceil(win.value * this.players.length));
    if (this.finishedCount >= needed) this.endMatch('win');
    else if (this.racing().length === 0) this.endMatch('allFinished');
  }

  private endMatch(reason: 'win' | 'rounds' | 'allFinished'): void {
    const first = this.pack.attributes[0]?.id;
    const ranking = [...this.players].sort((a, b) =>
      (a.finishedRank ?? Infinity) - (b.finishedRank ?? Infinity)
      || b.pos - a.pos
      || (first ? b.attrs.get(first) - a.attrs.get(first) : 0)).map(p => p.id);
    this.rankingValue = ranking;
    this.phaseValue = 'over';
    this.schedule = [];
    this.emit({ type: 'matchOver', reason, ranking });
  }

  private racing(): PlayerState[] {
    return this.players.filter(p => p.finishedRank === null);
  }

  // ── Rolls, tiles and cards ────────────────────────────────────────────────────────

  /** Rolls and resolves the landing. Returns true when a card now waits for the player. */
  private doRoll(p: PlayerState): boolean {
    this.rollsLeft--;
    this.chain = 0;
    const { count, faces } = this.pack.rules.dice;
    const dice = Array.from({ length: count }, () => randInt(this.rng, 1, faces));
    const total = dice.reduce((a, b) => a + b, 0);
    this.lastRoll = total;
    this.emit({ type: 'rolled', playerId: p.id, dice, total });
    this.moveBy(p, total, 'roll');
    return this.land(p);
  }

  /** Applies the tile under `p`. Returns true when a card now waits for the player. */
  private land(p: PlayerState): boolean {
    if (++this.chain > this.pack.rules.max_chain) {
      this.emit({ type: 'chainStopped', playerId: p.id });
      return false;
    }
    const tile = this.board.tileAt(p.pos);
    if (!tile) return false;
    this.emit({ type: 'tile', playerId: p.id, index: p.pos, tile });
    switch (tile.type) {
      case 'goose':
        this.moveBy(p, this.lastRoll, 'goose');
        return this.land(p);
      case 'jump':
        this.place(p, tile.to, 'jump');
        return this.land(p);
      case 'move': {
        const by = tile.by ?? randInt(this.rng, tile.min!, tile.max!);
        this.moveBy(p, by, 'move');
        return this.land(p);
      }
      case 'skip':
        p.skip += tile.turns;
        this.emit({ type: 'skipNext', playerId: p.id, turns: tile.turns });
        return false;
      case 'trap':
        for (const q of this.players) {
          if (q !== p && q.trapped === p.pos) {
            q.trapped = null;
            this.emit({ type: 'released', playerId: q.id, by: p.id });
          }
        }
        p.trapped = p.pos;
        this.emit({ type: 'trapped', playerId: p.id, index: p.pos });
        return false;
      case 'reroll':
        this.grantReroll(p);
        return false;
      case 'attribute':
        this.changeAttribute(p, tile.attribute, tile.delta, 'tile');
        return false;
      case 'card':
        return this.drawCard(p, pick(this.rng, this.pack.cards[tile.deck]));
    }
  }

  /** Shows a card to the current player. Returns true when it waits for a choice or an ack. */
  private drawCard(p: PlayerState, card: CardDef): boolean {
    const targets = card.target === 'all' ? this.racing() : [p];
    this.emit({ type: 'card', playerId: p.id, card, targets: targets.map(t => t.id) });
    if (card.target === 'all' && card.effects) {
      for (const t of targets) if (t !== p) this.applyEffects(t, card.effects, false);
    }
    this.pendingCardValue = card;
    this.phaseValue = card.options ? 'awaitChoice' : 'awaitAck';
    return true;
  }

  /** A director event: applied at once, never waits. Movement does not trigger tiles. */
  private applyDirectorCard(e: LoopEntry): void {
    const card = e.card!;
    const targets = card.target === 'all' ? this.racing() : [this.player(e.playerId)].filter(p => p.finishedRank === null);
    this.emit({ type: 'card', playerId: e.playerId, card, targets: targets.map(t => t.id) });
    for (const t of targets) this.applyEffects(t, card.effects ?? [], false);
    this.checkThresholds();
  }

  /**
   * Applies effects to `p`. With `landing`, a move lands on its tile (the current
   * player); without, it only moves. Returns true when a card now waits.
   */
  private applyEffects(p: PlayerState, effects: Effect[], landing: boolean): boolean {
    for (const e of effects) {
      switch (e.type) {
        case 'attribute': this.changeAttribute(p, e.attribute, e.delta, 'card'); break;
        case 'skip':
          p.skip += e.turns;
          this.emit({ type: 'skipNext', playerId: p.id, turns: e.turns });
          break;
        case 'reroll': if (landing) this.grantReroll(p); break;
        case 'move':
        case 'move_to':
          if (e.type === 'move') this.moveBy(p, e.by, 'card'); else this.place(p, e.to, 'card');
          p.trapped = null;
          if (landing && this.land(p)) return true;
          break;
      }
    }
    return false;
  }

  private grantReroll(p: PlayerState): void {
    this.rollsLeft++;
    this.emit({ type: 'reroll', playerId: p.id });
  }

  /** F1: a change within the pack's bounds; the log records what was asked and what happened. */
  private changeAttribute(p: PlayerState, attribute: string, delta: number, cause: AttributeCause): void {
    const c = applyDelta(p.attrs.get(attribute), delta, this.boundsOf(attribute));
    p.attrs.set(attribute, c.value);
    this.emit({ type: 'attribute', playerId: p.id, attribute, ...c, cause });
  }

  /** F3: sets a value within the pack's bounds. */
  private setAttribute(p: PlayerState, attribute: string, value: number, cause: AttributeCause): void {
    const c = applySet(p.attrs.get(attribute), value, this.boundsOf(attribute));
    p.attrs.set(attribute, c.value);
    this.emit({ type: 'attribute', playerId: p.id, attribute, ...c, cause });
  }

  private boundsOf(attribute: string): { min?: number; max?: number } {
    const def = this.pack.attributes.find(a => a.id === attribute);
    return { min: def?.min, max: def?.max };
  }

  private moveBy(p: PlayerState, steps: number, cause: string): void {
    const from = p.pos;
    const w = this.board.walk(from, steps);
    p.pos = w.to;
    this.emit({ type: 'moved', playerId: p.id, from, to: w.to, path: w.path, bounced: w.bounced, cause });
  }

  private place(p: PlayerState, to: number, cause: string): void {
    const from = p.pos;
    p.pos = to;
    this.emit({ type: 'moved', playerId: p.id, from, to, path: [to], bounced: false, cause });
  }

  private emit(e: NewEvent): void {
    this.events.push({ ...e, seq: this.events.length, round: this.roundValue, loopId: this.currentValue?.id ?? null } as GameEvent);
  }
}
