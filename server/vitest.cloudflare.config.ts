// The Cloudflare adapter's tests: `wrangler dev` started once, the shared scenario against it.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/cloudflare/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 90_000 },
});
