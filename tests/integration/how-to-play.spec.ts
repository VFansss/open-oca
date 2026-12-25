// design/gdd/pack-format.md (GDD 14) rule 20b, design/gdd/lobby.md (GDD 31) rule 1c, GDD 22 rule 8c:
// every Mode's "How to play", from the lobby and from the "i" during the match.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DAY = '2026-12-25';
const MODES = [
  { name: 'Classic', it: 'Classica', ruleset: 'With the director', slug: 'classic' },
  { name: 'Sprint', it: 'Sprint', ruleset: 'Sprint', slug: 'sprint' },
  { name: 'The wise goose', it: "L'oca sapiente", ruleset: 'The wise goose', slug: 'quiz' },
  { name: 'Everyone against the fox', it: 'Tutti contro la volpe', ruleset: 'All for goose', rulesetIt: 'Tutti per oca', slug: 'coop' },
];

async function open(page: Page, query: string, settings: Record<string, unknown> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ...s })), settings);
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** From the main menu to the lobby of a Mode, with the Ruleset named. */
async function toLobby(page: Page, mode: string, ruleset: string): Promise<void> {
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pill.mode', { hasText: mode }).click();
  await page.locator('.picker .pill.ruleset', { hasText: ruleset }).first().click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby')).toBeVisible();
}

const COOP_EN = ['One team', 'The flood', 'Tiles at risk and gone', 'The fox', 'The farmer', 'Your turn'];
const COOP_IT = ['Una squadra', 'La piena', 'Caselle a rischio e sparite', 'La volpe', 'Il contadino', 'Il tuo turno'];

test('on a desktop every Mode\'s "How to play" stands in the lobby\'s right column, with no button (GDD 31 rule 1c)', async ({ page }) => {
  test.setTimeout(240_000);
  for (const m of MODES) {
    const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
    await page.setViewportSize({ width: 1280, height: 720 });
    await toLobby(page, m.name, m.ruleset);
    const col = page.locator('.lobby .howto-col');
    await expect(col).toBeVisible();
    expect(await col.locator('.howto section').count(), m.slug).toBeGreaterThanOrEqual(3);
    // Right of the options, at their height.
    const opts = (await page.locator('.lobby .options-col').boundingBox())!, box = (await col.boundingBox())!;
    expect(box.x, m.slug).toBeGreaterThan(opts.x + opts.width - 1);
    expect(Math.abs(box.y - opts.y), m.slug).toBeLessThan(4);
    await expect(page.locator('.lobby .howtobtn')).toBeHidden();
    await page.screenshot({ path: `production/qa/evidence/howto-lobby-${m.slug}-${DAY}.png` });
    expect(errors, m.slug).toEqual([]);
  }
});

test('on a tablet the "How to play" is in view too: on the right held flat, under the columns held upright (GDD 31 rule 1c)', async ({ page }) => {
  for (const [w, h, where] of [[1180, 820, 'right'], [1024, 768, 'right'], [820, 1180, 'under']] as const) {
    const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
    await page.setViewportSize({ width: w, height: h });
    await toLobby(page, MODES[3].name, MODES[3].ruleset);
    const col = page.locator('.lobby .howto-col');
    await expect(col).toBeVisible();
    await expect(page.locator('.lobby .howtobtn')).toBeHidden();
    const players = (await page.locator('.lobby .players-col').boundingBox())!, box = (await col.boundingBox())!;
    if (where === 'right') expect(box.x, `${w}x${h}`).toBeGreaterThan(players.x + players.width);
    else expect(box.y, `${w}x${h}`).toBeGreaterThan(players.y + players.height);
    await page.screenshot({ path: `production/qa/evidence/howto-lobby-tablet-${w}x${h}-${DAY}.png` });
    expect(errors, `${w}x${h}`).toEqual([]);
  }
});

test('on a phone the "How to play" is behind a button, and Esc closes it back to the lobby (GDD 31 rule 1c)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
  await page.setViewportSize({ width: 390, height: 844 });
  await toLobby(page, MODES[3].name, MODES[3].ruleset);
  await expect(page.locator('.lobby .howto-col')).toBeHidden();
  await page.locator('.lobby .howtobtn').click();
  const panel = page.locator('.matchinfo .howtopanel');
  await expect(panel.locator('h2')).toHaveText(`How to play: ${MODES[3].name}`);
  await expect(panel.locator('.howto h3')).toHaveText(COOP_EN);
  // The panel scrolls: its last paragraph and "Close" can be reached.
  await panel.locator('.close').scrollIntoViewIfNeeded();
  await expect(panel.locator('.close')).toBeInViewport();
  await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1); });
  await expect(page.locator('.matchinfo')).toBeHidden();
  await expect(page.locator('.lobby')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the cooperative "How to play" names the roles, in Italian too, by day and by night, on a desktop and a phone', async ({ page }) => {
  test.setTimeout(240_000);
  for (const ui of ['light', 'dark'] as const) {
    for (const lang of ['en', 'it'] as const) {
      const errors = await open(page, 'manual=1&cheap=1&scene=menu&seed=5&ai=3', { ui_theme: ui, language: lang });
      await page.setViewportSize({ width: 1280, height: 720 });
      await toLobby(page, lang === 'en' ? MODES[3].name : MODES[3].it, lang === 'en' ? MODES[3].ruleset : MODES[3].rulesetIt!);
      await expect(page.locator('.lobby .howto-col .howto h3')).toHaveText(lang === 'en' ? COOP_EN : COOP_IT);
      await page.screenshot({ path: `production/qa/evidence/howto-coop-${lang}-${ui}-desktop-${DAY}.png` });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.lobby .howtobtn').click();
      await expect(page.locator('.matchinfo .howto h3')).toHaveText(lang === 'en' ? COOP_EN : COOP_IT);
      await page.screenshot({ path: `production/qa/evidence/howto-coop-${lang}-${ui}-phone-${DAY}.png` });
      expect(errors, `${lang} ${ui}`).toEqual([]);
    }
  }
});

test('during the match the "i" holds the Mode\'s "How to play", folded until opened (GDD 22 rule 8c)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
  await toLobby(page, MODES[3].name, MODES[3].ruleset);
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  await page.evaluate(() => { window.game!.press('KeyI'); window.game!.step(1); });
  const fold = page.locator('.matchinfo .howtofold');
  await expect(fold.locator('summary')).toHaveText('How to play');
  await expect(fold.locator('.howto')).toBeHidden();
  await fold.locator('summary').click();
  await expect(fold.locator('.howto h3').first()).toHaveText('One team');
  await page.screenshot({ path: `production/qa/evidence/howto-match-info-coop-${DAY}.png` });
  expect(errors).toEqual([]);
});
