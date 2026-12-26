// design/gdd/accessibility.md (GDD 24): the options' accessibility section, what each setting
// does on screen, and the gamepad, through the game-state hook (src/hook.ts).
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

interface AccessState { still: boolean; readingScale: number | null; palette: string[] }
interface State { scene: string; access: AccessState; humanTurn: boolean }
const state = (page: Page): Promise<State> => page.evaluate(() => window.game!.state as unknown as State);
const saved = (page: Page): Promise<Record<string, unknown>> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings') ?? '{}') as Record<string, unknown>);

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** Opens the options from the main menu. */
async function options(page: Page): Promise<void> {
  await page.locator('.mainmenu .tooptions').click();
  await expect(page.locator('.optionspanel')).toBeVisible();
}

test('the options have an accessibility section; each setting is saved and shown at once (GDD 24 AC-01, AC-02, AC-05, AC-06)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await open(page, 'manual=1&cheap=1&scene=menu');
  await options(page);
  const panel = page.locator('.optionspanel');
  await expect(panel.locator('.access')).toHaveCount(5);

  await panel.locator('select[data-kind="text_scale"]').selectOption('1.5');
  await panel.locator('select[data-kind="reading_scale"]').selectOption('2');
  await panel.locator('select[data-kind="reduce_motion"]').selectOption('on');
  await panel.locator('input[data-kind="high_contrast"]').check();
  expect(await saved(page)).toMatchObject({ text_scale: 1.5, reading_scale: 2, reduce_motion: 'on', high_contrast: true });
  await expect(page.locator('.hud')).toHaveAttribute('data-big', '');
  await expect(page.locator('.hud')).toHaveAttribute('data-contrast', '');
  expect((await state(page)).access.still).toBe(true);
  // At 150% the panel still fits the screen: it scrolls inside, the back button is reachable.
  await panel.locator('.back').scrollIntoViewIfNeeded();
  await expect(panel.locator('.back')).toBeInViewport();
  await page.screenshot({ path: 'production/qa/evidence/options-accessibility-2026-12-13.png' });

  // The reading time reaches the match; reloading keeps everything (settings.md rule 1).
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(page.locator('.hud')).toHaveAttribute('data-big', '');
  await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 3; i++) { g.press('Enter'); g.step(2, true); } });
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  expect((await state(page)).access.readingScale).toBe(2);
  await page.evaluate(() => window.game!.step(30, true));
  await page.screenshot({ path: 'production/qa/evidence/match-big-text-2026-12-13.png' });
  expect(errors).toEqual([]);
});

for (const scale of [1, 1.5]) test(`at ${scale * 100}% text on a phone every panel stays inside the screen, side to side (GDD 24 rule 2)`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addInitScript(n => localStorage.setItem('open-oca.settings', JSON.stringify({ text_scale: n })), scale);
  const errors = await open(page, 'manual=1&cheap=1&scene=menu&lang=it&seed=5&ai=3');
  expect(await page.locator('.hud').evaluate(e => e.hasAttribute('data-big'))).toBe(scale > 1);
  const wide: string[] = [];
  /** Notes the panels and cards on show that leave the screen on a side. */
  const look = async (where: string): Promise<void> => {
    wide.push(...await page.evaluate(at => [...document.querySelectorAll('.screen .panel, .card, .detail')]
      .map(e => ({ e, b: e.getBoundingClientRect() }))
      .filter(({ b }) => b.width > 0 && (b.left < 0 || b.right > innerWidth))
      .map(({ e, b }) => `${at}: ${e.className} ${Math.round(b.left)}..${Math.round(b.right)}`), where));
  };
  await look('menu');
  await options(page);
  await look('options');
  await page.locator('.optionspanel .back').click();
  await page.locator('.mainmenu .toonline').click();
  await look('online');
  await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
  await page.locator('.mainmenu .newlocal').click();
  await look('picker');
  await page.locator('.picker .next').click();
  await look('lobby');
  await page.locator('.lobby .start').click();
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await page.evaluate(() => { window.game!.step(30, true); window.game!.press('Escape'); window.game!.step(1, true); });
  await expect(page.locator('.menu .resume')).toBeVisible();
  await look('pause');
  await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
  await page.evaluate(() => {
    const g = window.game!;
    for (let i = 0; i < 600 && document.querySelector('.card')!.classList.contains('hidden'); i++) { g.press('Space'); g.step(10, false); }
  });
  await expect(page.locator('.card')).toBeVisible();
  await look('card');
  expect(wide).toEqual([]);
  expect(errors).toEqual([]);
});

test('reduced motion on auto follows the device; on and off override it (GDD 24 AC-03)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'manual=1&cheap=1&scene=menu');
  expect((await state(page)).access.still).toBe(true);
  await options(page);
  await page.locator('select[data-kind="reduce_motion"]').selectOption('off');
  expect((await state(page)).access.still).toBe(false);
  await expect(page.locator('.hud')).not.toHaveAttribute('data-still', '');
});

test('colour-blind colours replace the theme\'s player colours in the lobby (GDD 24 AC-04)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'manual=1&cheap=1&scene=menu');
  const before = (await state(page)).access.palette;
  await options(page);
  await page.locator('input[data-kind="colorblind"]').check();
  const after = (await state(page)).access.palette;
  expect(after[0]).toBe('#e69f00');
  expect(after).not.toEqual(before);
  // Saved: the lobby of the next visit has them too.
  await page.goto(build('manual=1&cheap=1&scene=lobby'));
  await expect.poll(async () => (await state(page)).scene).toBe('lobby');
  expect((await state(page)).access.palette).toEqual(after);
  await page.evaluate(() => window.game!.step(4, true));
  await page.screenshot({ path: 'production/qa/evidence/lobby-colorblind-2026-12-13.png' });
});

test('a gamepad plays the match: A rolls, the d-pad moves the focus, B opens the pause (GDD 24 AC-07, AC-08)', async ({ page }) => {
  // A fake standard gamepad: the test sets which buttons are down.
  await page.addInitScript(() => {
    const w = window as unknown as { padDown: number[] };
    w.padDown = [];
    navigator.getGamepads = () => [{
      id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: w.padDown.includes(i), touched: false, value: w.padDown.includes(i) ? 1 : 0 })),
    } as unknown as Gamepad];
  });
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  /** Presses a button for one step, then lets it go. */
  const tap = (button: number): Promise<void> => page.evaluate(b => {
    const w = window as unknown as { padDown: number[] };
    w.padDown = [b]; window.game!.step(1, true);
    w.padDown = []; window.game!.step(1, true);
  }, button);

  // In the lobby, with nothing focused, A is Enter: Play.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tap(0);
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  // Wait for the human's turn, then A rolls the die.
  await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 2000 && !(g.state as { humanTurn: boolean }).humanTurn; i++) g.step(1, false); });
  const rolls = (): Promise<number> => page.evaluate(() => window.game!.events.filter(e => e.type === 'rolled').length);
  const before = await rolls();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tap(0);
  await expect.poll(rolls).toBe(before + 1);
  // B is Escape: the pause menu; the d-pad moves the focus onto its buttons, with a visible ring.
  await tap(1);
  await expect(page.locator('.menu')).toBeVisible();
  await tap(13);
  const focused = await page.evaluate(() => document.activeElement?.tagName ?? '');
  expect(['BUTTON', 'SELECT', 'INPUT', 'A']).toContain(focused);
  await page.screenshot({ path: 'production/qa/evidence/pause-pad-focus-2026-12-13.png' });
  expect(errors).toEqual([]);
});

test('under "Options" the main menu says what is not as usual: motion reduced by the device, the sound off (GDD 22 rule 5e)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await open(page, 'manual=1&cheap=1&scene=menu&lang=en');
  const note = page.locator('.mainmenu .menunotes');
  await expect(note).toHaveText('Reduced motion: on (from the device)');
  // Right under "Options".
  const opts = (await page.locator('.mainmenu .tooptions').boundingBox())!, box = (await note.boundingBox())!;
  expect(box.y).toBeGreaterThan(opts.y + opts.height - 1);
  expect(box.y - (opts.y + opts.height)).toBeLessThan(20);
  await page.evaluate(() => { window.game!.press('KeyM'); window.game!.step(1); });
  await expect(note).toHaveText('Reduced motion: on (from the device) · Sound off');
  await page.screenshot({ path: 'production/qa/evidence/menu-notes-desktop-2026-12-25.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'production/qa/evidence/menu-notes-phone-2026-12-25.png' });
  await page.setViewportSize({ width: 1280, height: 720 });
  // A tap opens the options; motion turned off there, only the sound is left.
  await note.click();
  await expect(page.locator('.optionspanel')).toBeVisible();
  await page.locator('select[data-kind="reduce_motion"]').selectOption('off');
  await page.locator('.optionspanel .back').click();
  await expect(note).toHaveText('Sound off');
  await page.evaluate(() => { window.game!.press('KeyM'); window.game!.step(1); });
  await expect(note).toBeHidden();
  expect(errors).toEqual([]);
});

test('with everything as usual the main menu shows no note (GDD 22 rule 5e)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await open(page, 'manual=1&cheap=1&scene=menu&lang=en');
  await expect(page.locator('.mainmenu .tooptions')).toBeVisible();
  await expect(page.locator('.mainmenu .menunotes')).toBeHidden();
  expect(errors).toEqual([]);
});
