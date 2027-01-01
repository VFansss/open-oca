// The countdown before a match (design/gdd/screens.md, GDD 22 rule 5g), offline, on the single-file
// build: ?countdown=1 asks for it in a manual check. The seconds on the left and the rules on the
// right; upright on a phone, one line at the top and the rules under it. Online: online.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NARROW_PHONE } from '../shared/overflow';

const DAY = '2026-12-27';
const MODES = ['Classica', 'Sprint', "L'oca sapiente", 'Tutti contro la volpe', 'La tana della volpe'];

async function open(page: Page, query: string, settings: Record<string, unknown> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, language: 'it', ...s })), settings);
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&cheap=1&seed=7&ai=1&${query}`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}
const steps = (page: Page, seconds: number): Promise<void> => page.evaluate(n => window.game!.step(n), Math.round(seconds * 60));
const scene = (page: Page): Promise<string> => page.evaluate(() => window.game!.scene);
/** Where the count and the rules are, and what leaves the panel or the screen on a side. */
const layout = (page: Page): Promise<{ count: DOMRect; rules: DOMRect; panel: DOMRect; out: string[] }> => page.evaluate(() => {
  const at = (s: string): DOMRect => document.querySelector(`.countdown ${s}`)!.getBoundingClientRect().toJSON() as DOMRect;
  const panel = at('.panel');
  const out = [...document.querySelectorAll('.countdown .panel *')].map(e => ({ e, b: e.getBoundingClientRect() }))
    .filter(({ b }) => b.width > 1 && (b.left < panel.left - 1 || b.right > panel.right + 1)).map(({ e }) => `${e.tagName}.${e.className}`);
  return { count: at('.count'), rules: at('.rules'), panel, out };
});

test('"Play" offline counts five seconds beside the rules, and nothing under it answers', { tag: '@ci' }, async ({ page }) => {
  const errors = await open(page, 'scene=lobby&countdown=1');
  await page.locator('.lobby .start').click();
  const count = page.locator('.countdown .num');
  await expect(count).toHaveText('5');
  await expect(page.locator('.countdown .rules h2')).toContainText('Come si gioca');
  await expect(page.locator('.countdown .rules .howto section')).toHaveCount(4);
  await expect(page.locator('.countdown .rules .ruleset b')).not.toBeEmpty();
  await expect(page.locator('.countdown .hint')).toContainText('in partita premi il tasto I');
  await expect(page.locator('.countdown .hint')).toBeInViewport({ ratio: 1 });
  const l = await layout(page);
  expect(l.count.right).toBeLessThanOrEqual(l.rules.left);
  expect(l.out).toEqual([]);
  await steps(page, 2);
  await expect(count).toHaveText('3');
  await page.screenshot({ path: `production/qa/evidence/start-countdown-desktop-${DAY}.png` });
  // No key skips it nor starts a second one.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.evaluate(() => { const g = window.game!; for (const k of ['Enter', 'Escape', 'Space']) { g.press(k); g.step(1); } });
  await expect(count).toHaveText('3');
  expect(await scene(page)).toBe('lobby');
  await steps(page, 3);
  expect(await scene(page)).toBe('play');
  await expect(page.locator('.countdown')).toBeHidden();
  expect(errors).toEqual([]);
});

for (const [name, size, scale] of [
  ['307 px', { width: NARROW_PHONE, height: 664 }, 1], ['390 px', { width: 390, height: 844 }, 1], ['360 px, text at 150%', { width: 360, height: 740 }, 1.5],
] as const)
  test(`upright on a phone (${name}) the count is one line at the top and the rules are under it, in every Mode`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'scene=menu&countdown=1', { text_scale: scale });
    for (const mode of MODES) {
      await page.locator('.mainmenu .newlocal').click();
      await page.locator('.picker .pick-mode', { hasText: mode }).click();
      await page.locator('.picker .next').click();
      await page.locator('.lobby .start').click();
      await expect(page.locator('.countdown .rules h2')).toContainText(mode);
      const l = await layout(page);
      expect(l.count.bottom, mode).toBeLessThanOrEqual(l.rules.top);
      expect(l.count.height, mode).toBeLessThan(70 * scale);
      expect(l.count.width, mode).toBeCloseTo(l.rules.width, 0); // the whole line
      expect(l.panel.top, mode).toBeGreaterThanOrEqual(0);
      expect(l.panel.bottom, mode).toBeLessThanOrEqual(size.height);
      expect(l.out, mode).toEqual([]);
      // The reminder that the rules can be read again is seen without scrolling.
      await expect(page.locator('.countdown .hint'), mode).toBeInViewport({ ratio: 1 });
      if (scale === 1 && size.width === NARROW_PHONE && (mode === MODES[0] || mode === MODES[3])) {
        await steps(page, 1.5);
        await page.screenshot({ path: `production/qa/evidence/start-countdown-phone-307-${mode === MODES[0] ? 'classic' : 'coop'}-${DAY}.png` });
      }
      await steps(page, 5.1);
      expect(await scene(page), mode).toBe('play');
      await page.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(2); });
      await page.getByRole('button', { name: 'Torna al menu principale' }).click();
    }
  });

test('on a handheld every rule of the longest Mode can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 854, height: 480 });
  await open(page, 'scene=menu&countdown=1');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-mode', { hasText: MODES[3] }).click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .start').click();
  const l = await layout(page);
  expect(l.count.right).toBeLessThanOrEqual(l.rules.left);
  expect(l.panel.bottom).toBeLessThanOrEqual(480);
  await expect(page.locator('.countdown .hint')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `production/qa/evidence/start-countdown-handheld-${DAY}.png` });
  await page.locator('.countdown .rules .ruleset').scrollIntoViewIfNeeded();
  await expect(page.locator('.countdown .rules .ruleset')).toBeInViewport({ ratio: 0.9 });
});

test('a new match from the results counts down too', async ({ page }) => {
  await open(page, 'scene=lobby&countdown=1');
  await page.locator('.lobby .start').click();
  await steps(page, 5.1);
  expect(await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 120000 && g.scene === 'play'; n++) { if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.press('Digit1'); } g.step(1, false); }
    return g.scene;
  })).toBe('results');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.countdown .num')).toHaveText('5');
  await steps(page, 5.1);
  expect(await scene(page)).toBe('play');
});

test('a playlist shows the rules of the match about to start, and the next one its own', async ({ page }) => {
  await open(page, 'scene=menu&countdown=1');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-lists').click();
  await page.locator('.picker .pick-playlist').first().click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .start').click();
  const shown = (): Promise<string | null> => page.locator('.countdown .rules .ruleset b').textContent();
  const playing = (): Promise<string> => page.evaluate(() => (window.game!.state as { ruleset: string }).ruleset);
  await expect(page.locator('.countdown .rules .playlist b')).not.toBeEmpty();
  const first = await shown();
  await steps(page, 5.1);
  expect(await scene(page)).toBe('play');
  const one = await playing();
  await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 120000 && g.scene === 'play'; n++) { if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.press('Digit1'); } g.step(1, false); }
    g.step(1);
  });
  await page.locator('.results .restart').click();
  await expect(page.locator('.countdown .num')).toHaveText('5');
  expect(await shown()).not.toBe(first);
  await steps(page, 5.1);
  expect(await playing()).not.toBe(one);
});
