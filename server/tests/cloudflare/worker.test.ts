// ADR-0013 decision 6: the Cloudflare adapter in `wrangler dev` (the Workers runtime on this
// machine, no account), through the scenario both adapters share. Slow to start: it runs with
// `npm run test:cloudflare`, not with `npm test`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { missingRoom, monitorGuarded, publicRoom, relayRoundTrip, TOKEN } from '../adapters/scenario';
import { startWrangler, type WranglerProcess } from '../adapters/wrangler-process';
import { CONFIG } from '../core/fixtures';

let dev: WranglerProcess | undefined;
let http = '';

beforeAll(async () => { dev = await startWrangler({ monitorToken: TOKEN }); http = dev.url; }, 90_000);
afterAll(() => dev?.close());

describe('the Cloudflare server (wrangler dev)', () => {
  it('creates a room and relays between its host and its guests', async () => relayRoundTrip(http, CONFIG.relayVersion), 30_000);
  it('tells a guest of a room that does not exist why', async () => missingRoom(http, CONFIG.relayVersion), 30_000);
  it('serves the monitor page, and its data only with the token', async () => monitorGuarded(http), 30_000);
  it('lists a public room in GET /lobbies until it closes', async () => publicRoom(http, CONFIG.relayVersion), 30_000);
  // Last: past it this address is turned away for the rest of the minute.
  it('turns away a network that calls too often, before any room or the monitor (429)', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 80; i++) codes.push((await fetch(`${http}/health`)).status);
    expect(codes.slice(0, 40).every(c => c === 200)).toBe(true);
    expect(codes).toContain(429);
    expect((await fetch(`${http}/rooms`, { method: 'POST' })).status).toBe(429);
  }, 30_000);
});
