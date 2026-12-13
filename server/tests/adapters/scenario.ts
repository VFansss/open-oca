// One scenario for both adapters (ADR-0013 decision 6): whatever runs the core, Bun or
// Cloudflare, a room is created over HTTP, host and guest talk through the relay, a missing
// room says so, and the monitor answers only with its token.
import { expect } from 'vitest';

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
export async function missingRoom(http: string, version: number): Promise<void> {
  const guest = await client(`${http.replace(/^http/, 'ws')}/rooms/ZZZZZZ?v=${version}`);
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
