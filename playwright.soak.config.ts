// The long run of the online matches (tests/soak/, milestone 3's gate "0 desyncs in 20 matches
// with spectators"): minutes of four browsers a match, so it runs on its own, when a gate asks for
// it: `npm run test:soak` (needs `bun` on the PATH). SOAK_MATCHES changes how many.
import { defineConfig } from '@playwright/test';
import { chromium } from './playwright.config';

export default defineConfig({
  testDir: 'tests/soak',
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: 3,
  timeout: 300_000,
  projects: [{ name: 'soak', use: chromium }],
});
