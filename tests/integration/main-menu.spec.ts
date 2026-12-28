// design/gdd/screens.md rule 5: the main menu as a board-game box. The lid is a photograph of the
// theme's own table, taken by the game; the buttons fit the three screens the game is made for.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stickingOut } from '../shared/overflow';

const URL_MENU = `${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&seed=7&ai=3&scene=menu`;
const EVIDENCE = 'production/qa/evidence';
const SCREENS = [
  { name: 'phone', width: 412, height: 915 },
  { name: 'narrow', width: 307, height: 664 },
  { name: 'handheld', width: 854, height: 480 },
  { name: 'desktop', width: 1440, height: 900 },
];
/** Secondary buttons are at least a finger tall, the two main ones more (art bible, section 7). */
const TOUCH = 44, MAIN = 56;

/** The lid's picture: how many different colours a coarse grid of it holds, and its mean brightness. */
const photo = (page: Page): Promise<{ colours: number; light: number }> => page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>('.mainmenu .lidphoto')!, g = c.getContext('2d')!;
  const seen = new Set<string>();
  let sum = 0, n = 0;
  for (let y = 4; y < c.height; y += 16) for (let x = 4; x < c.width; x += 16) {
    const [r, gr, b, a] = g.getImageData(x, y, 1, 1).data;
    if (a > 0) seen.add(`${r >> 4},${gr >> 4},${b >> 4}`);
    sum += r + gr + b; n += 3;
  }
  return { colours: seen.size, light: sum / Math.max(1, n) };
});

async function openMenu(page: Page, settings: object = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => localStorage.setItem('open-oca.settings', JSON.stringify({ language: 'it', ...s })), settings);
  await page.goto(URL_MENU);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.evaluate(() => document.fonts.load('900 40px Nunito'));
  await page.evaluate(() => window.game!.step(5, true));
  return errors;
}

for (const s of SCREENS) {
  test(`the box on a ${s.name}: a photographed lid, every button on screen and big enough (GDD 22, AC-16)`, async ({ page }) => {
    await page.setViewportSize(s);
    const errors = await openMenu(page);
    expect((await photo(page)).colours).toBeGreaterThan(8);
    await expect(page.locator('.mainmenu .entries button:visible')).toHaveText(['Partita locale', 'Gioca online', 'Opzioni', 'Carica un pack', 'Crediti & Readme']);
    await expect(page.locator('.mainmenu .inside')).toHaveText('1–6 giocatori · 5 modalità · 10 temi');
    for (const b of await page.locator('.mainmenu .entries button:visible').all()) {
      const box = (await b.boundingBox())!, main = await b.evaluate(e => e.classList.contains('primary'));
      expect(box.height).toBeGreaterThanOrEqual(main ? MAIN : TOUCH);
      expect(box.y + box.height).toBeLessThanOrEqual(s.height);
    }
    // The corner's switches never sit on the title.
    const h1 = (await page.locator('.mainmenu h1').boundingBox())!, corner = (await page.locator('.mainmenu .uitoggle').boundingBox())!;
    expect(h1.y).toBeGreaterThanOrEqual(corner.y + corner.height);
    expect(await stickingOut(page, '.mainmenu')).toEqual([]);
    await page.screenshot({ path: `${EVIDENCE}/menu-box-${s.name}-2026-12-27.png` });
    expect(errors).toEqual([]);
  });
}

test('the lid is photographed again when the light changes (GDD 22, AC-16)', async ({ page }) => {
  await page.setViewportSize(SCREENS[2]);
  await openMenu(page);
  const day = await photo(page);
  await page.locator('.mainmenu .uitoggle').click();
  await page.evaluate(() => window.game!.step(120, true));
  await expect.poll(async () => (await photo(page)).light).toBeLessThan(day.light * 0.8);
  await page.screenshot({ path: `${EVIDENCE}/menu-box-night-2026-12-27.png` });
});

test('back from a match the lid shows the pawns at the start again, not where the match left them (GDD 22, AC-16)', async ({ page }) => {
  await page.setViewportSize(SCREENS[2]);
  const seats = ['human', 'ai', 'ai', 'ai', 'empty', 'empty'].map((kind, i) => ({ kind, name: `P${i}` }));
  await openMenu(page, { lobby: { v: 2, seats, theme: 'openoca', ruleset: 'original' } });
  const picture = (): Promise<string> => page.evaluate(() => document.querySelector<HTMLCanvasElement>('.mainmenu .lidphoto')!.toDataURL());
  const before = await picture();
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .seat').first()).toBeVisible();
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(900, false); g.step(1, true); });
  expect(await page.evaluate(() => (window.game!.state as { scene: string }).scene)).toBe('play');
  await page.locator('.pausebtn').click();
  await page.locator('.menu .quit').click();
  await expect(page.locator('.mainmenu')).toBeVisible();
  await page.evaluate(() => window.game!.step(5, true));
  expect(await picture() === before).toBe(true); // the whole pictures would drown the report
});
