// ADR-0013 decision 6: the Bun adapter, started for real in its own process on a free port,
// through the scenario both adapters share, and the parts only a test can drive (the ceiling,
// the report timing). Needs `bun` on the PATH.
import { afterEach, describe, expect, it } from 'vitest';
import { rawConfig, startBun, type BunProcess } from '../adapters/bun-process';
import { ghostChallenge, ghostExpires, ghostRefuses, missingRoom, monitorDeletes, monitorGuarded, publicRoom, relayRoundTrip, TOKEN } from '../adapters/scenario';
import { CONFIG } from '../core/fixtures';

let server: BunProcess | null = null;
afterEach(async () => { await server?.close(); server = null; });

async function start(o: Parameters<typeof startBun>[0] = {}): Promise<string> {
  server = await startBun({ monitorToken: TOKEN, tickMs: 50, ...o });
  return server.url;
}

const raw = rawConfig();

describe('the Bun server', () => {
  it('creates a room and relays between its host and its guests', async () => relayRoundTrip(await start(), CONFIG.relayVersion));

  it('tells a guest of a room that does not exist why', async () => missingRoom(await start(), CONFIG.relayVersion));

  it('serves the monitor page, and its data only with the token', async () => monitorGuarded(await start()));

  it('lists a public room in GET /lobbies until it closes', async () => publicRoom(await start(), CONFIG.relayVersion));

  it('keeps a ghost challenge, and shows it whole in the monitor', async () => ghostChallenge(await start()));

  it('refuses what is malformed or too big, and changes nothing', async () => ghostRefuses(await start()));

  it('takes away a ghost, a challenge and a room from the monitor', async () => monitorDeletes(await start(), CONFIG.relayVersion));

  it('deletes an expired challenge by itself', async () => ghostExpires(await start({ config: { ...raw, ghosts: { ...raw.ghosts, days: 1 / 86_400 } } })));

  it('refuses a room past the daily ceiling with 503', async () => {
    const http = await start({ config: { ...raw, monitor: { ...raw.monitor, daily_soft_limit: 1 } } });
    expect((await fetch(`${http}/rooms`, { method: 'POST' })).status).toBe(201);
    const second = await fetch(`${http}/rooms`, { method: 'POST' });
    expect(second.status).toBe(503);
    expect(await second.json()).toEqual({ refused: 'daily' });
  });

  it('shows a room in the monitor once it has reported', async () => {
    const http = await start({ config: { ...raw, monitor: { ...raw.monitor, report_seconds: 0.01 } } });
    await fetch(`${http}/rooms`, { method: 'POST' });
    await new Promise(resolve => setTimeout(resolve, 300));
    const day = await fetch(`${http}/monitor/api/summary?range=day`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    expect((await day.json() as { totals: Record<string, number> }).totals.room_open).toBe(1);
  });

  it('keeps the monitor off without a token', async () => {
    const http = await start({ monitorToken: '' });
    expect((await fetch(`${http}/monitor/api/live`)).status).toBe(404);
  });
});
