// The server's tests: the pure core and the Bun adapter (in its own process). The Cloudflare adapter has its own
// run (vitest.cloudflare.config.ts), since it starts `wrangler dev`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/core/**/*.test.ts', 'tests/bun/**/*.test.ts'] },
});
