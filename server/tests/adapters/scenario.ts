// One scenario for both adapters (ADR-0013 decision 6): whatever runs the core, Bun or
// Cloudflare, a room is created over HTTP, host and guest talk through the relay, a missing
// room says so, and the monitor answers only with its token.
import { expect } from 'vitest';
import { guid, newGhost } from '../core/fixtures';

export const TOKEN = 'test-token';

/** A WebSocket client (Node's own) that keeps its frames and can wait for one. */
export async function client(url: string) {
  const ws = new WebSocket(url);
  const frames: Record<string, unknown>[] = [];
  ws.addEventListener('message', e => frames.push(JSON.parse(String(e.data))));
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const next = async (r: string): Promise<Record<string, unknown>> => {
    for (let i = 0; i < 100; i++) {
      const f = frames.find(x => x.r === r);
      if (f) { frames.splice(frames.indexOf(f), 1); return f; }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`no ${r} frame`);
  };
  return { ws, next, send: (f: unknown) => ws.send(JSON.stringify(f)) };
}

/** Creates a room and relays both ways; the host leaving ends it for the guest. */
export async function relayRoundTrip(http: string, version: number): Promise<void> {
  const res = await fetch(`${http}/rooms`, { method: 'POST' });
  expect(res.status).toBe(201);
  expect(res.headers.get('access-control-allow-origin')).toBe('*');
  const { code, hostKey } = await res.json() as { code: string; hostKey: string };
  const ws = http.replace(/^http/, 'ws');
  const host = await client(`${ws}/rooms/${code}?key=${hostKey}&v=${version}`);
  expect(await host.next('hello')).toEqual({ r: 'hello', v: version, role: 'host' });
  const guest = await client(`${ws}/rooms/${code}?v=${version}`);
  expect(await guest.next('hello')).toEqual({ r: 'hello', v: version, role: 'guest', link: 'g1' });
  expect(await host.next('join')).toEqual({ r: 'join', link: 'g1' });
  guest.send({ r: 'm', m: { t: 'hello', name: 'Bea' } });
  expect(await host.next('m')).toEqual({ r: 'm', link: 'g1', m: { t: 'hello', name: 'Bea' } });
  host.send({ r: 'm', link: 'g1', m: { t: 'room' } });
  expect(await guest.next('m')).toEqual({ r: 'm', m: { t: 'room' } });
  host.send({ r: 'path', link: 'g1', path: 'direct' });
  guest.ws.close();
  expect(await host.next('gone')).toEqual({ r: 'gone', link: 'g1' });
  const second = await client(`${ws}/rooms/${code}?v=${version}`);
  expect(await second.next('hello')).toMatchObject({ link: 'g2' });
  host.ws.close();
  expect(await second.next('closed')).toEqual({ r: 'closed', reason: 'host_left' });
}

/** A room that does not exist: the guest is told why. */
export async function missingRoom(http: string, version: number, code = 'ZZZZZZ'): Promise<void> {
  const guest = await client(`${http.replace(/^http/, 'ws')}/rooms/${code}?v=${version}`);
  expect(await guest.next('closed')).toEqual({ r: 'closed', reason: 'not_found' });
}

/** The monitor: the page is open, the data only with the token. */
export async function monitorGuarded(http: string): Promise<void> {
  expect((await fetch(`${http}/monitor`)).headers.get('content-type')).toContain('text/html');
  expect((await fetch(`${http}/monitor/api/live`)).status).toBe(401);
  expect((await fetch(`${http}/monitor/api/live`, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401);
  const live = await fetch(`${http}/monitor/api/live`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  expect(await live.json()).toMatchObject({ requestsToday: expect.any(Number), providerLimit: expect.any(Number) });
  const events = await fetch(`${http}/monitor/api/events?n=10`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  expect(Array.isArray(await events.json())).toBe(true);
}

/**
 * A public room (GDD 6 rule 3c): its host lists it, `GET /lobbies` shows it with its code; private
 * again, or closed, it is gone.
 */
export async function publicRoom(http: string, version: number): Promise<void> {
  const res = await fetch(`${http}/rooms`, { method: 'POST' });
  const { code, hostKey } = await res.json() as { code: string; hostKey: string };
  const host = await client(`${http.replace(/^http/, 'ws')}/rooms/${code}?key=${hostKey}&v=${version}`);
  await host.next('hello');
  const listing = { host: 'Bea', ruleset: 'classic', title: 'Classic · With the director', free: 2, players: 1, inMatch: false };
  const listed = async (): Promise<Record<string, unknown> | undefined> => {
    const r = await fetch(`${http}/lobbies`);
    expect(r.status).toBe(200);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    const body = await r.json() as { rooms: Record<string, unknown>[]; playing: { rooms: number; players: number } };
    expect(body.playing).toEqual({ rooms: expect.any(Number), players: expect.any(Number) });
    return body.rooms.find(x => x.code === code);
  };
  expect(await listed()).toBeUndefined(); // private until its host says otherwise
  host.send({ r: 'list', listing });
  await expect.poll(listed, { timeout: 5000 }).toMatchObject({ ...listing, code });
  host.ws.close();
  await expect.poll(listed, { timeout: 5000 }).toBeUndefined();
}

const post = (url: string, body: unknown): Promise<Response> =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const monitor = async (http: string, path: string): Promise<Record<string, unknown>> =>
  await (await fetch(`${http}/monitor/api/${path}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).json() as Record<string, unknown>;

/** GDD 33 AC-05, AC-09, AC-18: launched, accepted, finished, read back, and all of it in the monitor. */
export async function ghostChallenge(http: string): Promise<void> {
  const made = await post(`${http}/ghosts`, newGhost());
  expect(made.status).toBe(201);
  expect(made.headers.get('access-control-allow-origin')).toBe('*');
  expect(made.headers.get('x-content-type-options')).toBe('nosniff');
  const { code } = await made.json() as { code: string };
  const url = `${http}/ghosts/${code}`;
  expect(await (await fetch(url)).json()).toMatchObject({ code, questions: newGhost().questions, board: [{ name: 'Anna', score: 5, ms: 15_000, by: true }] });

  const started = await post(`${url}/start`, { guid: guid(2), name: 'Marco', figure: 'fox' });
  expect(started.status).toBe(200);
  expect(await started.json()).toMatchObject({ runs: [{ name: 'Anna', ok: '11111', by: true }] });
  const again = await post(`${url}/start`, { guid: guid(2), name: 'Marco', figure: 'fox' });
  expect([again.status, await again.json()]).toEqual([409, { refused: 'already_played' }]);
  expect((await post(`${url}/start`, { guid: guid(3), name: 'Lia', figure: '' })).status).toBe(200);
  expect(await (await post(`${url}/board`, { guid: guid(2) })).text()).not.toContain('moves');
  const done = await post(`${url}/finish`, { guid: guid(2), moves: '0-030', ms: [10, 20, 30, 40, 50] });
  expect(await done.json()).toMatchObject({ board: [{ name: 'Anna', answers: { moves: '01230' } }, { name: 'Marco', score: 3, you: true }, { name: 'Lia', done: false }] });

  // The monitor: the three ghosts with their state, answers and times; no GUID, no address; nothing without the token.
  const list = await monitor(http, 'ghosts') as unknown as Record<string, unknown>[];
  expect(list.find(g => g.code === code)).toMatchObject({ by: 'Anna', questions: 5, started: 3, finished: 2 });
  const detail = await monitor(http, `ghosts/${code}`);
  expect(detail.runs).toMatchObject([
    { name: 'Anna', by: true, done: true, ok: '11111', elapsed: null },
    { name: 'Marco', by: false, done: true, ok: '10011', moves: '0-030', ms: [10, 20, 30, 40, 50], elapsed: expect.any(Number) },
    { name: 'Lia', done: false, ended: null },
  ]);
  const said = JSON.stringify([list, detail, await monitor(http, 'events?n=100')]);
  for (const secret of [guid(1), guid(2), guid(3), '127.0.0.1']) expect(said).not.toContain(secret);
  expect(await monitor(http, 'live')).toMatchObject({ ghosts: expect.any(Number), storage: expect.any(Number) });
  expect(Array.isArray(await monitor(http, 'rooms'))).toBe(true);
  for (const path of ['ghosts', `ghosts/${code}`, 'rooms']) expect((await fetch(`${http}/monitor/api/${path}`)).status, path).toBe(401);
}

/** GDD 33 AC-16: a malformed, oversized or misplaced request is refused, and nothing kept changes. */
export async function ghostRefuses(http: string): Promise<void> {
  const { code } = await (await post(`${http}/ghosts`, newGhost({ guid: guid(4) }))).json() as { code: string };
  const url = `${http}/ghosts/${code}`;
  const before = await (await fetch(url)).text();
  const answer = async (r: Promise<Response>) => { const x = await r; return [x.status, await x.json()]; };
  expect(await answer(post(`${http}/ghosts`, '{'))).toEqual([400, { refused: 'bad_request' }]);
  expect(await answer(post(`${http}/ghosts`, { ...newGhost(), score: 99 }))).toEqual([400, { refused: 'bad_request' }]);
  expect(await answer(post(`${url}/start`, { guid: "' OR 1=1 --", name: 'x', figure: '' }))).toEqual([400, { refused: 'bad_request' }]);
  expect(await answer(post(`${url}/finish`, { guid: guid(9), moves: '01230', ms: [1, 1, 1, 1, 1] }))).toEqual([409, { refused: 'not_started' }]);
  expect(await answer(post(`${http}/ghosts`, ' '.repeat(20_000)))).toEqual([413, { refused: 'size' }]);
  // The same without saying how long it is.
  const stream = new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < 20; i++) c.enqueue(new Uint8Array(1000).fill(32)); c.close(); } });
  expect(await answer(fetch(`${http}/ghosts`, { method: 'POST', body: stream, duplex: 'half' } as RequestInit))).toEqual([413, { refused: 'size' }]);
  expect(await answer(fetch(`${http}/ghosts/ZZZZZZ`))).toEqual([404, { refused: 'not_found' }]);
  for (const [method, path] of [['GET', '/ghosts'], ['DELETE', `/ghosts/${code}`], ['PUT', `/ghosts/${code}/start`]]) expect((await fetch(`${http}${path}`, { method })).status, `${method} ${path}`).toBe(404);
  expect(await (await fetch(url)).text()).toBe(before);
}

/** GDD 33 AC-12: past its time a challenge is deleted with nobody asking for it. Needs a server whose challenges live a few seconds. */
export async function ghostExpires(http: string): Promise<void> {
  const { code, expires } = await (await post(`${http}/ghosts`, newGhost({ guid: guid(5) }))).json() as { code: string; expires: number };
  await new Promise(resolve => setTimeout(resolve, Math.max(0, expires - Date.now())));
  // Only the monitor is read here, and reading it deletes nothing.
  await expect.poll(async () => ((await monitor(http, 'summary?range=day')).totals as Record<string, number>).ghost_expired ?? 0, { timeout: 15_000, interval: 1000 }).toBeGreaterThan(0);
  expect((await fetch(`${http}/ghosts/${code}`)).status).toBe(404);
  expect((await fetch(`${http}/monitor/api/ghosts/${code}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).status).toBe(404);
}

/** GDD 33 AC-19: from the monitor a ghost, a challenge and an open room are taken away; without the token nothing is. */
export async function monitorDeletes(http: string, version: number): Promise<void> {
  const del = async (path: string, token = TOKEN): Promise<number> => (await fetch(`${http}/monitor/api/${path}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })).status;
  const { code } = await (await post(`${http}/ghosts`, newGhost({ guid: guid(6) }))).json() as { code: string };
  const url = `${http}/ghosts/${code}`;
  await post(`${url}/start`, { guid: guid(7), name: 'Rude', figure: 'fox' });
  const runs = (await monitor(http, `ghosts/${code}`)).runs as { id: string; name: string }[];
  const ghost = `ghosts/${code}/runs/${runs.find(r => r.name === 'Rude')!.id}`;
  expect(await del(ghost, 'wrong')).toBe(401);
  expect(await del(`ghosts/${code}`, 'wrong')).toBe(401);
  expect(await (await fetch(url)).text()).toContain('Rude');
  expect(await del(ghost)).toBe(200);
  expect(await (await fetch(url)).text()).not.toContain('Rude');
  expect((await post(`${url}/start`, { guid: guid(7), name: 'Rude', figure: 'fox' })).status).toBe(409);
  expect(await del(`ghosts/${code}`)).toBe(200);
  expect((await fetch(url)).status).toBe(404);
  expect(await del(`ghosts/${code}`)).toBe(404);

  const room = await (await fetch(`${http}/rooms`, { method: 'POST' })).json() as { code: string; hostKey: string };
  const ws = `${http.replace(/^http/, 'ws')}/rooms/${room.code}`;
  const host = await client(`${ws}?key=${room.hostKey}&v=${version}`);
  await host.next('hello');
  const guest = await client(`${ws}?v=${version}`);
  await guest.next('hello');
  host.send({ r: 'list', listing: { host: 'Rude', ruleset: 'classic', title: 'Classic', free: 2, players: 1, inMatch: false } });
  await expect.poll(async () => JSON.stringify(await monitor(http, 'rooms')), { timeout: 5000 }).toContain('Rude');
  expect(await del(`rooms/${room.code}`)).toBe(200);
  for (const c of [host, guest]) expect(await c.next('closed')).toEqual({ r: 'closed', reason: 'removed' });
  expect(await (await fetch(`${http}/lobbies`)).text()).not.toContain(room.code);
  expect(JSON.stringify(await monitor(http, 'rooms'))).not.toContain(room.code);
  await missingRoom(http, version, room.code);
  expect(await del(`rooms/${room.code}`)).toBe(404);
}
