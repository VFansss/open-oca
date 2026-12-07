// design/gdd/performance.md: the budgets a browser check can measure (AC-01, AC-07, AC-09).
// Draw calls and triangles (AC-02, AC-03) are in boot.spec.ts; the headless match (AC-04)
// is a unit test; the device budgets (AC-05, AC-06) are measured on the phone.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const BUILD = resolve('dist-single/index.html');
// 3 MB before the soundtrack; 10 MB with it inlined (user decision 2026-12-07, GDD 27 rule 6).
const MAX_GZIP_BYTES = 10 * 1024 * 1024;

/** Opens the real-time build (no manual stepping) in the lobby. */
async function openLive(page: Page, query: string): Promise<void> {
  await page.goto(`${pathToFileURL(BUILD).href}?${query}&scene=lobby`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
}

interface LiveState { scene: string; humanTurn: boolean; performance: boolean; render: { frames: number } | null }
const state = (page: Page): Promise<LiveState> => page.evaluate(() => window.game!.state as LiveState);

test('AC-01: the single-file build weighs at most 10 MB with gzip', () => {
  expect(gzipSync(readFileSync(BUILD)).length).toBeLessThanOrEqual(MAX_GZIP_BYTES);
});

test('AC-07: waiting for the human with nothing moving, the table draws at most 62 frames in 2 s', async ({ page }) => {
  await openLive(page, 'cheap=1&seed=7&ai=1');
  await page.evaluate(() => window.game!.press('Enter'));
  await expect.poll(async () => (await state(page)).humanTurn, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(2500); // the camera settles
  const before = (await state(page)).render!.frames;
  await page.waitForTimeout(2000);
  const drawn = (await state(page)).render!.frames - before;
  expect(drawn).toBeGreaterThan(0);
  expect(drawn).toBeLessThanOrEqual(62);
});

test('AC-09: frames of 30 ms for the first 10 s show the performance hint once; Attiva turns the mode on and saves it', async ({ page }) => {
  // A clock at twice the real speed: every 16 ms frame looks like 33 ms to the game.
  await page.addInitScript(() => { window.GAME_CLOCK = { now: () => (performance.now() / 1000) * 2 }; });
  await openLive(page, 'cheap=1&seed=7&ai=1');
  await expect(page.locator('.perfhint')).toBeHidden();
  await page.evaluate(() => window.game!.press('Enter'));
  await expect(page.locator('.perfhint')).toBeVisible({ timeout: 15_000 });
  await page.locator('.perfhint .on').click();
  await expect(page.locator('.perfhint')).toBeHidden();
  expect((await state(page)).performance).toBe(true);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings')!).performance);
  expect(saved).toBe(true);
});

test('AC-09: a hint closed with ✕ does not come back in the same visit, not even in a new match', async ({ page }) => {
  await page.addInitScript(() => { window.GAME_CLOCK = { now: () => (performance.now() / 1000) * 2 }; });
  await openLive(page, 'cheap=1&seed=7&ai=1');
  await page.evaluate(() => window.game!.press('Enter'));
  await expect(page.locator('.perfhint')).toBeVisible({ timeout: 15_000 });
  await page.locator('.perfhint .no').click();
  await page.evaluate(() => window.game!.press('Escape'));
  await page.locator('.menu .quit').click();
  await page.evaluate(() => window.game!.press('Enter')); // menu → lobby
  await expect.poll(async () => (await state(page)).scene).toBe('lobby');
  await page.evaluate(() => window.game!.press('Enter')); // lobby → match
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await page.waitForTimeout(7000);
  await expect(page.locator('.perfhint')).toBeHidden();
});
