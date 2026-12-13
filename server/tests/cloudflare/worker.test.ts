// ADR-0013 decision 6: the Cloudflare adapter in `wrangler dev` (the Workers runtime on this
// machine, no account), through the scenario both adapters share. Slow to start: it runs with
// `npm run test:cloudflare`, not with `npm test`.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { missingRoom, monitorGuarded, publicRoom, relayRoundTrip, TOKEN } from '../adapters/scenario';
import { CONFIG } from '../core/fixtures';

let dev: ChildProcess;
let http = '';

/** A port nobody is listening on. */
const freePort = (): Promise<number> => new Promise(resolve => {
  const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => resolve(p)); });
});

beforeAll(async () => {
  const port = await freePort();
  http = `http://127.0.0.1:${port}`;
  // Wrangler's own script, no shell in between: its process tree is the one to stop.
  dev = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--ip', '127.0.0.1', '--port', String(port), '--var', `MONITOR_TOKEN:${TOKEN}`, '--persist-to', '.wrangler/test'], { stdio: 'ignore' });
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${http}/health`)).ok) return; } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('wrangler dev did not start');
}, 90_000);

afterAll(() => {
  // Wrangler starts workerd as a child: on Windows the whole tree must go.
  if (process.platform === 'win32' && dev.pid) spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']);
  else dev.kill();
});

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
