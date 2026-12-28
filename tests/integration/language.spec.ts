// The language list of the options (design/gdd/localization.md, GDD 5 rule 1b): "Like the browser"
// or one of the game's, changed at once on every screen, also over a match in pause. Evidence for
// GDD 5 AC-12, AC-13, AC-14 and GDD 25 AC-10.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test.use({ actionTimeout: 5_000 });

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const shot = (page: Page, name: string): Promise<Buffer> => page.screenshot({ path: `production/qa/evidence/language-${name}-2026-12-26.png` });
const saved = (page: Page): Promise<{ language: string | null; name: string }> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings') ?? '{}') as { language: string | null; name: string });

/** Opens the page with these settings already saved, as they are at the first visit only: a reload keeps what the page saved. */
async function open(page: Page, query: string, settings: Record<string, unknown> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => {
    if (localStorage.getItem('open-oca.settings') === null) localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ...s }));
  }, settings);
  await page.goto(build(`manual=1&cheap=1&${query}`));
  await ready(page);
  return errors;
}
const ready = (page: Page): Promise<void> => expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');

test.describe('in an English browser', () => {
  test.use({ locale: 'en-US' });

  test('the options offer the browser\'s language and each of the game\'s by its own name; a choice changes everything at once and is kept (GDD 5 AC-12, AC-13)', async ({ page }) => {
    const errors = await open(page, 'scene=menu');
    await page.locator('.mainmenu .tooptions').click();
    const list = page.locator('.optionspanel .langpick select');
    await expect(list.locator('option')).toHaveText(['Like the browser (English)', 'English', 'Italiano']);
    await expect(list).toHaveValue('');
    await shot(page, 'options-desktop');

    await list.selectOption('it');
    await expect(page.locator('.optionspanel h1')).toHaveText('Opzioni');
    await expect(list.locator('option').first()).toHaveText('Come il browser (English)');
    await expect(list).toHaveValue('it');
    await expect(list).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    expect((await saved(page)).language).toBe('it');
    await page.locator('.optionspanel .back').click();
    await expect(page.locator('.mainmenu .newlocal')).toContainText('Partita locale');

    await page.reload();
    await ready(page);
    await expect(page.locator('.mainmenu .newlocal')).toContainText('Partita locale');

    // Back to the browser's: nothing is chosen any more.
    await page.locator('.mainmenu .tooptions').click();
    await list.selectOption('');
    await expect(page.locator('.optionspanel h1')).toHaveText('Options');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect((await saved(page)).language).toBeNull();
    expect(errors).toEqual([]);
  });

  test('the seats follow the language: "You" and the characters\' names, not a name somebody typed (GDD 5 AC-14)', async ({ page }) => {
    const errors = await open(page, 'scene=menu&ai=2');
    const toLobby = async (): Promise<void> => {
      await page.locator('.mainmenu .newlocal').click();
      await page.locator('.picker .next').click();
      await expect(page.locator('.lobby')).toBeVisible();
    };
    const names = page.locator('.lobby .seat .name');
    await toLobby();
    await expect(names.nth(0)).toHaveValue('You');
    const english = await names.nth(1).inputValue();
    await names.nth(2).fill('Zia Carla');
    await names.nth(2).press('Tab');
    expect((await saved(page)).name).toBe('You');

    await page.keyboard.press('Escape');
    await page.evaluate(() => window.game!.step(1));
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.game!.step(1));
    await page.locator('.mainmenu .tooptions').click();
    await page.locator('.langpick select').selectOption('it');
    await page.locator('.optionspanel .back').click();
    await toLobby();
    await expect(names.nth(0)).toHaveValue('Tu');
    expect(await names.nth(1).inputValue()).not.toBe(english);
    await expect(names.nth(2)).toHaveValue('Zia Carla');
    expect(errors).toEqual([]);
  });
});

test.describe('in an Italian browser', () => {
  test.use({ locale: 'it-IT' });

  test('a name saved as "You" is still no name: the seat is "Tu" (GDD 25 AC-10)', async ({ page }) => {
    const errors = await open(page, 'scene=lobby&ai=1', { name: 'You' });
    await expect(page.locator('.lobby .seat .name').first()).toHaveValue('Tu');
    expect(errors).toEqual([]);
  });

  test('on a phone the list fits, also with the text at 150% (GDD 5 rule 1b)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const errors = await open(page, 'scene=menu');
    await page.locator('.mainmenu .tooptions').click();
    const panel = page.locator('.optionspanel'), list = panel.locator('.langpick select');
    const fits = async (): Promise<void> => {
      await expect(list).toBeInViewport({ ratio: 0.99 });
      expect(await panel.evaluate(p => p.scrollWidth - p.clientWidth)).toBeLessThanOrEqual(0);
    };
    await fits();
    await shot(page, 'options-phone');
    await panel.locator('select[data-kind="text_scale"]').selectOption('1.5');
    await list.scrollIntoViewIfNeeded();
    await fits();
    await shot(page, 'options-phone-big-text');
    expect(errors).toEqual([]);
  });
});

/** Every word on the screen, seen or read aloud, in order; not the message that passes at the top, which is let go. */
function words(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walk = (el: Element): void => {
      if (!el.checkVisibility() || el.matches('.toast, .srlive, .fps')) return;
      for (const a of ['aria-label', 'title', 'placeholder']) { const v = el.getAttribute(a); if (v) out.push(`${a}: ${v}`); }
      for (const n of el.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) { const s = n.textContent!.trim(); if (s) out.push(s); } else if (n instanceof Element) walk(n);
      }
    };
    walk(document.querySelector('.hud')!);
    return out;
  });
}

/** Steps a match, the player here rolling and taking the first answer, until `sel` is on the screen for the `times`-th time; then a moment more. */
function playUntil(page: Page, sel: string, times = 1): Promise<boolean> {
  return page.evaluate(([want, count]) => {
    const g = window.game!;
    let seen = 0, was = false;
    for (let n = 0; n < 60000 && g.scene === 'play'; n++) {
      const now = document.querySelector(want) !== null;
      if (now && !was && ++seen === count) { g.step(4); return true; }
      was = now;
      const s = g.state as unknown as { humanTurn: boolean };
      if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  }, [sel, times] as const);
}

/** Pause → Options → the language, or none → back → on with the match. */
async function throughOptions(page: Page, language: string | null): Promise<void> {
  const press = (code: string): Promise<void> => page.evaluate(c => { window.game!.press(c); window.game!.step(1); }, code);
  await press('Escape');
  await page.locator('.menu .options').click();
  if (language !== null) await page.locator('.langpick select').selectOption(language);
  await page.locator('.optionspanel .back').click();
  await expect(page.locator('.menu .resume')).toHaveText('Riprendi');
  await page.locator('.menu .resume').click();
  await page.evaluate(() => window.game!.step(1));
}

const CARD = '.card:not(.hidden)';
/** What is on the table when the language changes: each kind of thing a match writes. */
const moments: readonly { name: string; ruleset: string; seed: number; stops: readonly (readonly [sel: string, times: number])[] }[] = [
  { name: 'classic', ruleset: 'director', seed: 7, stops: [[`${CARD} .opts .opt`, 1], [`${CARD} .choices li.picked`, 1], [`${CARD} .skip`, 3]] },
  { name: 'quiz', ruleset: 'quiz', seed: 3, stops: [['.card.question:not(.hidden) .opts button:not([disabled])', 1], ['.card.question.revealed:not(.hidden)', 2]] },
  { name: 'den', ruleset: 'den', seed: 7, stops: [['.hand:not(.hidden) .pcard', 1], ['.played:not(.hidden) .did.in', 1]] },
  { name: 'coop', ruleset: 'coop-all', seed: 5, stops: [[`${CARD} .outcome li`, 1], [`${CARD} .opts .opt`, 1]] },
];
/** All with a name somebody gave: a character's own stays as the match started with it (GDD 5 rule 9). */
const seats = [{ kind: 'human', name: 'Anna' }, { kind: 'ai', name: 'Bruno', named: true }, { kind: 'ai', name: 'Carla', named: true }, { kind: 'empty', name: '' }, { kind: 'empty', name: '' }];

test.describe('over a match', () => {
  for (const m of moments) {
    test(`${m.name}: changed in pause, the screen reads as if the match had been in Italian from the start (GDD 5 AC-13)`, async ({ browser }) => {
      test.setTimeout(120_000);
      const lobby = { v: 2, seats, theme: 'openoca', ruleset: m.ruleset, clock: null, playlist: null };
      const start = async (p: Page, language: string | null): Promise<string[]> => {
        const errors = await open(p, `scene=lobby&seed=${m.seed}`, { name: 'Anna', language, lobby });
        await p.locator('.lobby .start').click();
        await p.evaluate(() => window.game!.step(1, false));
        await expect.poll(() => p.evaluate(() => window.game!.scene)).toBe('play');
        return errors;
      };
      for (const [sel, times] of m.stops) {
        // The same match twice, up to the same moment: here in English and then changed, there in Italian all along.
        const contexts = await Promise.all([0, 1].map(() => browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 720 } })));
        const [a, b] = await Promise.all(contexts.map(c => c.newPage()));
        const errors = (await Promise.all([start(a, null), start(b, 'it')])).flat();
        expect(await Promise.all([playUntil(a, sel, times), playUntil(b, sel, times)]), `${sel} in English and in Italian`).toEqual([true, true]);
        const english = await words(a), hash = await a.evaluate(() => JSON.stringify(window.game!.events));
        await throughOptions(a, 'it');
        await throughOptions(b, null);
        const changed = await words(a);
        expect(changed).toEqual(await words(b));
        expect(changed).not.toEqual(english);
        expect(await a.evaluate(() => JSON.stringify(window.game!.events)), 'the match itself').toBe(hash);
        if (sel === m.stops[0][0]) await shot(a, m.name);
        expect(errors).toEqual([]);
        await Promise.all(contexts.map(c => c.close()));
      }
    });
  }
});
