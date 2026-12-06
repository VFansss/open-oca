// design/gdd/pack-format.md, rule 10; ADR-0002, Decision 5: the cap on problems, the cut
// of pack strings copied into messages, and a crash that becomes a problem.
import { describe, expect, it } from 'vitest';
import { validatePack } from '../../../../src/game/pack';
import { PARAM_TEXT_LIMIT, PROBLEM_CAP } from '../../../../src/game/pack/problems';
import { fixture, files } from './fixture';

const OPTS = { gameVersion: '0.1.0', language: 'it' } as const;

describe('problem limits', () => {
  it('more than 1000 errors give exactly 1000 problems and one last too_many_problems with limit 1000', () => {
    const docs = fixture();
    const tiles: Record<string, { type: string }> = {};
    for (let i = 1; i < 30; i++) tiles[String(i)] = { type: 'nope' };
    (docs['board.json'] as { length: number; tiles: unknown }).length = 30;
    const many: Record<string, Uint8Array> = {};
    for (let i = 0; i < PROBLEM_CAP + 50; i++) many[`x${i}.js`] = new Uint8Array(1);
    const r = validatePack(new Map([...files(docs), ...Object.entries(many)]), OPTS);
    expect(r.ok).toBe(false);
    expect(r.problems).toHaveLength(PROBLEM_CAP + 1);
    expect(r.problems.at(-1)).toMatchObject({ code: 'too_many_problems', params: { limit: 1000 } });
    expect(r.problems.filter(p => p.code === 'too_many_problems')).toHaveLength(1);
  });

  it('a 200-character pack string copied into a param is cut to 80 characters and a mark', () => {
    const docs = fixture();
    const long = 'z'.repeat(200);
    (docs['board.json'] as { tiles: Record<string, { type: string }> }).tiles['7'] = { type: long };
    const r = validatePack(files(docs), OPTS);
    const p = r.problems.find(x => Object.values(x.params).some(v => String(v).startsWith('zzz')))!;
    expect(p).toBeDefined();
    const cut = String(Object.values(p.params).find(v => String(v).startsWith('zzz')));
    expect(cut).toBe(`${'z'.repeat(PARAM_TEXT_LIMIT)}…`);
    expect(JSON.stringify(p)).not.toContain(long);
  });

  it('a file map that throws while read gives ok: false with internal_error, and validatePack does not throw', () => {
    // findRoot copies the map by iterating it, so `get` alone is never called: reading throws in both.
    const good = files(fixture());
    const broken = new Map(good);
    broken.get = () => { throw new Error('disk on fire'); };
    broken[Symbol.iterator] = function* () { yield* good; throw new Error('disk on fire'); };
    let r: ReturnType<typeof validatePack> | undefined;
    expect(() => { r = validatePack(broken, OPTS); }).not.toThrow();
    expect(r!.ok).toBe(false);
    expect(r!.problems.map(p => p.code)).toContain('internal_error');
  });
});
