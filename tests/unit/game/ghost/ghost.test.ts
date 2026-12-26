// The ghost challenge's logic (design/gdd/ghost-challenge.md, GDD 33 AC-01–03, AC-07, AC-08, AC-14;
// ADR-0015, Validation Criteria), on the bundled pack and on small ones.
import { describe, expect, it } from 'vitest';
import { config } from '../../../../src/config';
import { Director, replay, verify, type Action, type DrawnQuestion } from '../../../../src/game/director';
import {
  answersOf, challengeSetup, compareRows, drawQuestions, ghostAt, ghostProblem, questionsCheck, rightAnswers,
  suitability, suitabilitySteps, TIMED_OUT, type Challenge, type GhostRow,
} from '../../../../src/game/ghost';
import { resolveSetup, type Pack } from '../../../../src/game/pack';
import { classicPack } from '../fixtures';
import { question, quizPack } from '../quiz-fixture';

const pack = classicPack();
const N = 12;
const limits = config.ghost.limits;

/** A challenge of openoca, drawn with `seed`. */
function challenge(p: Pack, seed: number, ruleset = 'quiz-challenge', theme = p.rulesets.get(ruleset)!.themes[0]): Challenge {
  const setup = resolveSetup(p, { ruleset, theme, players: 1 });
  return { setup: setup.code, questions: drawQuestions(setup, seed) };
}

/** Moves that answer every question right, or wrong, by the character of `ok`. */
const movesFor = (c: Challenge, ok: string): string =>
  c.questions.map((q, i) => String(ok[i] === '1' ? q.order.indexOf(0) : q.order.indexOf(1))).join('');

/** A challenge played from the answers given, up to its end; null when the pack cannot play it or the answers do not fit it. */
function replayGhost(pack: Pack, g: Challenge & { readonly moves: string }): Director | null {
  const setup = challengeSetup(pack, g.setup), by = 'p1';
  if (!setup || questionsCheck(pack, g) === null || g.moves.length !== g.questions.length) return null;
  const d = new Director({ pack: setup.pack, players: [{ id: by, name: by, controller: 'human' }], seed: 0, matchId: 'ghost', questions: g.questions });
  d.start();
  let i = 0;
  const move = (): Action => {
    if (d.phase === 'await_roll') return { type: 'roll', by };
    if (d.phase !== 'await_choice') return { type: 'ack', by };
    const m = g.moves[i++];
    return m === TIMED_OUT ? { type: 'timeout' } : { type: 'choose', by, option: m >= '0' && m <= '9' ? Number(m) : -1 };
  };
  while (d.phase !== 'over') if (i > g.moves.length || !d.act(move())) return null;
  return i === g.moves.length ? d : null;
}

/** The questions as the player saw them, with the order of the answers. */
const seen = (d: Director): DrawnQuestion[] => d.log.flatMap(e => (e.type === 'questionDrawn' ? [{ id: e.questionId, order: [...e.order] }] : []));

/** The small quiz pack with a challenge of five questions and `more` questions besides the twelve. */
function smallPack(change?: (questions: ReturnType<typeof question>[]) => void): Pack {
  return quizPack(docs => {
    const questions = ['history', 'science'].flatMap(c => Array.from({ length: 6 }, (_, i) => question(`${c}-${i}`, c)));
    change?.(questions);
    docs['modes/quiz/questions.json'] = questions;
    docs['rulesets/dare.json'] = { id: 'dare', name: 'Dare', mode: 'quiz', ghost_challenge: { questions: 5 } };
  });
}

describe('a challenge of questions (GDD 33 rules 2–4)', () => {
  it('AC-01: twelve tiles, twelve questions, two per category, and the end right after the last', () => {
    const c = challenge(pack, 7);
    const d = replayGhost(pack, { ...c, moves: movesFor(c, '1'.repeat(N)) })!;
    expect(d.boardLength).toBe(N);
    expect(seen(d)).toEqual(c.questions);
    expect(new Set(c.questions.map(q => q.id)).size).toBe(N);
    const cats = d.log.flatMap(e => (e.type === 'questionDrawn' ? [e.category] : []));
    expect(cats).toEqual([...pack.modes.get('quiz')!.categories, ...pack.modes.get('quiz')!.categories].map(x => x.id));
    expect(d.log.at(-1)).toMatchObject({ type: 'matchOver', reason: 'win', round: N });
    expect(d.players[0].pos).toBe(N);
    expect(d.log.filter(e => e.type === 'eventDrawn' || e.type === 'questionSkipped' || e.type === 'reroll')).toEqual([]);
    expect(d.log.flatMap(e => (e.type === 'rolled' ? [e.total] : []))).toEqual(Array(N).fill(1));
  });

  it('AC-02: the same questions in the same order whatever is answered, on 50 challenges', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const c = challenge(pack, seed);
      for (const ok of ['1'.repeat(N), '0'.repeat(N), '10'.repeat(N / 2)]) {
        const d = replayGhost(pack, { ...c, moves: movesFor(c, ok) })!;
        expect(seen(d)).toEqual(c.questions);
        expect(answersOf(d.log)).toEqual({ ok, moves: movesFor(c, ok) });
      }
      const late = replayGhost(pack, { ...c, moves: '-'.repeat(N) })!;
      expect(answersOf(late.log)).toEqual({ ok: '0'.repeat(N), moves: '-'.repeat(N) });
    }
  });

  it('ADR-0015 decision 11: the match of a challenge on a fixed pack ends on its pinned hash (a change here is a new minor)', () => {
    const p = smallPack();
    const c: Challenge = { setup: challenge(p, 1, 'dare').setup, questions: ['history-0', 'science-0', 'history-1', 'science-1', 'history-2'].map((id, i) => ({ id, order: [i % 4, (i + 1) % 4, (i + 2) % 4, (i + 3) % 4] })) };
    const d = replayGhost(p, { ...c, moves: '031-0' })!; // right, right, wrong, out of time, right
    expect(answersOf(d.log)).toEqual({ ok: '11001', moves: '031-0' });
    expect(d.log.at(-1)!.h).toBe('4989cb70991995b7');
  });

  it('two challenges ask different questions', () => {
    expect(challenge(pack, 1).questions).not.toEqual(challenge(pack, 2).questions);
  });

  it('a challenge\'s match is recorded with its questions and replays to the same log', () => {
    const c = challenge(pack, 3);
    const setup = challengeSetup(pack, c.setup)!;
    const d = new Director({ pack: setup.pack, players: [{ id: 'me', name: 'Me', controller: 'human' }], seed: 9, matchId: 'm', setup: setup.code, questions: c.questions });
    d.start();
    while (d.phase !== 'over') d.act(d.phase === 'await_roll' ? { type: 'roll', by: 'me' } : { type: 'choose', by: 'me', option: 0 });
    const record = JSON.parse(JSON.stringify(d.record('0.3.0')));
    expect(record.config.questions).toEqual(c.questions);
    expect(replay(pack, record).log).toEqual(d.log);
    expect(verify(pack, record, d.log)).toEqual({ ok: true });
    record.config.questions[0].order.reverse();
    expect(verify(pack, record, d.log).ok).toBe(false);
  });

  it('a match without questions keeps its record as it always was', () => {
    const setup = resolveSetup(pack, { ruleset: 'quiz', theme: 'classic', players: 1 });
    const d = new Director({ pack: setup.pack, players: [{ id: 'me', name: 'Me', controller: 'human' }], seed: 9, matchId: 'm' });
    expect(d.record('0.3.0').config).not.toHaveProperty('questions');
  });

  it('a list with a question of another category stops the match instead of asking it', () => {
    const c = challenge(pack, 3);
    const setup = challengeSetup(pack, c.setup)!;
    const d = new Director({ pack: setup.pack, players: [{ id: 'me', name: 'Me', controller: 'human' }], seed: 9, matchId: 'm', questions: [c.questions[1]] });
    d.start();
    expect(() => d.act({ type: 'roll', by: 'me' })).toThrow(/not one of category/);
  });
});

describe('a challenge in a pack that changed (AC-03)', () => {
  const before = smallPack();
  const c = challenge(before, 4, 'dare');
  const check = questionsCheck(before, c)!;
  const asked = c.questions[0].id;

  it('a new question leaves it as it was', () => {
    const after = smallPack(qs => { qs.unshift(question('history-new', 'history')); });
    expect(after.hash).not.toBe(before.hash);
    expect(questionsCheck(after, c)).toBe(check);
    expect(seen(replayGhost(after, { ...c, moves: movesFor(c, '11111') })!)).toEqual(c.questions);
  });

  it('one of its questions changed, or gone: another check, or none', () => {
    const edit = (f: (q: ReturnType<typeof question>) => void) => smallPack(qs => { f(qs.find(q => q.id === asked)!); });
    expect(questionsCheck(edit(q => { q.text = 'Altra?'; }), c)).not.toBe(check);
    expect(questionsCheck(edit(q => { q.answers[0] = 'diversa'; }), c)).not.toBe(check);
    const gone = smallPack(qs => { qs.splice(qs.findIndex(q => q.id === asked), 1); });
    expect(questionsCheck(gone, c)).toBeNull();
    expect(replayGhost(gone, { ...c, moves: movesFor(c, '11111') })).toBeNull();
  });

  it('the check reads the base language only', () => {
    const en = questionsCheck(pack, challenge(pack, 1));
    expect(en).toMatch(/^[0-9a-f]{16}$/);
    // Another theme: the same questions, the same check.
    const japan = challenge(pack, 1, 'quiz-challenge', 'japan').setup;
    expect(japan).toContain(':japan:');
    expect(questionsCheck(pack, { ...challenge(pack, 1), setup: japan })).toBe(en);
  });
});

describe('a challenge nobody should trust (ADR-0015 decision 15)', () => {
  const c = challenge(pack, 5);
  const moves = movesFor(c, '1'.repeat(N));

  it('moves that do not fit are refused', () => {
    for (const bad of ['', moves.slice(1), `${moves}0`, `9${moves.slice(1)}`, `x${moves.slice(1)}`, `4${moves.slice(1)}`]) {
      expect(replayGhost(pack, { ...c, moves: bad }), bad).toBeNull();
    }
  });

  it('a list that does not fit the board is refused', () => {
    const q = c.questions;
    const bad: DrawnQuestion[][] = [
      [], q.slice(1), [...q, q[0]], [q[1], q[0], ...q.slice(2)], [...q.slice(0, 6), q[0], ...q.slice(7)],
      [{ id: 'nobody', order: [0, 1, 2, 3] }, ...q.slice(1)], [{ id: q[0].id, order: [0, 0, 1, 2] }, ...q.slice(1)], [{ id: q[0].id, order: [0, 1, 2] }, ...q.slice(1)],
    ];
    for (const questions of bad) expect(questionsCheck(pack, { ...c, questions }), JSON.stringify(questions.slice(0, 2))).toBeNull();
  });

  it('a setup that is not a challenge of this pack is refused', () => {
    const swap = (from: string, to: string) => challengeSetup(pack, c.setup.replace(from, to));
    expect(challengeSetup(pack, c.setup)).not.toBeNull();
    expect(swap(':quiz-challenge:', ':quiz:')).toBeNull();
    expect(swap(`:${pack.rulesets.get('quiz-challenge')!.themes[0]}:`, ':nowhere:')).toBeNull();
    expect(swap(':p1~', ':p2~')).toBeNull();
    expect(swap(`${pack.manifest.id}@`, 'other@')).toBeNull();
    expect(challengeSetup(pack, '<script>')).toBeNull();
  });
});

describe('ranking and ghosts (GDD 33, G1 and G2)', () => {
  const row = (score: number, ms: number, done = true, at = 0): GhostRow => ({ done, score, ms, at });

  it('AC-07: more right answers first, then less time, then who ended first; not finished last', () => {
    const best = row(3, 27), quick = row(2, 6, true, 5), first = row(2, 6, true, 1), slow = row(2, 12), left = row(0, 0, false, 9), leftFirst = row(0, 0, false, 8);
    expect([left, slow, quick, best, leftFirst, first].sort(compareRows)).toEqual([best, first, quick, slow, leftFirst, left]);
  });

  it('AC-08: 4 s, 6 s and 5 s; at 11 s the ghost is on tile 3', () => {
    const g = { ok: '101', ms: [4000, 6000, 5000] };
    expect(ghostAt(g, 11_000)).toEqual({ tile: 3, answered: 2, right: 1, last: false });
    expect(ghostAt(g, 0)).toEqual({ tile: 1, answered: 0, right: 0, last: null });
    expect(ghostAt(g, 4000)).toEqual({ tile: 2, answered: 1, right: 1, last: true });
    expect(ghostAt(g, 60_000)).toEqual({ tile: 3, answered: 3, right: 2, last: true });
  });

  it('counts right answers', () => {
    expect(rightAnswers('10110')).toBe(3);
  });
});

describe('suitability (ADR-0015 decisions 1–3)', () => {
  const judge = (id: string, p: Pack = pack) => suitability(p, id, config.ai, limits);

  it('openoca\'s challenge suits: the same luck in every pair, and choices decide', () => {
    const s = judge('quiz-challenge');
    expect(s).toMatchObject({ ok: true, sameLuck: 1 });
    expect(s.skill).toBeGreaterThan(0.9);
    expect(ghostProblem(pack, 'quiz-challenge', s, limits, 'en')).toBeNull();
  });

  it('every other Ruleset of openoca has the verdict of the ADR\'s table', () => {
    const verdicts = Object.fromEntries([...pack.rulesets.keys()].filter(id => id !== 'quiz-challenge').map(id => [id, judge(id).reason ?? 'ok']));
    expect(verdicts).toEqual({
      den: 'ok', 'den-count': 'ok', 'coop-all': 'luck_differs', 'coop-one': 'luck_differs',
      quiz: 'no_round_limit', 'quiz-risk': 'no_round_limit', original: 'no_round_limit', director: 'no_round_limit', sprint: 'no_round_limit', 'night-run': 'no_round_limit',
    });
  }, 60_000); // hundreds of matches for each Ruleset: a second alone, more on a busy machine

  it('gives the same numbers in steps, one pair a step', () => {
    const steps = suitabilitySteps(pack, 'quiz-challenge', config.ai, { ...limits, pairs: 50 });
    let n = 0, r = steps.next();
    while (!r.done) { n++; r = steps.next(); }
    expect(n).toBe(50);
    expect(r.value).toEqual(suitability(pack, 'quiz-challenge', config.ai, { ...limits, pairs: 50 }));
  });

  const asks = (rules: object, more: object = {}): Pack => quizPack(docs => {
    docs['rulesets/dare.json'] = { id: 'dare', name: 'Dare', mode: 'quiz', ghost_challenge: true, ...more };
    docs['rules/quiz.json'] = { ...docs['rules/quiz.json'], ...rules };
  });

  it('AC-14: a warning with the reason and the numbers, in the player\'s language', () => {
    const p = asks({});
    const w = ghostProblem(p, 'dare', judge('dare', p), limits, 'it')!;
    expect(w).toMatchObject({ severity: 'warning', file: 'rulesets/dare.json', path: 'ghost_challenge', code: 'ghost_challenge_unsuitable', params: { reason: 'no_round_limit' } });
    expect(w.message).toContain('max_rounds');
    expect(w.message).not.toMatch(/[{}]/);
  });

  it('rules that read the time of day, or need other players, are refused before any match', () => {
    const night = asks({ max_rounds: 20, triggers: [{ id: 'dark', at: 'round_start', time_of_day: ['night'], group: 'nothing', launch: 'next' }] });
    expect(judge('dare', night)).toEqual({ ok: false, reason: 'uses_time_of_day', sameLuck: 0, skill: 0 });
    expect(judge('dare', asks({ max_rounds: 20 }, { players: { total: [2, 6] } })).reason).toBe('needs_other_players');
  });

  it('when a good player does no better than a poor one, luck decides', () => {
    // A "good" player right once in four, like one who guesses among four answers.
    const s = suitability(pack, 'quiz-challenge', { ...config.ai, quizHard: [25, 25] }, limits);
    expect(s).toMatchObject({ ok: false, reason: 'luck_decides', sameLuck: 1 });
    expect(Math.abs(s.skill)).toBeLessThan(limits.skillMin);
  });

  it('a Ruleset that suits it but is not made of questions gets a warning that says so', () => {
    const den = { ...pack, rulesets: new Map([...pack.rulesets, ['den', { ...pack.rulesets.get('den')!, ghost: { questions: null } }]]) } as Pack;
    expect(ghostProblem(den, 'den', judge('den'), limits, 'en')).toMatchObject({ code: 'ghost_challenge_questions_only' });
  });
});
