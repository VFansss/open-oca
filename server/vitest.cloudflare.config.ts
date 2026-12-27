// The Cloudflare adapter's tests: the shared scenario against `wrangler dev`. One file at a time: each
// starts its own, and on GitHub one of two started together never answered (2026-12-27).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/cloudflare/**/*.test.ts'], fileParallelism: false, testTimeout: 30_000, hookTimeout: 90_000 },
});
