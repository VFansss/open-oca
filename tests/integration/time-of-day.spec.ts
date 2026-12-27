// design/gdd/lighting-time-of-day.md (GDD 19): the lobby's clock, the match's hour on the
// chip and the table's light, through the game-state hook (src/hook.ts).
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

interface TimeState { minute: number | null; period: string | null; night: number | null; entries: number }
const time = (page: Page): Promise<TimeState> => page.evaluate(() => (window.game!.state as { time: TimeState }).time);

/** Steps the match `seconds` of real time, rolling for the human so it never waits on them. */
async function play(page: Page, seconds: number): Promise<void> {
  await page.evaluate(s => {
    const g = window.game!;
    for (let n = 0; n < s * 60 && g.scene === 'play'; n++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      g.step(1, false);
    }
    // A still table redraws at idle_fps: a few drawn steps so the last light is on screen.
    g.step(4, true);
  }, seconds);
}

test('the lobby offers the clock; a 1-minute cycle turns day to night on the table and logs the hours (GDD 19 AC-05, AC-06, AC-08)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  await expect(page.locator('.lobby .clockkind')).toHaveValue('ui');
  await page.locator('.lobby .clockkind').selectOption('cycle');
  await expect(page.locator('.lobby .clockfields .clock-from')).toHaveValue('08:00');
  await expect(page.locator('.lobby .clock-minutes')).toHaveValue('6'); // GDD 19, playtest of 2026-12-25
  await page.locator('.lobby .clock-from').fill('17:00');
  await page.locator('.lobby .clock-from').dispatchEvent('change');
  await page.locator('.lobby .clock-minutes').fill('1');
  await page.locator('.lobby .clock-minutes').dispatchEvent('change');
  await expect(page.locator('.lobby .clock-minutes')).toHaveValue('1');
  await page.screenshot({ path: 'production/qa/evidence/lobby-clock-2026-12-13.png' });

  // Start: 17:00 is day; the chip says so and the table is lit.
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(4, true); });
  const start = await time(page);
  // Four drawn steps at 24 game minutes a second: 17:01.
  expect(start).toMatchObject({ minute: 1021, period: 'day' });
  expect(start.night).toBe(0);
  await expect(page.locator('.clockchip')).toBeVisible();
  await expect(page.locator('.clockchip')).toContainText('17:01');
  await page.screenshot({ path: 'production/qa/evidence/clock-day-2026-12-13.png' });

  // 1 real minute is 24 hours: after 12 s it is 21:48, night; the director heard dusk and night.
  await play(page, 12);
  const later = await time(page);
  expect(later.period).toBe('night');
  expect(later.minute).toBeGreaterThanOrEqual(1300);
  expect(later.night).toBeGreaterThan(0.9);
  expect(later.entries).toBeGreaterThanOrEqual(2);
  await expect(page.locator('.clockchip')).toContainText(/^2[01]:/);
  await page.screenshot({ path: 'production/qa/evidence/clock-night-2026-12-13.png' });
  expect(errors).toEqual([]);
});

test('a fixed hour stays put: no time entries, the table at night (GDD 19 AC-04)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  await page.locator('.lobby .clockkind').selectOption('fixed');
  await expect(page.locator('.lobby .clock-at')).toHaveValue('21:00');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  await play(page, 5);
  expect(await time(page)).toMatchObject({ minute: 1260, period: 'night', night: 1, entries: 0 });
  await expect(page.locator('.clockchip')).toContainText('21:00');
  expect(errors).toEqual([]);
});

test('without a clock the interface switch is the hour, as before (GDD 19 AC-09)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  await expect(page.locator('.clockchip')).toBeHidden();
  const t = await time(page);
  expect(t.minute).toBeNull();
  expect(['day', 'night']).toContain(t.period);
  expect(errors).toEqual([]);
});

test('the lobby keeps the clock for the next visit (GDD 19 AC-07)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  await page.locator('.lobby .clockkind').selectOption('span');
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(page.locator('.lobby .clockkind')).toHaveValue('span');
  await expect(page.locator('.lobby .clock-to')).toHaveValue('22:00');
});

test('a Ruleset that fixes the clock shows it in the lobby and keeps it in the match (GDD 19 rule 4, AC-01)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  // GDD 31 rule 1b: the Ruleset is chosen in the first step, its description says the hours;
  // the lobby shows only what can be changed, so no clock row.
  await page.locator('.lobby .change').click();
  await page.locator('.picker .pick-mode', { hasText: 'Sprint' }).click();
  await page.locator('.picker .pick-ruleset', { hasText: 'Night run' }).click();
  await expect(page.locator('.picker .pick-ruleset.chosen')).toContainText('19:00 to 23:30 in 12 minutes');
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .clockfixed')).toHaveCount(0);
  await expect(page.locator('.lobby .clockkind')).toHaveCount(0);
  await page.screenshot({ path: 'production/qa/evidence/lobby-clock-fixed-2026-12-13.png' });
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(4, true); });
  expect(await time(page)).toMatchObject({ minute: 1140, period: 'dusk' });
  await expect(page.locator('.clockchip')).toContainText('19:00');
  expect(errors).toEqual([]);
});

// Playtest of 2026-12-25: with the day and night cycle the clock's hour closed the card on screen,
// so an AI's pick was never seen and the match stood still for the card's reading time.
test('the clock never closes a card: while a card holds the match, the card is on screen (GDD 30 rule 6b)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=1&ai=2&scene=lobby');
  await page.locator('.lobby .clockkind').selectOption('cycle');
  const r = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    let held = 0, blind = 0, hours = 0;
    for (let n = 0; n < 60 * 60 * 12 && g.scene === 'play' && held < 60 * 60; n++) {
      const s = g.state as { humanTurn: boolean; cardShown: boolean; hold: { type: string; total: number } | null; time: { entries: number } };
      if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      if (s.hold && s.hold.total > 1 && (s.hold.type === 'eventShown' || s.hold.type === 'chose')) { held++; if (!s.cardShown) blind++; }
      hours = s.time.entries;
      g.step(1, false);
    }
    return { held, blind, hours };
  });
  expect(r.hours).toBeGreaterThan(3); // the clock did tick
  expect(r.held).toBeGreaterThan(60 * 20); // and cards were read meanwhile
  expect(r.blind).toBe(0);
  expect(errors).toEqual([]);
});
