// GDD 6 rule 3c (requests of 2026-12-13): "Play online" reads the public rooms at once, which also
// says whether the server answers and how many play; "Public rooms" shows what was read unless it
// is older than lobby_cache_seconds; "Refresh" always reads again.
import { describe, expect, it } from 'vitest';
import { parseListing } from '../../../server/src/core/protocol';
import { fetchLobbies, listingOf, LobbyCache, roomsFor, type LobbiesResult } from '../../../src/play/lobbies';

const PACK = { id: 'openoca', version: '1.0.0', hash: '0123456789abcdef', name: 'Open Oca' };

const ROOM = { code: 'K7Q2MF', at: 1, host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', free: 2, players: 1, inMatch: false };
const answer = (body: unknown, status = 200): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

describe('fetchLobbies', () => {
  it('reads the rooms and how many play', async () => {
    const r = await fetchLobbies('https://s.example/', answer({ rooms: [ROOM], playing: { rooms: 3, players: 7 } }));
    expect(r).toEqual({ rooms: [ROOM], playing: { rooms: 3, players: 7 } });
  });

  it('leaves out a room that is not one, keeps the others', async () => {
    const r = await fetchLobbies('https://s.example', answer({ rooms: [ROOM, { ...ROOM, code: 'bad' }, { ...ROOM, host: 7 }], playing: { rooms: 1, players: 1 } }));
    expect(r).toMatchObject({ rooms: [ROOM] });
  });

  it('says the server is unreachable: no server, no answer, an error status, or a body that is not one', async () => {
    expect(await fetchLobbies('', answer({}))).toEqual({ error: 'online_no_server' });
    expect(await fetchLobbies('https://s.example', (async () => { throw new TypeError('offline'); }) as typeof fetch)).toEqual({ error: 'online_unreachable' });
    expect(await fetchLobbies('https://s.example', answer({}, 429))).toEqual({ error: 'online_limit' });
    expect(await fetchLobbies('https://s.example', answer({}, 500))).toEqual({ error: 'online_unreachable' });
    expect(await fetchLobbies('https://s.example', answer({ rooms: 'x' }))).toEqual({ error: 'online_error' });
  });
});

describe('LobbyCache', () => {
  const ok: LobbiesResult = { rooms: [ROOM], playing: { rooms: 1, players: 2 } };
  function setup(result: LobbiesResult = ok) {
    let t = 0, calls = 0;
    const cache = new LobbyCache(30_000, () => t, async () => { calls++; return result; });
    return { cache, advance: (ms: number) => { t += ms; }, calls: () => calls };
  }

  it('reads once and gives the same answer while it is fresh', async () => {
    const s = setup();
    await s.cache.prefetch();
    s.advance(29_000);
    expect(await s.cache.get()).toEqual({ ...ok, at: 0 });
    expect(s.calls()).toBe(1);
  });

  it('reads again once older than the cache time, and always on refresh', async () => {
    const s = setup();
    await s.cache.prefetch();
    s.advance(30_001);
    await s.cache.get();
    expect(s.calls()).toBe(2);
    await s.cache.refresh();
    expect(s.calls()).toBe(3);
  });

  it('one read at a time: asking while it reads waits for the same answer', async () => {
    const s = setup();
    const [a, b] = await Promise.all([s.cache.prefetch(), s.cache.get()]);
    expect(a).toEqual(b);
    expect(s.calls()).toBe(1);
  });

  it('an error is not kept: the next look reads again', async () => {
    const s = setup({ error: 'online_unreachable' });
    expect(await s.cache.prefetch()).toEqual({ error: 'online_unreachable', at: 0 });
    await s.cache.get();
    expect(s.calls()).toBe(2);
  });

  it('says what it has without reading: nothing yet, then the last answer', async () => {
    const s = setup();
    expect(s.cache.last).toBeNull();
    await s.cache.prefetch();
    expect(s.cache.last).toEqual({ ...ok, at: 0 });
  });
});

describe('listingOf', () => {
  const seat = (kind: string, over: Record<string, unknown> = {}) => ({ id: 'p0', name: 'x', kind, guest: null, away: false, wins: 0, playing: false, open: kind === 'empty', ...over }) as Parameters<typeof listingOf>[0]['seats'][number];

  it('in the room: the free seats a newcomer can take, the seats taken', () => {
    const l = listingOf({ seats: [seat('local'), seat('ai'), seat('guest'), seat('empty'), seat('empty')], host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', inMatch: false, pack: PACK });
    expect(l).toEqual({ host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', free: 2, players: 3, inMatch: false, pack: PACK });
  });

  it('mid-match: the seats in play, and those a newcomer can take (left, or a late join)', () => {
    const l = listingOf({ seats: [seat('local', { playing: true }), seat('guest', { playing: true, away: true, open: true }), seat('empty', { open: false })], host: 'Bea', ruleset: 'classic', title: 'Classic', inMatch: true, pack: PACK });
    expect(l).toMatchObject({ free: 1, players: 2, inMatch: true });
  });

  it('keeps the texts within what the server takes', () => {
    const l = listingOf({ seats: [seat('local')], host: '  ' + 'B'.repeat(40), ruleset: 'r'.repeat(50), title: 'T'.repeat(100), inMatch: false, pack: { ...PACK, name: 'N'.repeat(100) } });
    expect([l.host.length, l.ruleset.length, l.title.length, l.pack!.name.length]).toEqual([24, 40, 80, 80]);
    expect(parseListing(l)).not.toBeNull();
  });
});

describe('roomsFor (protocol 5)', () => {
  const mine = { ...ROOM, pack: PACK }, other = { ...ROOM, code: 'ABCD23', pack: { ...PACK, hash: 'fedcba9876543210' } }, old = { ...ROOM, code: 'WXYZ23' };
  it('with "only my packs" keeps the rooms whose pack hash this page has, never an older host without one', () => {
    expect(roomsFor([mine, other, old], new Set([PACK.hash]), true)).toEqual([mine]);
  });
  it('without it keeps every room', () => {
    expect(roomsFor([mine, other, old], new Set([PACK.hash]), false)).toEqual([mine, other, old]);
  });
});
