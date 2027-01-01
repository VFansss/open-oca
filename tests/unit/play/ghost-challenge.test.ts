// The ghost challenge around the match (GDD 33): the question's real clock and the step with no
// die (rules 4–5), the calls to the server, the browser's memory, the leaderboard's lines and the
// verdict worked out a slice at a time (AC-04, AC-07, AC-09, AC-14; ADR-0015 decisions 2, 6–8, 15).

import { describe, expect, it } from 'vitest';
import { config } from '../../../src/config';
import { Director } from '../../../src/game/director';
import { challengeQuestions, drawQuestions } from '../../../src/game/ghost';
import { resolveSetup, textIn, type Text } from '../../../src/game/pack';
import { makeRng } from '../../../src/game/rng';
import { answerTime, boardLines, daysLeft, ghostPawn, ghostsOnBoard, pawnKept } from '../../../src/play/ghost-board';
import { ghostCodeFrom, GhostClient, ghostLink, hashGhost, mayWorkLater, type GhostRow, type GhostRun } from '../../../src/play/ghost-client';
import { GhostFit } from '../../../src/play/ghost-fit';
import { GHOSTS_KEY, GhostStore, newGuid, type GhostEntry } from '../../../src/play/ghost-store';
import { MatchController } from '../../../src/play/match-controller';
import { realWatch } from '../../../src/play/stopwatch';
import { classicPack } from '../game/fixtures';
import { question, quizPack } from '../game/quiz-fixture';

const DT = 1 / 60;
const pack = classicPack();
const en = (t: Text): string => textIn(t, 'en', 'en');

/** A challenge of openoca on a controller whose real time is `t.ms`. */
function playing() {
  const setup = resolveSetup(pack, { ruleset: 'quiz-challenge', theme: 'openoca', players: 1 });
  const d = new Director({ pack: setup.pack, players: [{ id: 'p0', name: 'Lia', controller: 'human' }], seed: 3, matchId: 'm', questions: drawQuestions(setup, 3) });
  d.start();
  const t = { ms: 0 };
  const c = new MatchController(d, config.timing, en, config.ai, makeRng(1), { show: () => {} });
  c.race = () => { const at = t.ms; return () => t.ms - at; };
  const run = (seconds: number): void => { for (let i = 0; i < seconds * 60; i++) { t.ms += DT * 1000; c.step(DT); } };
  const toQuestion = (): void => { for (let i = 0; i < 6000 && !(c.humanTurn && d.pendingQuestion && c.answerClock); i++) run(DT); };
  toQuestion();
  return { c, d, t, run, toQuestion };
}

describe('the pace of a challenge (GDD 33 rules 4–5)', () => {
  it('AC-01: the pawn steps by itself, and the die takes no time', () => {
    const { c, d } = playing();
    expect(d.log.filter(e => e.type === 'rolled')).toHaveLength(1);
    expect(c.duration(d.log.find(e => e.type === 'rolled')!)).toBe(0);
    expect(d.pendingQuestion).not.toBeNull();
  });

  it('G1: an answer takes the time from its question on screen to the choice; between questions nothing counts', () => {
    const { c, d, run, toQuestion } = playing();
    run(4);
    expect(c.answeringMs).toBeCloseTo(4000, -2);
    expect(c.humanAct({ type: 'choose', by: 'p0', option: 0 })).toBe(true);
    const first = c.answeringMs;
    toQuestion();
    expect(c.answeringMs - first).toBeLessThan(40);
    run(2);
    c.humanAct({ type: 'choose', by: 'p0', option: 1 });
    expect(c.answerTimes).toHaveLength(2);
    expect(c.answerTimes[0]).toBeCloseTo(4000, -2);
    expect(c.answerTimes[1]).toBeCloseTo(2000, -2);
    expect(c.answerTimes.every(Number.isInteger)).toBe(true);
    expect(d.log.filter(e => e.type === 'answered')).toHaveLength(2);
  });

  it('AC-04: five seconds in the pause menu or behind a hidden tab count, and can run the time out', () => {
    const paused = playing();
    paused.t.ms += 5000;
    paused.c.tickPaused();
    expect(paused.c.answerClock!.left).toBeCloseTo(paused.c.answerClock!.total - 5, 0);
    paused.t.ms += 60_000;
    paused.c.tickPaused();
    expect(paused.d.log.find(e => e.type === 'answered')).toMatchObject({ index: null, correct: false });
    // A time run out counts whole, however long the tab was hidden.
    expect(paused.c.answerTimes).toEqual([Math.round(paused.c.answerClock!.total * 1000)]);

    // Back from a hidden tab the tap can come before the next step: too late all the same.
    const hidden = playing();
    hidden.t.ms += 60_000;
    expect(hidden.c.humanAct({ type: 'choose', by: 'p0', option: 0 })).toBe(false);
    expect(hidden.d.log.find(e => e.type === 'answered')).toMatchObject({ index: null });
    expect(hidden.c.answerTimes).toHaveLength(1);
  });

  it('a clock that sleeps with the phone, or one moved back, gives no time to think', () => {
    let steady = 100, wall = 5000;
    const elapsed = realWatch(() => steady, () => wall)();
    wall += 8000; // the phone slept: only the wall clock went on
    expect(elapsed()).toBe(8000);
    steady += 9000; wall -= 100_000; // the clock was moved back
    expect(elapsed()).toBe(9000);
  });

  it('any other match keeps its own clock: a pause stops it', () => {
    const { c } = playing();
    c.race = null;
    const left = c.answerClock!.left;
    c.tickPaused();
    expect(c.answerClock!.left).toBe(left);
  });
});

const GUID = '11111111-2222-4333-8444-555555555555';
const questions = Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, order: [0, 1, 2, 3] }));
const view = {
  code: 'K7Q2MF', game: '1.4', setup: 'openoca@1.0.0:quiz:quiz-challenge:openoca:p1~0a1b2c3d', questions, check: '0123456789abcdef', created: 1, expires: 2,
  board: [{ name: 'Anna', figure: '', done: true, score: 3, ms: 900, at: 5, by: true, answers: { ok: '11100', moves: '0001-', ms: [100, 200, 300, 200, 100] } }],
};
const answering = (status: number, body: unknown): GhostClient =>
  new GhostClient('https://s.example/', 1000, () => Promise.resolve(new Response(JSON.stringify(body), { status })));

describe('the calls to the server (ADR-0015 decisions 6–9)', () => {
  it('sends to the right route and reads a leaderboard back', async () => {
    const calls: string[] = [];
    const client = new GhostClient('https://s.example/', 1000, (u, o) => { calls.push(`${o!.method} ${String(u)} ${String(o!.body)}`); return Promise.resolve(new Response(JSON.stringify(view))); });
    expect(await client.board('K7Q2MF', GUID)).toEqual({ value: view });
    expect(calls).toEqual([`POST https://s.example/ghosts/K7Q2MF/board {"guid":"${GUID}"}`]);
  });

  it('says why the server refused, and never trusts what it sends', async () => {
    expect(await answering(409, { refused: 'already_played' }).start('K7Q2MF', { guid: GUID, name: 'A', figure: '' }, 5)).toEqual({ why: 'already_played' });
    expect(await answering(404, { refused: 'made_up' }).board('K7Q2MF', GUID)).toEqual({ why: 'unreachable' });
    for (const bad of [{ ...view, code: 'ABCDEF' }, { ...view, setup: 'x' }, { ...view, board: [{ ...view.board[0], score: 6 }] }, { ...view, board: [{ ...view.board[0], answers: { ok: '1', moves: '0', ms: [1] } }] }, 'text', null]) {
      expect(await answering(200, bad).board('K7Q2MF', GUID)).toEqual({ why: 'unreachable' });
    }
    // Ghosts with other questions than the challenge's are no ghosts.
    expect(await answering(200, { runs: [{ name: 'A', figure: '', ok: '11', ms: [1, 2], at: 1 }] }).start('K7Q2MF', { guid: GUID, name: 'A', figure: '' }, 5)).toEqual({ why: 'unreachable' });
    expect(await new GhostClient('', 1000).board('K7Q2MF', GUID)).toEqual({ why: 'no_server' });
    expect(await new GhostClient('https://s.example', 1000, () => Promise.reject(new Error('off'))).board('K7Q2MF', GUID)).toEqual({ why: 'unreachable' });
  });

  it('knows a no for now from a no for good', () => {
    expect((['unreachable', 'rate', 'per_day', 'daily', 'total'] as const).every(mayWorkLater)).toBe(true);
    expect((['not_found', 'already_played', 'time', 'bad_request', 'full'] as const).some(mayWorkLater)).toBe(false);
  });

  it('reads a code from the address, from a link or typed, and writes the link with the pack only when it is needed', () => {
    expect(hashGhost('#ghost=k7q-2mf')).toBe('K7Q2MF');
    expect(hashGhost('#room=K7Q2MF')).toBeNull();
    expect(hashGhost('#ghost=<script>')).toBeNull();
    expect(ghostCodeFrom(' https://x.example/oca/?pack=a#ghost=K7Q2MF ')).toBe('K7Q2MF');
    expect(ghostCodeFrom('hello')).toBeNull();
    expect(ghostLink('https://x.example/oca/?lang=it&manual=1#ghost=AAAAAA', 'K7Q2MF', null)).toBe('https://x.example/oca/#ghost=K7Q2MF');
    expect(ghostLink('https://x.example/oca/?relay=http://h:1', 'K7Q2MF', 'other')).toBe('https://x.example/oca/?pack=other&relay=http%3A%2F%2Fh%3A1#ghost=K7Q2MF');
    expect(ghostLink('https://x.example/oca/?packUrl=https://p.example/k/a.zip', 'K7Q2MF', null)).toBe('https://x.example/oca/?packUrl=https%3A%2F%2Fp.example%2Fk%2Fa.zip#ghost=K7Q2MF');
    expect(ghostLink('https://x.example/oca/?packUrl=https://p.example/k/a.zip', 'K7Q2MF', 'other')).toBe('https://x.example/oca/?pack=other#ghost=K7Q2MF');
  });
});

/** A browser storage in memory. */
function storage(): { data: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void } {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
}
const bytes = (seed: number) => (n: number): Uint8Array => Uint8Array.from({ length: n }, (_, i) => (i * 37 + seed) % 256);
const entry = (id: string, more: Partial<GhostEntry> = {}): GhostEntry =>
  ({ id, code: id, launched: false, setup: view.setup, questions: 5, expires: 1000, state: 'done', score: 3, ms: 900, place: 2, players: 4, ...more });

describe('what the browser remembers (GDD 33 rules 8 and 12)', () => {
  it('makes one GUID, the server takes its shape, and keeps it across visits and tabs', () => {
    const s = storage();
    const first = new GhostStore(s, () => 0, bytes(1)).guid;
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new GhostStore(s, () => 0, bytes(9)).guid).toBe(first);
    expect(newGuid(bytes(2))).not.toBe(newGuid(bytes(3)));
  });

  it('two tabs do not write over each other, and an expired challenge goes', () => {
    const s = storage();
    let now = 0;
    const a = new GhostStore(s, () => now, bytes(1)), b = new GhostStore(s, () => now, bytes(2));
    a.put(entry('AAAAAA'));
    b.put(entry('BBBBBB', { expires: 5000 }));
    a.put(entry('AAAAAA', { place: 1 }));
    expect(a.entries.map(e => [e.id, e.place])).toEqual([['BBBBBB', 2], ['AAAAAA', 1]]);
    a.replace('AAAAAA', entry('CCCCCC'));
    expect(b.entries.map(e => e.id)).toEqual(['BBBBBB', 'CCCCCC']);
    now = 2000;
    expect(a.entries.map(e => e.id)).toEqual(['BBBBBB']);
  });

  it('a memory that is broken, blocked or missing keeps the game going', () => {
    const s = storage();
    s.data.set(GHOSTS_KEY, '{"version":1,"guid":"x"');
    const broken = new GhostStore(s, () => 0, bytes(1));
    broken.put(entry('AAAAAA'));
    expect(broken.entries).toHaveLength(1);
    const saved = JSON.parse(s.data.get(GHOSTS_KEY)!) as { entries: unknown[] };
    saved.entries.push({ id: 1 }, null, { ...entry('BBBBBB'), state: 'unsent' });
    s.data.set(GHOSTS_KEY, JSON.stringify(saved));
    expect(broken.entries.map(e => e.id)).toEqual(['AAAAAA']);
    for (const store of [null, { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }]) {
      const none = new GhostStore(store, () => 0, bytes(1));
      none.put(entry('AAAAAA'));
      expect(none.entries).toHaveLength(1);
      expect(none.guid).toBe(none.guid);
    }
  });
});

describe('the leaderboard on screen (GDD 33 rule 10, G1)', () => {
  const small = quizPack(docs => {
    docs['modes/quiz/questions.json'] = ['history', 'science'].flatMap(c => Array.from({ length: 6 }, (_, i) => question(`${c}-${i}`, c)));
    docs['rulesets/dare.json'] = { id: 'dare', name: 'Dare', mode: 'quiz', ghost_challenge: { questions: 5 } };
  });
  const setup = resolveSetup(small, { ruleset: 'dare', theme: small.rulesets.get('dare')!.themes[0], players: 1 });
  const challenge = { setup: setup.code, questions: drawQuestions(setup, 1) };
  const row = (name: string, more: Partial<GhostRow>): GhostRow => ({ name, figure: '', done: true, score: 0, ms: 0, at: 0, ...more });

  it('AC-07: more right answers first, then less time; "Not finished" last, with no place', () => {
    const lines = boardLines([row('half', { done: false, at: 1 }), row('slow', { score: 4, ms: 900 }), row('fast', { score: 4, ms: 800, you: true }), row('best', { score: 5, ms: 5000, by: true })], challenge, [], en);
    expect(lines.map(l => [l.place, l.name])).toEqual([[1, 'best'], [2, 'fast'], [3, 'slow'], [null, 'half']]);
    expect(lines.every(l => l.answers === null)).toBe(true);
  });

  it('shows what was answered, the right answer of a wrong one, the time run out and a question that is gone', () => {
    const qs = challengeQuestions(small, challenge);
    expect(qs.map(q => q?.id)).toEqual(challenge.questions.map(q => q.id));
    const right = challenge.questions[0].order.indexOf(0), wrong = challenge.questions[1].order.indexOf(2);
    const [line] = boardLines([row('me', { answers: { ok: '10000', moves: `${right}${wrong}-00`, ms: [1, 2, 3, 4, 5] } })], challenge, [qs[0], qs[1], qs[2], null, qs[4]], en);
    const read = (t: Text): string => en(t), a = line.answers!;
    expect(a[0]).toEqual({ question: read(qs[0]!.text), given: read(qs[0]!.answers[0]), timedOut: false, right: null, ok: true, ms: 1 });
    expect(a[1]).toMatchObject({ given: read(qs[1]!.answers[2]), right: read(qs[1]!.answers[0]), ok: false });
    expect(a[2]).toMatchObject({ given: null, timedOut: true });
    expect(a[3]).toMatchObject({ question: null, given: null, timedOut: false, right: null });
  });

  it('writes times and days', () => {
    expect([answerTime(0), answerTime(42_390), answerTime(65_000, ','), answerTime(600_000)]).toEqual(['0:00.0', '0:42.3', '1:05,0', '10:00.0']);
    const day = 86_400_000;
    expect([daysLeft(21 * day, 0), daysLeft(day + 1, 0), daysLeft(1, 0), daysLeft(0, 5)]).toEqual([21, 2, 1, 1]);
  });
});

describe('who runs beside you (GDD 33 rule 9)', () => {
  const run = (name: string, ok: string, each: number, by = false): GhostRun => ({ name, figure: 'arch-0', ok, ms: [...ok].map(() => each), at: 0, ...(by ? { by: true as const } : {}) });

  it('the launcher always, then the best of the others, as many as fit on a tile', () => {
    const runs = [run('slow', '111', 900), run('worst', '000', 100), run('launcher', '000', 9000, true), run('best', '111', 500), run('middle', '110', 100)];
    expect(ghostsOnBoard(runs, 4).map(r => r.name)).toEqual(['launcher', 'best', 'slow', 'middle']);
    expect(ghostsOnBoard([], 4)).toEqual([]);
    expect(runs[0].name).toBe('slow'); // the server's list is left as it came
  });

  it('a yard of six pawns has room for yours and all the ghosts', () => {
    expect(config.ghost.maxOnBoard).toBeLessThanOrEqual(5);
  });

  it('wears the pawn its player had: a pack figure, one of the game, or the pack\'s first where this pack has not got it', () => {
    expect(pawnKept('mamma', 2)).toBe('mamma');
    expect(pawnKept(null, 2)).toBe('arch-2');
    expect(ghostPawn('mamma', ['oca', 'mamma'], 6)).toEqual({ styleIndex: 0, figure: 'mamma' });
    expect(ghostPawn('arch-2', ['oca', 'mamma'], 6)).toEqual({ styleIndex: 2 });
    expect(ghostPawn('arch-8', [], 6)).toEqual({ styleIndex: 2 });
    expect(ghostPawn('gone', ['oca', 'mamma'], 6)).toEqual({ styleIndex: 0, figure: 'oca' });
    expect(ghostPawn('', [], 6)).toEqual({ styleIndex: 0 });
  });
});

describe('the verdict in slices (ADR-0015 decisions 2–3)', () => {
  const limits = { ...config.ghost.limits, pairs: 50 };
  const memory = () => { const m = new Map<string, unknown>(); return { m, fit: (k: string) => m.get(k), setFit: (k: string, v: unknown) => void m.set(k, v) }; };

  it('comes after many short steps, is remembered, and another game version asks again', () => {
    const mem = memory();
    const fit = new GhostFit(mem, '1.4.0', config.ai, limits);
    fit.watch(pack);
    expect(fit.verdict(pack, 'quiz-challenge')).toBeNull();
    let clock = 0, steps = 1;
    // Each look at the clock is a millisecond: a slice of one ends after one pair.
    while (!fit.step(1, () => clock++)) steps++;
    expect(steps).toBeGreaterThanOrEqual(50);
    expect(fit.verdict(pack, 'quiz-challenge')).toMatchObject({ ok: true });
    expect(fit.warnings(pack, 'en')).toEqual([]);
    const again = new GhostFit(mem, '1.4.0', config.ai, limits);
    again.watch(pack);
    expect(again.step(1, () => 0)).toBe(false);
    expect(again.verdict(pack, 'quiz-challenge')).toMatchObject({ ok: true });
    expect(new GhostFit(mem, '1.5.0', config.ai, limits).verdict(pack, 'quiz-challenge')).toBeNull();
  });

  it('AC-14: a Ruleset that does not suit one is warned about, with its reason', () => {
    const odd = quizPack(docs => { docs['rulesets/free.json'] = { id: 'free', name: 'Free', mode: 'quiz', ghost_challenge: true }; });
    const fit = new GhostFit(memory(), '1.4.0', config.ai, limits);
    fit.watch(odd);
    while (!fit.step(1000, () => performance.now()));
    expect(fit.verdict(odd, 'free')!.ok).toBe(false);
    expect(fit.warnings(odd, 'en')).toHaveLength(1);
    expect(fit.warnings(odd, 'en')[0]).toContain('rulesets/free.json');
  });
});
