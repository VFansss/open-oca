// The challenges the server keeps (GDD 33 AC-05, AC-06, AC-09, AC-12, AC-16; ADR-0015 decisions
// 6–9, 15 and 17), one test for each attack of the decision's table.
import { describe, expect, it } from 'vitest';
import type { GhostRow, GhostView } from '../../src/core/ghost-protocol';
import type { GhostResult } from '../../src/core/ghosts';
import { ALL_RIGHT, CONFIG, guid, makeHub, newGhost } from './fixtures';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const HOME = '203.0.113.7';

/** A server with the calls of a player, and a challenge launched by Anna (GUID 1). */
async function setup(change: Partial<typeof CONFIG.ghosts> = {}) {
  const s = makeHub({ ...CONFIG, ghosts: { ...CONFIG.ghosts, callsPerIpPerMinute: 10_000, ...change } });
  const g = s.ghosts;
  const create = (body = newGhost(), ip = HOME): Promise<GhostResult> => g.handle({ op: 'new', body }, ip);
  const made = await create();
  if (!('ok' in made) || made.ok !== 'new') throw new Error(JSON.stringify(made));
  const code = made.code;
  const start = (n: number, name = `P${n}`, ip = HOME) => g.handle({ op: 'start', code, body: { guid: guid(n), name, figure: 'fox' } }, ip);
  const finish = (n: number, moves = ALL_RIGHT, ms = [1, 1, 1, 1, 1]) => g.handle({ op: 'finish', code, body: { guid: guid(n), moves, ms } }, HOME);
  const board = (n: number) => g.handle({ op: 'board', code, body: { guid: guid(n) } }, HOME);
  const read = (c = code) => g.handle({ op: 'read', code: c }, HOME);
  const rows = (r: GhostResult): readonly GhostRow[] => viewOf(r).board;
  return { ...s, code, expires: made.expires, create, start, finish, board, read, rows };
}
const viewOf = (r: GhostResult): GhostView => { if ('ok' in r && r.ok === 'view') return r.view; throw new Error(JSON.stringify(r)); };

describe('a challenge', () => {
  it('gets a code like a room\'s, and shows what to play and who played', async () => {
    const s = await setup();
    expect(s.code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect(s.expires).toBe(s.clock.t + 21 * DAY);
    const { questions, check, setup: code, game } = newGhost();
    expect(viewOf(await s.read())).toEqual({
      code: s.code, created: s.clock.t, expires: s.expires, questions, check, setup: code, game,
      board: [{ name: 'Anna', figure: 'goose', done: true, score: 5, ms: 15_000, at: s.clock.t, by: true }],
    });
  });

  it('gives who starts the ghosts of who has finished, and nobody else', async () => {
    const s = await setup();
    await s.start(2); s.clock.advance(60_000); await s.finish(2, '0-030', [1, 2, 3, 4, 5]);
    await s.start(3);
    expect(await s.start(4)).toEqual({ ok: 'start', runs: [
      { name: 'Anna', figure: 'goose', ok: '11111', ms: [1000, 2000, 3000, 4000, 5000], at: s.clock.t - 60_000, by: true },
      { name: 'P2', figure: 'fox', ok: '10011', ms: [1, 2, 3, 4, 5], at: s.clock.t },
    ] });
  });

  it('draws another code when one is taken', async () => {
    let n = 0;
    const s = makeHub(CONFIG, len => new Uint8Array(len).fill(n++ < 2 ? 0 : 1)); // the same code twice, then another
    const codes = [await s.ghosts.handle({ op: 'new', body: newGhost() }, HOME), await s.ghosts.handle({ op: 'new', body: newGhost() }, HOME)].map(r => ('code' in r ? r.code : r));
    expect(codes).toEqual(['222222', '333333']);
  });
});

describe('one attempt per GUID (AC-05, AC-06)', () => {
  it('a second start is refused, finished or not', async () => {
    const s = await setup();
    await s.start(2);
    expect(await s.start(2, 'Another name')).toEqual({ refused: 'already_played' });
    await s.finish(2);
    expect(await s.start(2)).toEqual({ refused: 'already_played' });
  });

  it('who launched it has already played', async () => {
    expect(await (await setup()).start(1)).toEqual({ refused: 'already_played' });
  });

  it('two starts at the same moment take one attempt', async () => {
    const s = await setup();
    const both = await Promise.all([s.start(2), s.start(2)]);
    expect(both.filter(r => 'refused' in r)).toEqual([{ refused: 'already_played' }]);
    expect(s.rows(await s.read())).toHaveLength(2);
  });

  it('started and left halfway stays in the leaderboard, not finished, with no score', async () => {
    const s = await setup();
    await s.start(2);
    s.clock.advance(3 * DAY);
    expect(s.rows(await s.board(2))[1]).toEqual({ name: 'P2', figure: 'fox', done: false, score: 0, ms: 0, at: s.clock.t - 3 * DAY, you: true });
  });

  it('a result needs a start, and counts once; sent again the same, it answers the same', async () => {
    const s = await setup();
    expect(await s.finish(2)).toEqual({ refused: 'not_started' });
    await s.start(2); s.clock.advance(1000);
    const first = await s.finish(2, '-----');
    expect(s.rows(first)[1]).toMatchObject({ score: 0, you: true });
    expect(await s.finish(2, '-----')).toEqual(first);
    expect(await s.finish(2, ALL_RIGHT)).toEqual({ refused: 'already_played' });
    expect(s.rows(await s.read())[1].score).toBe(0);
  });

  it('two different results at the same moment: one stays', async () => {
    const s = await setup();
    await s.start(2); s.clock.advance(1000);
    const both = await Promise.all([s.finish(2, '-----'), s.finish(2, ALL_RIGHT)]);
    expect(both.filter(r => 'refused' in r)).toHaveLength(1);
  });
});

describe('what the server says to whom (AC-09)', () => {
  it('the choices only to who has finished; a GUID, a hash or an address to nobody', async () => {
    const s = await setup();
    await s.start(2); s.clock.advance(1000); await s.finish(2);
    const started = await s.start(3);
    const said = [await s.read(), await s.board(9), started, await s.board(3)];
    for (const r of said) expect(JSON.stringify(r)).not.toMatch(/moves|answers/);
    const after = viewOf(await s.board(2));
    expect(after.board.map(r => r.answers?.moves)).toEqual([ALL_RIGHT, ALL_RIGHT, undefined]);
    const all = JSON.stringify([...said, after, s.ghosts.list(10), s.ghosts.detail(s.code), s.monitor.recent(100), s.monitor.summary('day')]);
    for (const secret of [guid(1), guid(2), guid(3), guid(9), HOME, 'player']) expect(all).not.toContain(secret);
    expect(all).not.toMatch(/[0-9a-f]{64}/);
  });

  it('a copy of the database holds no GUID and no address', async () => {
    const s = await setup();
    await s.start(2);
    const dump = JSON.stringify(['ghosts', 'ghost_runs', 'ghost_quota', 'hourly', 'events', 'live', 'lobby'].map(t => s.sql.exec(`SELECT * FROM ${t}`)));
    for (const secret of [guid(1), guid(2), HOME]) expect(dump).not.toContain(secret);
  });

  it('the same player has another hash in another challenge', async () => {
    const s = await setup();
    await s.create();
    const keys = s.sql.exec('SELECT player FROM ghost_runs').map(r => r.player);
    expect(new Set(keys).size).toBe(2);
  });
});

describe('invented results', () => {
  it('more answering time than has passed since the start is refused, and nothing is written', async () => {
    const s = await setup();
    await s.start(2); s.clock.advance(20_000);
    expect(await s.finish(2, ALL_RIGHT, [10_000, 10_000, 10_000, 0, 0])).toEqual({ refused: 'time' });
    expect(s.rows(await s.read())[1]).toMatchObject({ done: false });
    expect(await s.finish(2, ALL_RIGHT, [10_000, 10_000, 4000, 0, 0])).toMatchObject({ ok: 'view' });
  });

  it('answers for another number of questions are refused', async () => {
    const s = await setup();
    await s.start(2); s.clock.advance(1000);
    expect(await s.finish(2, '0123', [1, 1, 1, 1])).toEqual({ refused: 'bad_request' });
  });
});

describe('three weeks (AC-12)', () => {
  it('alive until the last moment, then gone: the same answer as a code that never was', async () => {
    const s = await setup();
    await s.start(2);
    s.clock.advance(21 * DAY - 1);
    expect(viewOf(await s.read()).code).toBe(s.code);
    s.clock.advance(1);
    for (const r of [await s.read(), await s.board(2), await s.start(3), await s.finish(2)]) expect(r).toEqual({ refused: 'not_found' });
    expect(await s.read('ZZZZZZ')).toEqual({ refused: 'not_found' });
    expect(s.ghosts.detail(s.code)).toBeNull();
    expect(s.ghosts.list(10)).toEqual([]);
  });

  it('the sweep leaves nothing of it, and touches nothing else', async () => {
    const s = await setup();
    await s.start(2);
    s.clock.advance(DAY);
    const other = await s.create(newGhost({ guid: guid(5) }));
    expect(s.ghosts.nextExpiry()).toBe(s.expires);
    s.clock.t = s.expires;
    s.hub.sweep();
    expect(s.sql.exec('SELECT code FROM ghosts')).toEqual([{ code: (other as { code: string }).code }]);
    expect(s.sql.exec('SELECT COUNT(*) AS n FROM ghost_runs')).toEqual([{ n: 1 }]);
    expect(s.sql.exec('SELECT * FROM ghost_quota')).toEqual([]);
    expect(s.monitor.recent(1)).toEqual([{ at: s.clock.t, kind: 'ghost_expired', detail: '1' }]);
    s.clock.t = s.ghosts.nextExpiry()!;
    expect(s.ghosts.sweep()).toBe(1);
    expect(s.ghosts.nextExpiry()).toBeNull();
  });
});

describe('limits', () => {
  it('a network creates and starts only so many a day, also after the server restarts', async () => {
    const s = await setup({ newPerIpPerDay: 2, startsPerIpPerDay: 1 });
    expect(await s.create()).toMatchObject({ ok: 'new' });
    expect(await s.create()).toEqual({ refused: 'per_day' });
    expect(await s.create(newGhost(), '198.51.100.1')).toMatchObject({ ok: 'new' });
    expect(await s.start(2)).toMatchObject({ ok: 'start' });
    expect(await s.start(3)).toEqual({ refused: 'per_day' });
    expect(s.sql.exec('SELECT n FROM ghost_quota ORDER BY n')).toEqual([{ n: 1 }, { n: 1 }, { n: 2 }]); // kept in the database
    s.clock.advance(DAY);
    expect(await s.create()).toMatchObject({ ok: 'new' });
  });

  it('a refused start takes none of the day\'s', async () => {
    const s = await setup({ startsPerIpPerDay: 1 });
    await s.start(1);
    expect(await s.start(2)).toMatchObject({ ok: 'start' });
  });

  it('one home behind many IPv6 addresses is one network', async () => {
    const s = await setup({ newPerIpPerDay: 1 });
    expect(await s.create(newGhost(), '2001:db8:1:2::1')).toMatchObject({ ok: 'new' });
    expect(await s.create(newGhost(), '2001:db8:1:2:ffff::9')).toEqual({ refused: 'per_day' });
    expect(await s.create(newGhost(), '2001:db8:1:3::1')).toMatchObject({ ok: 'new' });
  });

  it('a network that tries codes is stopped after some calls a minute', async () => {
    const s = await setup({ callsPerIpPerMinute: 5 });
    const answers = await Promise.all(Array.from({ length: 8 }, () => s.read('ZZZZZZ')));
    expect(answers.map(r => ('refused' in r ? r.refused : 'ok'))).toEqual([...Array(4).fill('not_found'), ...Array(4).fill('rate')]); // the challenge's own creation was the first call
    s.clock.advance(60_000);
    expect(await s.read()).toMatchObject({ ok: 'view' });
  });

  it('a challenge takes only so many players, the server only so many challenges', async () => {
    const s = await setup({ playersMax: 2, maxTotal: 2 });
    await s.start(2);
    expect(await s.start(3)).toEqual({ refused: 'full' });
    expect(await s.create()).toMatchObject({ ok: 'new' });
    expect(await s.create()).toEqual({ refused: 'total' });
  });

  it('past the day\'s ceiling no challenge is created, and those under way go on', async () => {
    const s = await setup();
    await s.start(2);
    s.monitor.add({ requests: CONFIG.monitor.dailySoftLimit });
    expect(await s.create()).toEqual({ refused: 'daily' });
    s.clock.advance(1000);
    expect(await s.finish(2)).toMatchObject({ ok: 'view' });
  });

  it('refusals are counted by reason, and never fill the recent events', async () => {
    const s = await setup();
    for (let i = 0; i < 3; i++) await s.read('ZZZZZZ');
    expect(s.monitor.summary('day').totals).toMatchObject({ ghost_new: 1, ghost_refused: 3, 'ghost_refused.not_found': 3 });
    expect(s.monitor.recent(100).map(e => e.kind)).toEqual(['ghost_new']);
  });
});

describe('deleted from the monitor (decision 17, AC-19)', () => {
  const ghostOf = (s: Awaited<ReturnType<typeof setup>>, name: string) => s.ghosts.detail(s.code)!.runs.find(r => r.name === name)!.id;
  /** Every row the database still keeps for a challenge. */
  const kept = (s: Awaited<ReturnType<typeof setup>>) => ['ghosts', 'ghost_runs', 'ghost_removed'].map(t => Number(s.sql.exec(`SELECT COUNT(*) AS n FROM ${t} WHERE code = ?`, s.code)[0].n));

  it('a challenge goes with all its ghosts, and its link says it is not there', async () => {
    const s = await setup();
    await s.start(2); await s.start(3);
    s.ghosts.removeRun(s.code, ghostOf(s, 'P3'));
    expect(s.ghosts.remove(s.code)).toBe(true);
    expect(kept(s)).toEqual([0, 0, 0]);
    expect(await s.read()).toEqual({ refused: 'not_found' });
    expect(await s.finish(2)).toEqual({ refused: 'not_found' });
    expect(s.ghosts.remove(s.code)).toBe(false);
  });

  it('one ghost goes with its name and answers; the others stay, and its player has still used the attempt', async () => {
    const s = await setup();
    await s.start(2, 'Rude'); s.clock.advance(60_000); await s.finish(2);
    await s.start(3);
    expect(s.ghosts.removeRun(s.code, ghostOf(s, 'Rude'))).toBe('deleted');
    expect(s.rows(await s.read()).map(r => r.name)).toEqual(['Anna', 'P3']);
    expect(JSON.stringify(s.sql.exec('SELECT * FROM ghost_runs')) + JSON.stringify(s.monitor.recent(100))).not.toContain('Rude');
    expect(await s.start(2)).toEqual({ refused: 'already_played' });
    expect(s.rows(await s.board(2)).some(r => r.you || r.answers)).toBe(false);
  });

  it('a ghost deleted while it plays cannot finish', async () => {
    const s = await setup();
    await s.start(2);
    s.ghosts.removeRun(s.code, ghostOf(s, 'P2'));
    expect(await s.finish(2)).toEqual({ refused: 'not_started' });
  });

  it('the launcher\'s ghost goes only with the challenge; a ghost that is not there is said so', async () => {
    const s = await setup();
    await s.start(2);
    const id = ghostOf(s, 'P2');
    expect(s.ghosts.removeRun(s.code, ghostOf(s, 'Anna'))).toBe('launcher');
    expect(s.ghosts.removeRun(s.code, id)).toBe('deleted');
    s.clock.advance(1000);
    await s.start(3); // takes the row number the deleted one had
    expect(s.ghosts.removeRun(s.code, id)).toBe('not_found');
    expect(s.rows(await s.read()).map(r => r.name)).toEqual(['Anna', 'P3']);
  });

  it('hiding a ghost (including the launcher) takes it off the leaderboard and race ghosts, reversibly', async () => {
    const s = await setup();
    await s.start(2, 'Bea'); s.clock.advance(60_000); await s.finish(2);
    const anna = ghostOf(s, 'Anna');
    expect(s.ghosts.setRunHidden(s.code, anna, true)).toBe(true);
    expect(s.ghosts.detail(s.code)!.runs.find(r => r.id === anna)?.hidden).toBe(true);
    // Anna is off the leaderboard and not sent as a ghost to new players, yet still used her attempt and can still read answers.
    expect(s.rows(await s.read()).map(r => r.name)).toEqual(['Bea']);
    expect(await s.start(3)).toEqual({ ok: 'start', runs: [{ name: 'Bea', figure: 'fox', ok: '11111', ms: [1, 1, 1, 1, 1], at: s.clock.t }] });
    expect(await s.start(1)).toEqual({ refused: 'already_played' });
    expect(s.rows(await s.board(1)).find(r => r.name === 'Bea')?.answers?.moves).toBe(ALL_RIGHT);
    // Showing Anna again restores her everywhere.
    expect(s.ghosts.setRunHidden(s.code, anna, false)).toBe(true);
    expect(s.rows(await s.read()).map(r => r.name)).toEqual(['Anna', 'Bea', 'P3']);
    expect(s.ghosts.setRunHidden(s.code, '999-0', true)).toBe(false);
  });

  it('past its time nothing is left of who was deleted either (AC-12)', async () => {
    const s = await setup();
    await s.start(2);
    s.ghosts.removeRun(s.code, ghostOf(s, 'P2'));
    expect(kept(s)).toEqual([1, 1, 1]);
    s.clock.advance(21 * DAY);
    s.ghosts.sweep();
    expect(kept(s)).toEqual([0, 0, 0]);
  });
});

describe('text that looks like SQL', () => {
  it('is only text', async () => {
    const s = await setup();
    const name = "'); DROP TABLE x;--";
    await s.start(2, name);
    expect(s.rows(await s.read())[1].name).toBe(name);
    expect(s.sql.exec('SELECT COUNT(*) AS n FROM ghosts')).toEqual([{ n: 1 }]);
  });
});
