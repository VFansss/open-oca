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

import { aiAction, type AiTuning } from '../game/ai';
import type { Action, Director, GameEvent } from '../game/director';
import type { CardDef } from '../game/pack';
import type { Rng } from '../game/rng';

/** Seconds each kind of event holds the screen; from data/config.json's `timing` block. */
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
  /** How many times faster everything runs in turbo mode. */
  turboSpeed: number;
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
}

export type ControllerState = 'playing' | 'caughtUp' | 'done';

/** Paces a match for the screen. */
export class MatchController {
  private cursor = 0;
  private busy = 0;
  private think = 0;
  private viewLoop: number | undefined;
  private holding: GameEvent | null = null;
  private holdTotal = 0;
  /** Turbo mode: the screen and the AI run `turboSpeed` times faster (post-prototype request 2). */
  turbo = false;

  constructor(
    readonly director: Director,
    private readonly timing: Timing,
    private readonly ai: AiTuning,
    private readonly aiRng: Rng,
    private readonly sink: PlaybackSink,
  ) {}

  /** Where the controller is (see the table above). */
  get state(): ControllerState {
    if (this.busy > 0 || this.cursor < this.director.events.length) return 'playing';
    return this.director.phase === 'over' ? 'done' : 'caughtUp';
  }

  /** The loop the screen is showing: pass it to director.timeline(). */
  get viewLoopId(): number | undefined { return this.viewLoop; }

  /** True when the screen has caught up and a human seat must act. */
  get humanTurn(): boolean {
    return this.state === 'caughtUp' && this.director.actor?.controller === 'human';
  }

  /** The event holding the screen and its progress, or null when nothing holds it. */
  get hold(): Hold | null {
    if (this.busy <= 0 || !this.holding) return null;
    return { event: this.holding, total: this.holdTotal, elapsed: this.holdTotal - this.busy };
  }

  /** Ends the current hold at once: the next event comes on the next step. */
  skip(): void {
    this.busy = 0;
  }

  /** Advances by `dt` seconds of game time (`turboSpeed` times more in turbo mode). */
  step(realDt: number): void {
    const dt = this.turbo ? realDt * this.timing.turboSpeed : realDt;
    if (this.busy > 0) {
      this.busy = Math.max(0, this.busy - dt);
      if (this.busy > 0) return;
    }
    while (this.busy === 0 && this.cursor < this.director.events.length) {
      const e = this.director.events[this.cursor++];
      if (e.type === 'loopStarted') this.viewLoop = e.loopId ?? undefined;
      this.sink.show(e);
      this.busy = this.duration(e);
      this.holding = e;
      this.holdTotal = this.busy;
    }
    if (this.state !== 'caughtUp') return;
    const action = aiAction(this.director, this.aiRng, this.ai);
    if (!action) { this.think = 0; return; }
    this.think += dt;
    if (this.think >= this.timing.thinkSeconds) {
      this.think = 0;
      this.director.act(action);
    }
  }

  /**
   * A human seat's input. Ignored (returns false) while the screen is still playing,
   * when no human must act, or when the action does not match what the director waits for.
   */
  humanAct(action: Action): boolean {
    if (!this.humanTurn) return false;
    const want = { roll: 'awaitRoll', choose: 'awaitChoice', ack: 'awaitAck' }[action.type];
    if (this.director.phase !== want) return false;
    const card = this.director.pendingCard;
    if (action.type === 'choose' && (!card?.options || action.option < 0 || action.option >= card.options.length)) return false;
    this.director.act(action);
    return true;
  }

  /** How long an event holds the screen, in seconds. */
  duration(e: GameEvent): number {
    const t = this.timing;
    switch (e.type) {
      case 'moved': return e.path.length * t.hopSeconds;
      case 'rolled': return t.rollSeconds;
      case 'card': {
        const base = this.director.events.some(x => x.seq < e.seq && x.type === 'loopStarted' && x.loopId === e.loopId && x.kind === 'director')
          ? t.directorCardSeconds : t.cardSeconds;
        return Math.max(base, readingSeconds(e.card, t));
      }
      case 'loopStarted': return t.loopSeconds;
      case 'attribute': return t.attributeSeconds;
      case 'matchOver': return t.endSeconds;
      case 'tile': case 'skipped': case 'stuck': case 'trapped': case 'released': case 'bankrupt':
      case 'finished': case 'reroll': case 'skipNext': case 'chainStopped': case 'chose':
        return t.eventSeconds;
      default: return 0;
    }
  }
}

/** The time to read a card (title, text and option labels) at the reading speed, plus the extra time. */
export function readingSeconds(card: CardDef, t: Timing): number {
  const text = [card.title, card.text, ...(card.options ?? []).map(o => o.label)].join(' ');
  const words = text.split(/\s+/).filter(w => w.length > 0).length;
  return words / t.readingWordsPerSecond + t.readingExtraSeconds;
}
