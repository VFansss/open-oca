// The online checks (GDD 6, ADR-0013): each starts server/'s Bun server and plays between two
// browsers, so they take minutes. They run apart from the rest, when the online code changed:
// `npm run test:e2e:online` (needs `bun` on the PATH).
import { defineConfig } from '@playwright/test';
import { chromium, ONLINE_SPECS } from './playwright.config';

export default defineConfig({
  testDir: 'tests/integration',
  forbidOnly: !!process.env.CI,
  projects: [{ name: 'online', testMatch: ONLINE_SPECS, use: chromium }],
});
