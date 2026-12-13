// ADR-0013 decision 6: the Node adapter, started for real on a free port, through the scenario
// both adapters share, and the parts only a test can drive (the ceiling, the report timing).
import { afterEach, describe, expect, it } from 'vitest';
import { startServer, type NodeServer } from '../../src/node/server';
import { missingRoom, monitorGuarded, relayRoundTrip, TOKEN } from '../adapters/scenario';
import { CONFIG } from '../core/fixtures';

let server: NodeServer | null = null;
afterEach(async () => { await server?.close(); server = null; });

async function start(cfg = CONFIG): Promise<string> {
  server = await startServer({ config: cfg, port: 0, monitorToken: TOKEN, tickMs: 50 });
  return server.url;
}

describe('the Node server', () => {
  it('creates a room and relays between its host and its guests', async () => relayRoundTrip(await start(), CONFIG.relayVersion));

  it('tells a guest of a room that does not exist why', async () => missingRoom(await start(), CONFIG.relayVersion));

  it('serves the monitor page, and its data only with the token', async () => monitorGuarded(await start()));

  it('refuses a room past the daily ceiling with 503', async () => {
    const http = await start({ ...CONFIG, monitor: { ...CONFIG.monitor, dailySoftLimit: 1 } });
    expect((await fetch(`${http}/rooms`, { method: 'POST' })).status).toBe(201);
    const second = await fetch(`${http}/rooms`, { method: 'POST' });
    expect(second.status).toBe(503);
    expect(await second.json()).toEqual({ refused: 'daily' });
  });

  it('shows a room in the monitor once it has reported', async () => {
    const http = await start({ ...CONFIG, monitor: { ...CONFIG.monitor, reportMs: 10 } });
    await fetch(`${http}/rooms`, { method: 'POST' });
    await new Promise(resolve => setTimeout(resolve, 200));
    const day = await fetch(`${http}/monitor/api/summary?range=day`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    expect((await day.json() as { totals: Record<string, number> }).totals.room_open).toBe(1);
  });

  it('keeps the monitor off without a token', async () => {
    server = await startServer({ config: CONFIG, port: 0 });
    expect((await fetch(`${server.url}/monitor/api/live`)).status).toBe(404);
  });
});
