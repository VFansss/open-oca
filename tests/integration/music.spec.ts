// Playwright: the soundtrack (design/gdd/audio.md), on the single-file build. The music is
// asked for with ?music=1 (a manual check hears none by default); a click is the first gesture
// the browser needs before audio starts. Whether a speaker sounds is not checked, only what the
// game plays and shows.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NARROW_PHONE, stickingOut } from '../shared/overflow';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

interface MusicState { music: { index: number; title: string; playing: boolean } | null; trackBanner: boolean; options: string | null; scene: string; paused: boolean }
const state = (page: Page): Promise<MusicState> => page.evaluate(() => window.game!.state as MusicState);
const saved = (page: Page): Promise<Record<string, unknown>> => page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings') ?? '{}'));

/** Opens the build with the music on and collects page errors; `scene` as the query says. */
async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(`manual=1&cheap=1&seed=7&ai=1&music=1&${query}`));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}
/** The first gesture: a click on an empty corner of the page. */
const gesture = (page: Page): Promise<void> => page.mouse.click(4, page.viewportSize()!.height - 4);
/** Runs `seconds` of game time (the banner's own clock), then draws. */
const run = (page: Page, seconds: number): Promise<void> => page.evaluate(n => window.game!.step(n), Math.round(seconds * 60));

test('the first gesture starts the theme\'s track with its banner: badge, title, artist and album, from the left (GDD 23 rules 3, 5; AC-03)', async ({ page }) => {
  const errors = await open(page, 'scene=menu');
  expect((await state(page)).music).toMatchObject({ title: 'Town Theme RPG', playing: false });
  await expect(page.locator('.trackbanner')).toBeHidden();
  await gesture(page);
  await run(page, 0.1);
  expect(await state(page)).toMatchObject({ music: { index: 0, title: 'Town Theme RPG', playing: true }, trackBanner: true });
  const banner = page.locator('.trackbanner');
  await expect(banner.locator('.tb-title')).toHaveText('Town Theme RPG');
  await expect(banner.locator('.tb-artist')).toHaveText('cynicmusic (The Cynic Project)');
  await expect(banner.locator('.tb-album')).toHaveText('Pixelsphere OST');
  await page.waitForTimeout(800); // the slide in (0.5 s) is CSS, on the page's clock
  const box = (await banner.boundingBox())!;
  expect(box.x).toBeLessThan(40); // bottom left
  expect(box.y + box.height).toBeGreaterThan(page.viewportSize()!.height / 2);
  await page.screenshot({ path: 'production/qa/evidence/music-banner-desktop-2026-12-07.png' });
  await run(page, 5.2); // slide in + hold (config_timing.json): then it slides back out
  expect((await state(page)).trackBanner).toBe(false);
  expect(errors).toEqual([]);
});

test('on a phone the banner comes from the right under the turbo switch, with the title only (GDD 23 rule 5; AC-04)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'scene=lobby');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2); });
  await gesture(page);
  await run(page, 0.1);
  const banner = page.locator('.trackbanner');
  await expect(banner.locator('.tb-title')).toBeVisible();
  await expect(banner.locator('.tb-artist')).toBeHidden();
  await expect(banner.locator('.tb-album')).toBeHidden();
  await page.waitForTimeout(800);
  const box = (await banner.boundingBox())!, turbo = (await page.locator('.turbo').boundingBox())!;
  expect(Math.round(box.x + box.width)).toBe(390); // against the right edge
  expect(box.y).toBeGreaterThanOrEqual(turbo.y + turbo.height);
  await page.screenshot({ path: 'production/qa/evidence/music-banner-phone-2026-12-07.png' });
});

test('a lone track starts again with no banner; with two tracks the end of one plays the next with its banner (GDD 23 rule 3; AC-05)', async ({ page }) => {
  await open(page, 'scene=menu');
  await gesture(page);
  await run(page, 6);
  await page.evaluate(() => window.game!.music!.ended());
  await run(page, 0.1);
  expect(await state(page)).toMatchObject({ music: { index: 0, title: 'Town Theme RPG' }, trackBanner: false });

  // The same pack with a second track on the Diorama theme: the same file under another title.
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files), path = 'themes/openoca/theme.json';
      const t = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { music: { tracks: { title: string }[] } };
      t.music.tracks.push({ ...t.music.tracks[0], title: 'Town Theme (ripresa)' });
      out.set(path, new TextEncoder().encode(JSON.stringify(t)));
      return out;
    };
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await gesture(page);
  await run(page, 6);
  await page.evaluate(() => window.game!.music!.ended());
  await run(page, 0.1);
  expect(await state(page)).toMatchObject({ music: { index: 1, title: 'Town Theme (ripresa)' }, trackBanner: true });
  await expect(page.locator('.trackbanner .tb-title')).toHaveText('Town Theme (ripresa)');
});

test('choosing another theme in the lobby plays its soundtrack, with the banner (GDD 23 rule 3; AC-03)', async ({ page }) => {
  await open(page, 'scene=lobby');
  await gesture(page);
  await run(page, 6);
  await page.locator('.lobby select.theme').selectOption('cyberpunk');
  await run(page, 0.1);
  expect(await state(page)).toMatchObject({ music: { title: 'The Rush', playing: true }, trackBanner: true });
  await expect(page.locator('.trackbanner .tb-artist')).toHaveText('Thomas Bruno');
});

test('"Options" in the main menu sets the general, music and effects volumes and the mute, saved at once; music at 0 is off (GDD 23 rule 6; AC-06)', async ({ page }) => {
  await open(page, 'scene=menu');
  await gesture(page);
  await page.locator('.mainmenu .tooptions').click();
  expect((await state(page)).scene).toBe('options');
  const panel = page.locator('.optionspanel');
  await expect(panel.locator('.vol')).toHaveCount(3);
  await panel.locator('input[data-kind="sfx_volume"]').fill('40');
  await panel.locator('input[data-kind="volume"]').fill('80');
  await expect(panel.locator('input[data-kind="volume"] + output')).toHaveText('80%');
  await page.screenshot({ path: 'production/qa/evidence/options-2026-12-07.png' });
  await panel.locator('input[data-kind="music_volume"]').fill('0');
  expect(await saved(page)).toMatchObject({ volume: 0.8, music_volume: 0, sfx_volume: 0.4 });
  expect((await state(page)).music?.playing).toBe(false);
  await panel.locator('.mute input').check();
  expect(await saved(page)).toMatchObject({ muted: true });
  await page.keyboard.press('Escape');
  await run(page, 0.1);
  expect((await state(page)).scene).toBe('menu');
});

test('the pause menu\'s note opens a music slider; 0 is "Music off"; its "Options" return to the pause menu (GDD 23 rules 6–7; AC-07)', async ({ page }) => {
  await open(page, 'scene=lobby');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2); });
  await gesture(page);
  await page.locator('.pausebtn').click();
  const note = page.locator('.menu .musicbtn'), pop = page.locator('.menu .musicpop');
  await expect(pop).toBeHidden();
  await note.click();
  await expect(note).toHaveAttribute('aria-expanded', 'true');
  await expect(pop.locator('output')).toHaveText('60%');
  await pop.locator('input').fill('30');
  await expect(pop.locator('output')).toHaveText('30%');
  await page.screenshot({ path: 'production/qa/evidence/pause-music-2026-12-07.png' });
  await pop.locator('input').fill('0');
  await expect(pop.locator('output')).toHaveText('Music off');
  expect(await saved(page)).toMatchObject({ music_volume: 0 });
  expect((await state(page)).music?.playing).toBe(false);

  await page.locator('.menu .options').click();
  expect(await state(page)).toMatchObject({ options: 'pause', paused: true });
  await expect(page.locator('.optionspanel input[data-kind="music_volume"]')).toHaveValue('0');
  await page.locator('.optionspanel .back').click();
  expect(await state(page)).toMatchObject({ options: null, paused: true, scene: 'play' });
  await expect(page.locator('.menu .resume')).toBeVisible();
});

test('the button right of the percentage turns the music off, and on again at the level it had (GDD 23 rule 7; AC-07)', async ({ page }) => {
  await open(page, 'scene=menu');
  await gesture(page);
  const pop = page.locator('.mainmenu .musicpop'), mute = pop.locator('.musicmute');
  await page.locator('.mainmenu .musicbtn').click();
  await pop.locator('input').fill('40');
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await mute.click();
  await expect(pop.locator('output')).toHaveText('Music off');
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect(pop.locator('input')).toHaveValue('0');
  expect(await saved(page)).toMatchObject({ music_volume: 0 });
  expect((await state(page)).music?.playing).toBe(false);
  await page.screenshot({ path: 'production/qa/evidence/music-mute-2026-12-13.png' });
  await mute.click();
  await expect(pop.locator('output')).toHaveText('40%');
  expect(await saved(page)).toMatchObject({ music_volume: 0.4 });
  expect((await state(page)).music?.playing).toBe(true);
});

test('saved at 0, the button turns the music on at the default volume (GDD 23 rule 7)', async ({ page }) => {
  await open(page, 'scene=menu');
  await gesture(page);
  const pop = page.locator('.mainmenu .musicpop');
  await page.locator('.mainmenu .musicbtn').click();
  await pop.locator('input').fill('0');
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await gesture(page);
  await page.locator('.mainmenu .musicbtn').click();
  await expect(pop.locator('output')).toHaveText('Music off');
  await pop.locator('.musicmute').click();
  await expect(pop.locator('output')).toHaveText('60%');
});

test('the main menu has the same music note as the pause menu; its slider is the same setting (GDD 23 rule 7; AC-07)', async ({ page }) => {
  await open(page, 'scene=menu');
  await gesture(page);
  const note = page.locator('.mainmenu .musicbtn'), pop = page.locator('.mainmenu .musicpop');
  await expect(pop).toBeHidden();
  await note.click();
  await expect(note).toHaveAttribute('aria-expanded', 'true');
  await expect(pop.locator('output')).toHaveText('60%');
  await pop.locator('input').fill('20');
  await expect(pop.locator('output')).toHaveText('20%');
  expect(await saved(page)).toMatchObject({ music_volume: 0.2 });
  await page.screenshot({ path: 'production/qa/evidence/main-menu-music-2026-12-07.png' });
  await pop.locator('input').fill('0');
  await expect(note).toHaveClass(/\boff\b/);
  expect((await state(page)).music?.playing).toBe(false);

  // The same value in the pause menu of the match that follows.
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
  await expect(page.locator('.lobby .seat').first()).toBeVisible(); // drawn after "Loading…" is painted
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2); });
  await page.locator('.pausebtn').click();
  await page.locator('.menu .musicbtn').click();
  await expect(page.locator('.menu .musicpop output')).toHaveText('Music off');
});

test('the credits name every track with its author, licence and page (GDD 23 rule 8; AC-08)', async ({ page }) => {
  await open(page, 'scene=menu');
  await page.locator('.mainmenu .tocredits').click();
  const items = page.locator('.creditspanel ul.music li');
  await expect(items).toHaveCount(10);
  for (const title of ['Town Theme RPG', 'The Rush', 'Dark Forest Theme', 'Orient Peace Valley', 'Deck the Halls', 'Weltherrscher Theme 1', 'Market on the Sea', 'Urban Theme', 'Mountain Peak', 'OMW to beat the big bad']) await expect(items.filter({ hasText: title })).toHaveCount(1);
  await expect(items.filter({ hasText: 'The Rush' })).toContainText('Thomas Bruno');
  // The CC-BY tracks name their author, as the licence asks: Christmas (2026-12-12), Marina and
  // Mountain city (2026-12-21). Market on the Sea carries the attribution its EULA asks for.
  const byAuthor: Record<string, [string, string]> = {
    'Deck the Halls': ['Dizzy Crow', 'CC-BY 4.0'],
    'Market on the Sea': ['Jonathan Shaw (www.jshaw.co.uk)', 'CC-BY 3.0'],
    'Mountain Peak': ['tcarisland', 'CC-BY 4.0'],
  };
  for (const [title, [author, licence]] of Object.entries(byAuthor)) {
    const item = items.filter({ hasText: title });
    await expect(item).toContainText(author);
    await expect(item).toContainText(licence);
  }
  const cc0 = items.filter({ hasNotText: 'Deck the Halls' }).filter({ hasNotText: 'Market on the Sea' }).filter({ hasNotText: 'Mountain Peak' });
  await expect(cc0).toHaveCount(7);
  for (const text of await cc0.allTextContents()) expect(text).toContain('CC0 1.0');
  await expect(items.locator('a')).toHaveCount(10);
  await page.screenshot({ path: 'production/qa/evidence/credits-music-2026-12-07.png' });
});

test('a whole match sounds: its start, the die, the steps, the cards and the end; none before the first gesture (GDD 23 rule 10; AC-11)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await open(page, 'scene=lobby');
  const heard = (): Promise<{ files: number; moments: Record<string, number> }> => page.evaluate(() => (window.game!.state as unknown as { sounds: { files: number; moments: Record<string, number> } }).sounds);
  expect(await heard()).toEqual({ files: 0, moments: {} });
  await gesture(page);
  await expect.poll(async () => (await heard()).files).toBe(23); // every file of config_sounds.json opens in a browser
  await page.locator('.lobby .start').click();
  await expect.poll(async () => (await heard()).moments.button).toBe(1);
  // Real time between the steps: a moment does not sound twice within its gap.
  await expect.poll(async () => {
    await page.evaluate(() => { const g = window.game!; if (document.querySelector('.card:not(.hidden) .opts button.opt')) document.querySelector<HTMLButtonElement>('.card:not(.hidden) .opts button.opt')!.click(); g.press('Space'); g.press('Enter'); g.step(30, false); });
    return (await state(page)).scene;
  }, { timeout: 90_000, intervals: [15] }).toBe('results');
  const { moments } = await heard();
  for (const m of ['start', 'roll', 'step', 'land', 'card', 'arrive', 'win']) expect(moments[m], m).toBeGreaterThan(0);
  expect(moments.win).toBe(1);
  expect(moments.defeat).toBeUndefined();
  expect(errors).toEqual([]);
});

test('the credits thank Kenney for the sounds, with a link; Back stays on the screen, also on a narrow phone in Italian (GDD 23 rule 10; AC-11)', async ({ browser }) => {
  for (const [width, height, locale, line] of [[1280, 720, 'en-GB', 'Sound effects by Kenney'], [NARROW_PHONE, 664, 'it-IT', 'Effetti sonori di Kenney']] as const) {
    const context = await browser.newContext({ viewport: { width, height }, locale }), page = await context.newPage();
    await open(page, 'scene=menu');
    await page.locator('.mainmenu .tocredits').click();
    const thanks = page.locator('.creditspanel .sounds');
    await expect(thanks).toContainText(line);
    await expect(thanks.locator('a')).toHaveAttribute('href', 'https://kenney.nl');
    if (width === 1280) { const back = (await page.locator('.creditspanel .back').boundingBox())!; expect(back.y + back.height).toBeLessThanOrEqual(720); }
    expect(await stickingOut(page, 'credits')).toEqual([]);
    await page.screenshot({ path: `production/qa/evidence/credits-sounds${width === 1280 ? '' : '-phone'}-2026-12-27.png` });
    await context.close();
  }
});
