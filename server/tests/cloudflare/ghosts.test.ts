// ADR-0015 on the Cloudflare adapter: the ghost challenge's scenario both adapters share, on a
// Worker of its own (its calls would use up the per-network limit the other file measures), with
// challenges that live a few seconds so their deletion by the hub's alarm can be seen.
import { afterAll, beforeAll, describe, it } from 'vitest';
import { rawConfig } from '../adapters/bun-process';
import { ghostChallenge, ghostExpires, ghostRefuses, monitorDeletes, TOKEN } from '../adapters/scenario';
import { startWrangler, type WranglerProcess } from '../adapters/wrangler-process';
import { CONFIG } from '../core/fixtures';

const LIFE_SECONDS = 12;
let dev: WranglerProcess;
beforeAll(async () => {
  dev = await startWrangler({ monitorToken: TOKEN, config: { ghosts: { ...rawConfig().ghosts, days: LIFE_SECONDS / 86_400 } } });
}, 90_000);
afterAll(() => dev.close());

describe('ghost challenges on Cloudflare (wrangler dev)', () => {
  it('keeps a ghost challenge, and shows it whole in the monitor', async () => ghostChallenge(dev.url), 30_000);
  it('refuses what is malformed or too big, and changes nothing', async () => ghostRefuses(dev.url), 30_000);
  it('takes away a ghost, a challenge and a room from the monitor', async () => monitorDeletes(dev.url, CONFIG.relayVersion), 30_000);
  it('deletes an expired challenge by itself: nobody calls, the hub\'s alarm does it', async () => ghostExpires(dev.url), 60_000);
});
