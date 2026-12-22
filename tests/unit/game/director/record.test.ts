// docs/architecture/adr-0001-deterministic-director.md, Validation Criteria: the match
// record is the source of truth, every log entry carries a chain hash, replay()
// rebuilds the log and verify() finds the first altered entry by seq.
import { describe, expect, it } from 'vitest';
import { aiAction } from '../../../../src/game/ai';
import { Director, replay, verify, type GameEvent, type MatchRecord } from '../../../../src/game/director';
import { fnv64, canonical } from '../../../../src/game/hash';
import { makeRng } from '../../../../src/game/rng';
import { classicPack, makePack, seats } from '../fixtures';
import { PINNED_COOP_SEED7_HASH, PINNED_SEED7_HASH } from '../../../shared/pinned';
import { checkMatch, coopCheckMatch } from '../../../../src/play/determinism-check';
import { resolveSetup } from '../../../../src/game/pack';

const TUNING = { tileWorth: 10, skipCost: 30, rerollWorth: 25, normalMistake: 0.2, quizNormal: [40, 75] as const, quizHard: [70, 95] as const };
const GAME = '0.1.0';

/** An AI match on the openoca pack, up to `stopAt` log entries or the end. */
function aiMatch(seed = 7, stopAt = Infinity): Director {
  const players = seats(4).map(p => ({ ...p, controller: 'ai' as const }));
  const d = new Director({ pack: classicPack(), players, seed, matchId: 'm7' });
  const ai = makeRng(99);
  d.start();
  for (let i = 0; i < 5000 && d.phase !== 'over' && d.log.length < stopAt; i++) {
    const a = aiAction(d, ai, TUNING);
    if (!a || !d.act(a)) throw new Error(`stuck in ${d.phase}`);
  }
  return d;
}

/** A copy of `log` with entry `seq` changed by `edit` (a received, tampered log). */
function tamper(log: readonly GameEvent[], seq: number, edit: (e: Record<string, unknown>) => void): GameEvent[] {
  return log.map(e => {
    const c = JSON.parse(JSON.stringify(e)) as Record<string, unknown>;
    if (e.seq === seq) edit(c);
    return c as unknown as GameEvent;
  });
}

describe('the sealed log (ADR-0001)', () => {
  it('each entry carries h(N) = fnv64(h(N−1) + canonical(entry without h)), from h(−1) of seed, pack and config', () => {
    const d = aiMatch(7, 40);
    const rec = d.record(GAME);
    let prev = fnv64(canonical({ seed: 7, pack: classicPack().hash, config: rec.config }));
    for (const e of d.log) {
      const { h, ...rest } = e;
      prev = fnv64(prev + canonical(rest));
      expect(h).toBe(prev);
    }
    expect(d.hash).toBe(prev);
    expect(d.log[0].h).toMatch(/^[0-9a-f]{16}$/);
  });

  it('a different seed or matchId changes the chain from the first entry', () => {
    const pack = makePack();
    const first = (seed: number, matchId: string): string => {
      const d = new Director({ pack, players: seats(2), seed, matchId });
      d.start();
      return d.log[0].h;
    };
    expect(first(1, 'a')).not.toBe(first(2, 'a'));
    expect(first(1, 'a')).not.toBe(first(1, 'b'));
    expect(first(1, 'a')).toBe(first(1, 'a'));
  });

  it('entries are frozen, and freezing never touches the caller\'s action', () => {
    const d = new Director({ pack: makePack(), players: seats(2), seed: 1, matchId: 'm' });
    d.start();
    const action = { type: 'roll' as const, by: 'a' };
    expect(d.act(action)).toBe(true);
    const e = d.log.find(x => x.type === 'action')!;
    expect(Object.isFrozen(e)).toBe(true);
    expect(Object.isFrozen((e as Extract<GameEvent, { type: 'action' }>).action)).toBe(true);
    expect(Object.isFrozen(action)).toBe(false);
    expect(() => { (e as { seq: number }).seq = 99; }).toThrow();
  });

  it('a fixed record replayed twice gives the same log and the same final hash', () => {
    const rec = aiMatch().record(GAME);
    const one = replay(classicPack(), rec), two = replay(classicPack(), rec);
    expect(one.phase).toBe('over');
    expect(two.hash).toBe(one.hash);
    expect(JSON.stringify(two.log)).toBe(JSON.stringify(one.log));
    expect(one.hash).toBe(aiMatch().hash);
  });

  it('GDD 35 AC-15: the cooperative match with seed 7 ends on its pinned hash, and its record replays to it', () => {
    const pack = classicPack();
    const d = coopCheckMatch(pack, 7);
    expect(d.phase).toBe('over');
    expect(d.hash).toBe(PINNED_COOP_SEED7_HASH);
    // GDD 35 AC-14: whoever rebuilds the match from its record (a guest coming in) has the same tiles.
    const again = replay(resolveSetup(pack, { ruleset: 'coop-all', theme: 'openoca', players: 4 }).pack, d.record('check'));
    expect(again.hash).toBe(d.hash);
    expect(again.unhealthyTiles).toEqual(d.unhealthyTiles);
  });

  it('the openoca match with seed 7 ends on a pinned hash (a rules change shows here first)', () => {
    // Pinned 2026-12-06, re-pinned the same day for the well's even escape and again for the
    // bankrupt event's `release` (the chain starts from the pack hash, so pack content moves it too), and for
    // "tira ancora" / the goose outside a turn (S2-2), and for the director presence window (D2-4). A change of
    // the engine's rules changes it: update it only
    // together with the game version (ADR-0001, Consequences).
    expect(aiMatch().hash).toBe(PINNED_SEED7_HASH);
    expect(checkMatch(classicPack(), 7).hash).toBe(PINNED_SEED7_HASH); // the browser check's match is this one
  });

  it('the record holds only accepted actions, each at the seq of its log entry, and survives JSON', () => {
    const d = new Director({ pack: makePack({ length: 30 }), players: seats(2), seed: 4, matchId: 'm' });
    d.start();
    expect(d.act({ type: 'roll', by: 'b' })).toBe(false);
    expect(d.act({ type: 'roll', by: 'a' })).toBe(true);
    const rec = JSON.parse(JSON.stringify(d.record(GAME))) as MatchRecord;
    expect(rec).toMatchObject({ format: 2, gameVersion: GAME, setup: null, seed: 4, pack: { id: 'fixture' } }); // format 2 since ADR-0004
    expect(rec.actions).toEqual([{ atSeq: d.log.find(e => e.type === 'action')!.seq, action: { type: 'roll', by: 'a' } }]);
    expect(replay(makePack({ length: 30 }), rec).hash).toBe(d.hash);
  });

  it('a refused action changes neither the log nor the next random number', () => {
    const mk = (): Director => {
      const d = new Director({ pack: makePack({ length: 30 }), players: seats(2), seed: 9, matchId: 'm' });
      d.start();
      return d;
    };
    const clean = mk(), noisy = mk();
    const before = noisy.log.length;
    expect(noisy.act({ type: 'roll', by: 'b' })).toBe(false);
    expect(noisy.act({ type: 'choose', by: 'a', option: 0 })).toBe(false);
    expect(noisy.log.length).toBe(before);
    for (const d of [clean, noisy]) { d.act({ type: 'roll', by: 'a' }); d.act({ type: 'roll', by: 'b' }); }
    expect(noisy.hash).toBe(clean.hash);
  });

  it('verify passes the true log and names the seq of a changed field, a changed h or a missing entry', () => {
    const d = aiMatch(7, 200);
    const rec = d.record(GAME);
    const pack = classicPack();
    expect(verify(pack, rec, d.log)).toEqual({ ok: true });
    const rolled = d.log.find(e => e.type === 'rolled')!;
    expect(verify(pack, rec, tamper(d.log, rolled.seq, e => { e.total = 6; e.dice = [6]; }))).toEqual({ ok: false, firstBadSeq: rolled.seq });
    expect(verify(pack, rec, tamper(d.log, 50, e => { e.h = '0000000000000000'; }))).toEqual({ ok: false, firstBadSeq: 50 });
    expect(verify(pack, rec, d.log.slice(0, -1))).toEqual({ ok: false, firstBadSeq: d.log.length - 1 });
  });

  it('a log recomputed with a forged chain still fails verify at the forged entry', () => {
    const d = aiMatch(7, 200);
    const rec = d.record(GAME);
    // A cheater changes a roll and recomputes every hash from there: the chain is
    // consistent, but the replay of the record disagrees.
    const rolled = d.log.filter(e => e.type === 'rolled')[3];
    const forged = tamper(d.log, rolled.seq, e => { e.total = 6; e.dice = [6]; });
    let prev = fnv64(canonical({ seed: 7, pack: classicPack().hash, config: rec.config }));
    for (const e of forged) {
      const { h: _h, ...rest } = e;
      prev = fnv64(prev + canonical(rest));
      (e as { h: string }).h = prev;
    }
    expect(verify(classicPack(), rec, forged)).toEqual({ ok: false, firstBadSeq: rolled.seq });
  });

  it('replay refuses another pack and an action at the wrong seq', () => {
    const rec = aiMatch(7, 100).record(GAME);
    expect(() => replay(makePack(), rec)).toThrow(/needs pack openoca/);
    const moved: MatchRecord = { ...rec, actions: rec.actions.map((a, i) => (i === 2 ? { ...a, atSeq: a.atSeq + 1 } : a)) };
    expect(() => replay(classicPack(), moved)).toThrow(/comes at/);
  });
});

