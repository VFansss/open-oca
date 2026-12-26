// design/gdd/performance.md: the budgets a browser check can measure (AC-01, AC-07, AC-08, AC-09, AC-10, AC-11).
// Draw calls and triangles (AC-02, AC-03) are in boot.spec.ts; the headless match (AC-04)
// is a unit test; the device budgets (AC-05, AC-06) are measured on the phone.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const BUILD = resolve('dist-single/index.html');
// 3 MB before the soundtrack; 10 MB with it inlined (2026-12-07); 15 MB for the proof of concept (2026-12-12);
// 25 MB with nine themes and their music (2026-12-21, GDD 27 rule 6).
const MAX_GZIP_BYTES = 25 * 1024 * 1024;

/** Opens the real-time build (no manual stepping) in the lobby. */
async function openLive(page: Page, query: string): Promise<void> {
  await page.goto(`${pathToFileURL(BUILD).href}?${query}&scene=lobby`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
}

interface LiveState { scene: string; humanTurn: boolean; performance: boolean; render: { frames: number } | null }
const state = (page: Page): Promise<LiveState> => page.evaluate(() => window.game!.state as LiveState);

test('AC-01: the single-file build weighs at most 25 MB with gzip', () => {
  expect(gzipSync(readFileSync(BUILD)).length).toBeLessThanOrEqual(MAX_GZIP_BYTES);
});

// Bug of 2026-12-26: the glowing themes, eight of the nine, kept the table at 60 frames a second.
for (const theme of ['openoca', 'cyberpunk']) test(`AC-07: waiting for the human with nothing moving, the table draws at most 62 frames in 2 s (${theme})`, async ({ page }) => {
  await openLive(page, 'cheap=1&seed=7&ai=1');
  await page.locator('.lobby select.theme').selectOption(theme);
  await page.evaluate(() => window.game!.press('Enter'));
  await expect.poll(async () => (await state(page)).humanTurn, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(2500); // the camera settles
  const before = (await state(page)).render!.frames;
  await page.waitForTimeout(2000);
  const drawn = (await state(page)).render!.frames - before;
  expect(drawn).toBeGreaterThan(0);
  expect(drawn).toBeLessThanOrEqual(62);
});

test('AC-09: frames of 30 ms for the first 10 s show the performance hint once; Turn on turns the mode on and saves it', async ({ page }) => {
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
  // Up to 15 s for the hint, two scene changes, then 7 s of a new match: more than the default 30 s.
  test.setTimeout(60_000);
  await page.addInitScript(() => { window.GAME_CLOCK = { now: () => (performance.now() / 1000) * 2 }; });
  await openLive(page, 'cheap=1&seed=7&ai=1');
  await page.evaluate(() => window.game!.press('Enter'));
  await expect(page.locator('.perfhint')).toBeVisible({ timeout: 15_000 });
  await page.locator('.perfhint .no').click();
  await page.evaluate(() => window.game!.press('Escape'));
  await page.locator('.menu .quit').click();
  await page.evaluate(() => window.game!.press('Enter')); // menu → first step (GDD 31 rule 1b)
  await expect.poll(async () => (await state(page)).scene).toBe('pick');
  await page.evaluate(() => window.game!.press('Enter')); // first step → lobby
  await expect.poll(async () => (await state(page)).scene).toBe('lobby');
  await page.evaluate(() => window.game!.press('Enter')); // lobby → match
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await page.waitForTimeout(7000);
  await expect(page.locator('.perfhint')).toBeHidden();
});

/** The options from the main menu, on the build as it is (no manual stepping unless asked). */
async function openOptions(page: Page, query: string): Promise<void> {
  await page.goto(`${pathToFileURL(BUILD).href}?${query}&scene=menu`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.locator('.mainmenu .tooptions').click();
}
const savedSettings = (page: Page): Promise<Record<string, unknown>> => page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings') ?? '{}'));

test('AC-10: "Show FPS" in the options puts the frame rate in a corner, saved; off takes it away (rule 12)', async ({ page }) => {
  await openOptions(page, 'cheap=1&seed=7&ai=1');
  const fps = page.locator('.hud .fps');
  await expect(fps).toBeHidden();
  await page.locator('.optionspanel .toggle input[data-kind="show_fps"]').check();
  expect(await savedSettings(page)).toMatchObject({ show_fps: true });
  await expect(fps).toBeVisible();
  await expect(fps).toHaveText(/^\d+ FPS · max \d+ ms( · idle)?$/);
  const box = (await fps.boundingBox())!, view = page.viewportSize()!;
  expect(box.x + box.width).toBeGreaterThan(view.width - 20); // top right
  expect(box.y).toBeLessThan(20);
  await page.locator('.optionspanel .back').click();
  await page.screenshot({ path: 'production/qa/evidence/fps-display-2026-12-07.png' });
  await page.reload(); // saved: it comes back on its own
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(fps).toBeVisible();
  await page.locator('.mainmenu .tooptions').click();
  await page.locator('.optionspanel .toggle input[data-kind="show_fps"]').uncheck();
  await expect(fps).toBeHidden();
  expect(await savedSettings(page)).toMatchObject({ show_fps: false });
});

test.describe('on a screen with two pixels per point', () => {
  test.use({ deviceScaleFactor: 2 });
  test('AC-11: "Performance mode" in the options lowers the pixel ratio at once and back, saved (rules 5, 12)', async ({ page }) => {
    await openOptions(page, 'manual=1&seed=7&ai=1');
    const ratio = async (): Promise<number> => ((await page.evaluate(() => window.game!.state)) as { render: { pixelRatio: number } }).render.pixelRatio;
    expect(await ratio()).toBe(2);
    const box = page.locator('.optionspanel .toggle input[data-kind="performance"]');
    await expect(box).not.toBeChecked();
    await box.check();
    expect(await ratio()).toBe(1);
    expect(await savedSettings(page)).toMatchObject({ performance: true });
    await page.screenshot({ path: 'production/qa/evidence/options-graphics-2026-12-07.png' });
    await box.uncheck();
    expect(await ratio()).toBe(2);
    expect((await state(page)).performance).toBe(false);
  });
});

// ADR-0001, Validation Criteria: the replay of a long match under 100 ms on a CPU four times
// slower. Chrome's CDP throttle (Emulation.setCPUThrottlingRate) pauses the page in slices, and on
// this machine the same code read anywhere from 63 to 1150 ms under it (2026-12-07). So the
// budget is checked as 4 × the unthrottled median; the throttled runs are only logged. The
// real check is on the phone (design/gdd/performance.md).
test('ADR-0001: the longest check match of seeds 1-100 replays from its record in under 100 ms on a CPU four times slower', async ({ page }) => {
  test.setTimeout(120_000);
  const SLOWDOWN = 4, BUDGET_MS = 100;
  await page.goto(`${pathToFileURL(BUILD).href}?manual=1&cheap=1&scene=lobby`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  const longest = await page.evaluate(() => window.game!.check!.longest(1, 100));
  const play = () => page.evaluate(s => window.game!.check!.replayMs(s), longest.seed);
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  for (let i = 0; i < 2; i++) await play(); // the record is made and cached, the code compiled
  const runs: number[] = [];
  for (let i = 0; i < 9; i++) runs.push(await play());
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  const throttled: number[] = [];
  for (let i = 0; i < 5; i++) throttled.push(await play());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const fmt = (xs: number[]) => xs.map(r => r.toFixed(1)).join(', ');
  console.log(`replay of seed ${longest.seed} (${longest.entries} log entries): ${fmt(runs)} ms, median ${median(runs).toFixed(1)} ms, ×${SLOWDOWN} = ${(SLOWDOWN * median(runs)).toFixed(1)} ms; CDP ×${SLOWDOWN} (logged only): ${fmt(throttled)} ms`);
  expect(SLOWDOWN * median(runs)).toBeLessThan(BUDGET_MS);
});

test('AC-08: three matches in one visit, the heap after the third is at most 10% over the one after the second', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`${pathToFileURL(BUILD).href}?manual=1&cheap=1&seed=7&ai=3&scene=lobby`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  const cdp = await page.context().newCDPSession(page);
  /** Plays one match through (the human rolls and takes the first option), back to the lobby. */
  const match = (): Promise<string> => page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; g.scene === 'play' && n < 200000; n += 10) { g.press('Space'); g.press('Digit1'); g.press('Enter'); g.step(10, false); }
    const end = g.scene;
    g.press('Enter'); g.step(1, true); // results → lobby
    return end;
  });
  const heap = async (): Promise<number> => {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize;
  };
  const used: number[] = [];
  for (let i = 0; i < 3; i++) {
    expect(await match()).toBe('results');
    used.push(await heap());
  }
  expect(used[2]).toBeLessThanOrEqual(used[1] * 1.1);
});
