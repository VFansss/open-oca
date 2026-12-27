// design/gdd/modes-rulesets.md (GDD 14) rule 30: playlists in the lobby and between matches,
// and the second map (Mode sprint, 40 tiles), through the game-state hook (src/hook.ts).
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

interface PlayState { scene: string; ruleset: string; theme: string; board: number | null; playlist: { id: string; at: number; order: number[] } | null }
const state = (page: Page): Promise<PlayState> => page.evaluate(() => window.game!.state as PlayState);

/** Plays the match on the table as the human (roll, first option, ok) until the results. */
async function finish(page: Page): Promise<string> {
  return page.evaluate(() => {
    const g = window.game!;
    for (let steps = 0; g.scene === 'play' && steps < 200000; steps += 10) {
      g.press('Space'); g.press('Digit1'); g.press('Enter');
      g.step(10, false);
    }
    g.step(1, true);
    return g.scene;
  });
}

test('the lobby plays a playlist: its matches listed, then from the results to the next one on the second map (GDD 14 AC-15, AC-16)', { tag: '@ci' }, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  // GDD 31 rule 1b: the playlist is chosen in the first step, "Change" from the lobby.
  await expect(page.locator('.lobby .playlistrow')).toHaveCount(0);
  await page.locator('.lobby .change').click();
  await page.locator('.picker .pick-lists').click();
  await page.locator('.picker .pick-playlist', { hasText: 'Grand tour' }).click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .playlistrow > span')).toHaveText('In this order, random themes');
  await expect(page.locator('.lobby .matches li')).toHaveText([
    'Sprint', 'Classic · With the director', 'The wise goose', 'Everyone against the fox · All for goose', "The fox's den · Open hand",
  ]);
  // The playlist takes the place of Mode, Ruleset and theme.
  await expect(page.locator('.lobby .ruleset')).toHaveCount(0);
  await expect(page.locator('.lobby .theme')).toHaveCount(0);
  await page.screenshot({ path: 'production/qa/evidence/lobby-playlist-2026-12-27.png' });

  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  expect(await state(page)).toMatchObject({ scene: 'play', ruleset: 'sprint', board: 40, playlist: { id: 'grand-tour', at: 0 } });
  const first = (await state(page)).theme;

  expect(await finish(page)).toBe('results');
  await expect(page.locator('.results .playlistpos')).toHaveText('Match 1 of 5 · Grand tour');
  await expect(page.locator('.results .restart')).toHaveText('Next: Classic · With the director');
  await page.screenshot({ path: 'production/qa/evidence/results-playlist-2026-12-27.png' });

  await page.locator('.results .restart').click();
  await page.evaluate(() => window.game!.step(4, true));
  expect(await state(page)).toMatchObject({ scene: 'play', ruleset: 'director', board: 63, playlist: { at: 1 } });
  expect((await state(page)).theme).not.toBe(first);
  await page.screenshot({ path: 'production/qa/evidence/playlist-second-match-2026-12-27.png' });

  // Back to the lobby ends the playlist; the choice stays for the next visit.
  expect(await finish(page)).toBe('results');
  await page.locator('.results .tolobby').click();
  expect((await state(page)).playlist).toBeNull();
  await expect(page.locator('.lobby .chosenrow')).toContainText('Grand tour');
  expect(errors).toEqual([]);
});

test('a single match is the default and "New match" plays the same again (GDD 14 rule 30)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  expect((await state(page)).playlist).toBeNull();
  expect(await finish(page)).toBe('results');
  await expect(page.locator('.results .playlistpos')).toHaveCount(0);
  await expect(page.locator('.results .restart')).toHaveText('New match');
  expect(errors).toEqual([]);
});
