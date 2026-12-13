// The game as `npm run dev` serves it: the source modules one by one, unbundled. The other
// checks open the single-file build, where the bundler hoists top-level declarations; an
// unbundled module runs them in order, so reading a `let` before its line throws (bug of
// 2026-12-13: `applyUiTheme()` read `dayClock` at boot and the dev page stayed blank).
import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

let server: ViteDevServer;
let url = '';

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0, strictPort: false }, logLevel: 'silent' });
  await server.listen();
  url = server.resolvedUrls!.local[0];
});

test.afterAll(async () => { await server?.close(); });

test('the dev server opens the main menu with no error', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${url}?manual=1&cheap=1`);
  await expect.poll(() => page.evaluate(() => (window as { game?: { scene?: string } }).game?.scene ?? null), { timeout: 60_000 }).toBe('menu');
  await expect(page.locator('.mainmenu')).toBeVisible();
  expect(errors).toEqual([]);
});
