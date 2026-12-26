// The ghost challenge on this page (GDD 33, ADR-0015): it draws a new challenge or opens one
// received, keeps the one being played, sends the result and sends it again until the server has
// it. main.ts draws the screens from what this reports. The rules are in src/game/ghost, the
// calls in src/play/ghost-client.ts, the browser's memory in src/play/ghost-store.ts.

import type { GameEvent } from './game/director';
import { answersOf, challengeSetup, compareRows, drawQuestions, questionsCheck, rightAnswers, type Challenge } from './game/ghost';
import { parseSetupCode, type Pack, type Setup } from './game/pack';
import { mayWorkLater, type GhostClient, type GhostNew, type GhostPlayer, type GhostRow, type GhostRun, type GhostTrouble, type GhostView } from './play/ghost-client';
import type { GhostEntry, GhostStore } from './play/ghost-store';

/** A challenge being played. */
export interface Race {
  /** The code, or null for who is launching a new one. */
  readonly code: string | null;
  readonly setup: Setup;
  readonly challenge: Challenge;
  readonly check: string;
  /** Who ran it before: the ghosts. Empty for who launches. */
  readonly runs: readonly GhostRun[];
  readonly player: GhostPlayer;
  /** ADR-0015 decision 13: played with a seed from the address, it is nobody's challenge. */
  readonly practice: boolean;
}

/** How a finished challenge is doing. */
export interface GhostResult {
  /** On its way, waiting for the server to answer, on the leaderboard, or with no leaderboard to go in. */
  readonly state: 'sending' | 'unsent' | 'done' | 'lost' | 'practice';
  /** Why it is `unsent` or `lost`. */
  readonly why: GhostTrouble | null;
  /** The entry in "Your challenges". */
  readonly id: string;
  readonly setup: string;
  readonly challenge: Challenge;
  readonly code: string | null;
  readonly expires: number;
  /** The leaderboard; before the server answers, your row alone. */
  readonly board: readonly GhostRow[];
}

/** A challenge received or reopened. */
export interface GhostOpen {
  readonly code: string;
  readonly state: 'reading' | 'ready' | 'starting' | 'error';
  readonly why: GhostTrouble | null;
  readonly view: GhostView | null;
}

/** Why a challenge can only be read here (ADR-0015 decision 10). */
export type Unplayable = 'pack_missing' | 'pack_changed';

/** What the page gives. */
export interface ChallengesPage {
  readonly gameVersion: string;
  readonly lifeMs: number;
  readonly retryMs: number;
  now(): number;
  /** Runs `f` after `ms`. */
  later(f: () => void, ms: number): void;
  /** Something a screen shows has changed. */
  onChange(): void;
}

/** After a "not today" the result goes again this many times less often. */
const SLOW_RETRY = 20;

/** The challenges of this page: one received or reopened, one being played, one just finished. */
export class Challenges {
  /** The challenge received or reopened, on screen. */
  open: GhostOpen | null = null;
  /** The last one finished, on the results screen. */
  result: GhostResult | null = null;
  private sending = false;
  private waiting = false;

  constructor(private readonly client: GhostClient, private readonly store: GhostStore, private readonly page: ChallengesPage) {}

  /** GDD 33 rule 2: a new challenge on `setup`, its questions drawn with `seed`. */
  launch(pack: Pack, setup: Setup, seed: number, who: Omit<GhostPlayer, 'guid'>, practice: boolean): Race {
    const challenge: Challenge = { setup: setup.code, questions: drawQuestions(setup, seed) };
    const check = questionsCheck(pack, challenge);
    if (check === null) throw new Error('challenges: the questions drawn do not fit their own Setup');
    this.result = null;
    return { code: null, setup, challenge, check, runs: [], player: { guid: this.store.guid, ...who }, practice };
  }

  /** GDD 33 rule 7: reads the challenge `code` for its screen. */
  async read(code: string): Promise<void> {
    this.set({ code, state: 'reading', why: null, view: null });
    const r = await this.client.board(code, this.store.guid);
    if (this.open?.code !== code) return; // another one, or none, since
    if ('why' in r) { this.set({ code, state: 'error', why: r.why, view: null }); return; }
    this.remember(r.value);
    this.set({ code, state: 'ready', why: null, view: r.value });
  }

  /** The screen of the challenge received is closed. */
  closeOpen(): void { this.open = null; }

  /** Why the challenge on screen cannot be played with `pack`, or null when it can. */
  unplayable(view: GhostView, pack: Pack | undefined): Unplayable | null {
    if (!pack || !challengeSetup(pack, view.setup)) return 'pack_missing';
    return questionsCheck(pack, view) === view.check ? null : 'pack_changed';
  }

  /**
   * GDD 33 rule 8: "Play". The server is told at once, and from its answer on the attempt is
   * used: the race to play, or null (the screen says why, and with no answer the attempt stays).
   */
  async accept(pack: Pack, who: Omit<GhostPlayer, 'guid'>): Promise<Race | null> {
    const o = this.open, view = o?.view;
    if (!o || !view || o.state !== 'ready') return null;
    const setup = challengeSetup(pack, view.setup), check = questionsCheck(pack, view);
    if (!setup || check !== view.check) return null;
    const player: GhostPlayer = { guid: this.store.guid, ...who };
    this.set({ ...o, state: 'starting', why: null });
    const r = await this.client.start(o.code, player, view.questions.length);
    if ('why' in r) {
      // Another tab, or this browser before its memory was cleared, has used the attempt: the leaderboard says so.
      if (r.why === 'already_played' || r.why === 'full' || r.why === 'not_found') { await this.read(o.code); this.refused(o.code, r.why); }
      else if (this.open?.code === o.code) this.set({ ...o, state: 'ready', why: r.why });
      return null;
    }
    this.store.put({
      id: o.code, code: o.code, launched: false, setup: view.setup, questions: view.questions.length, expires: view.expires,
      state: 'started', score: 0, ms: 0, place: null, players: null,
    });
    if (this.open?.code !== o.code) return null; // left meanwhile: the attempt is used, as if the page had been closed
    this.open = null;
    this.result = null;
    return { code: o.code, setup, challenge: { setup: view.setup, questions: view.questions }, check, runs: r.value, player, practice: false };
  }

  /** The end of a race: what was answered, read from the match's log, and how long each answer took. */
  finish(race: Race, log: readonly GameEvent[], ms: readonly number[]): void {
    const { ok, moves } = answersOf(log), at = this.page.now(), score = rightAnswers(ok), total = ms.reduce((a, b) => a + b, 0);
    const row: GhostRow = {
      name: race.player.name, figure: race.player.figure, done: true, score, ms: total, at, you: true, ...(race.code === null ? { by: true as const } : {}), answers: { ok, moves, ms },
    };
    const id = race.code ?? `new-${at}`, was = race.code === null ? undefined : this.store.entry(id);
    const expires = was?.expires ?? at + this.page.lifeMs;
    this.result = {
      state: race.practice ? 'practice' : 'sending', why: null, id, setup: race.challenge.setup, challenge: race.challenge, code: race.code, expires, board: [row],
    };
    if (race.practice) { this.page.onChange(); return; }
    const body: GhostNew = {
      ...race.player, game: this.page.gameVersion.split('.').slice(0, 2).join('.'), setup: race.challenge.setup, questions: race.challenge.questions, check: race.check, moves, ms,
    };
    this.store.put({
      id, code: race.code, launched: race.code === null, setup: race.challenge.setup, questions: race.challenge.questions.length, expires,
      state: 'unsent', score, ms: total, place: null, players: null, unsent: race.code === null ? { new: body } : { finish: { moves, ms } },
    });
    this.page.onChange();
    void this.flush();
  }

  /**
   * GDD 33 AC-11: sends what the server has not taken yet, oldest first; what may still work goes
   * again by itself after a while. Called at the start, when the network is back, and on "Try again".
   */
  async flush(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    let again: GhostTrouble | null = null;
    try {
      for (const e of this.store.entries.filter(x => x.state === 'unsent').reverse()) {
        const why = await this.send(e);
        if (why && mayWorkLater(why)) { again = why; break; }
      }
    } finally { this.sending = false; }
    if (again === null || again === 'no_server' || this.waiting) return;
    this.waiting = true;
    this.page.later(() => { this.waiting = false; void this.flush(); }, this.page.retryMs * (again === 'unreachable' || again === 'rate' ? 1 : SLOW_RETRY));
  }

  // ── Internals ────────────────────────────────────────────────────────────────────

  private set(o: GhostOpen): void {
    this.open = o;
    this.page.onChange();
  }

  /** The leaderboard read again after a refusal, with the refusal under it. */
  private refused(code: string, why: GhostTrouble): void {
    const o = this.open;
    if (o?.code === code && o.state === 'ready') this.set({ ...o, why });
  }

  /** Sends one result; gives why it did not go. */
  private async send(e: GhostEntry): Promise<GhostTrouble | null> {
    const u = e.unsent!, shown = (): boolean => this.result?.id === e.id;
    if ('new' in u) {
      const r = await this.client.create(u.new);
      if ('why' in r) return this.notSent(e, r.why);
      const { unsent: _sent, ...rest } = e;
      this.store.replace(e.id, { ...rest, id: r.value.code, code: r.value.code, expires: r.value.expires, state: 'done', place: 1, players: 1 });
      if (shown()) this.result = { ...this.result!, state: 'done', why: null, id: r.value.code, code: r.value.code, expires: r.value.expires };
    } else {
      const r = await this.client.finish(e.code!, this.store.guid, u.finish);
      if ('why' in r) return this.notSent(e, r.why);
      this.remember(r.value);
      if (shown()) this.result = { ...this.result!, state: 'done', why: null, expires: r.value.expires, board: r.value.board };
      if (this.open?.code === e.code && this.open?.view) this.open = { ...this.open, why: null, view: r.value };
    }
    this.page.onChange();
    return null;
  }

  private notSent(e: GhostEntry, why: GhostTrouble): GhostTrouble {
    const later = mayWorkLater(why);
    if (!later) { const { unsent: _gone, ...rest } = e; this.store.put({ ...rest, state: 'lost' }); }
    if (this.result?.id === e.id) this.result = { ...this.result, state: later ? 'unsent' : 'lost', why };
    this.page.onChange();
    return why;
  }

  /** Keeps a leaderboard's news in "Your challenges", when you are on it. */
  private remember(view: GhostView): void {
    const you = view.board.find(r => r.you);
    if (!you) return;
    const had = this.store.entry(view.code);
    if (had?.state === 'unsent' && !you.done) return; // your result is still here, on its way
    const ranked = [...view.board].sort(compareRows), players = view.board.filter(r => r.done).length;
    this.store.put({
      id: view.code, code: view.code, launched: you.by === true, setup: view.setup, questions: view.questions.length, expires: view.expires,
      state: you.done ? 'done' : 'started', score: you.score, ms: you.ms, place: you.done ? ranked.indexOf(you) + 1 : null, players,
    });
  }
}

/** The pack, Ruleset and theme a setup code names, or null when it is not one. */
export function challengeOf(setup: string): { readonly pack: { readonly id: string; readonly version: string }; readonly ruleset: string; readonly theme: string } | null {
  const c = parseSetupCode(setup);
  return c ? { pack: c.pack, ruleset: c.choice.ruleset, theme: c.choice.theme } : null;
}
