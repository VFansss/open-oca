// design/gdd/lobby.md rule 1b (request of 2026-12-13): the main menu's "Local match" and "Play
// online", the first step (Modes and their Rulesets, playlists, with descriptions on the right),
// then the lobby with only what the player may still change.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

interface State { scene: string; ruleset: string; playlist: { id: string } | null; paused: boolean }
const state = (page: Page): Promise<State> => page.evaluate(() => window.game!.state as unknown as State);

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

test('"Local match" opens the first step: Modes with their Rulesets, playlists, and two description boxes (GDD 31 AC-20, AC-21)', { tag: '@ci' }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await open(page, 'manual=1&cheap=1&lang=en');
  await expect(page.locator('.mainmenu .newlocal')).toHaveText('Local match');
  await expect(page.locator('.mainmenu .toonline')).toHaveText('Play online');
  await page.locator('.mainmenu .newlocal').click();
  expect((await state(page)).scene).toBe('pick');
  const picker = page.locator('.picker');
  await expect(picker.locator('.pill.mode')).toHaveText([/^ClassicPvP$/, /^The fox's denCoop$/, /^The wise goosePvP$/, /^Everyone against the foxCoop$/, /^SprintPvP$/]); // each with its kind, GDD 35 rule 26
  await expect(picker.locator('.group').nth(1).locator('.pill.ruleset')).toHaveText(['Open hand', 'Counted hand']);
  await expect(picker.locator('.group').nth(2).locator('.pill.ruleset')).toHaveText(['The wise goose', 'Feathers at stake', /^The challengeAsync PvP$/]); // GDD 33 rule 1
  await expect(picker.locator('.group').nth(3).locator('.pill.ruleset')).toHaveText(['All for goose', 'Goose for all']);
  await expect(picker.locator('.group').nth(4).locator('.pill.ruleset')).toHaveText(['Sprint', 'Night run']);
  await expect(picker.locator('.pill.playlist')).toHaveText(['Coop bonanza', 'Grand tour', 'Short matches', 'Friends no more']);
  // The saved choice (the pack's default) is chosen: both boxes show it.
  await expect(picker.locator('.pill.chosen')).toHaveText([/^Classic/, 'With the director']);
  await expect(picker.locator('.about-ruleset h3')).toContainText('With the director');

  // Choosing a Mode alone: its box is fixed; the Ruleset box follows the pointer.
  await picker.locator('.pill.mode', { hasText: 'Sprint' }).click();
  await expect(picker.locator('.about-mode h3')).toContainText('Sprint');
  await expect(picker.locator('.about-ruleset .hint')).toBeVisible();
  await picker.locator('.pill.ruleset', { hasText: 'Night run' }).hover();
  await expect(picker.locator('.about-ruleset h3')).toContainText('Night run');
  await expect(picker.locator('.about-ruleset p')).toContainText('19:00');
  // Pointing at another Mode does not move the chosen Mode's box.
  await picker.locator('.pill.mode', { hasText: 'Classic' }).hover();
  await expect(picker.locator('.about-mode h3')).toContainText('Sprint');
  await picker.locator('.pill.ruleset', { hasText: 'Night run' }).click();
  await picker.locator('.pill.playlist', { hasText: 'Short matches' }).hover();
  await expect(picker.locator('.about-ruleset h3')).toContainText('Night run');
  await page.screenshot({ path: 'production/qa/evidence/pick-mode-2026-12-13.png' });

  // Next: the lobby shows the choice with "Change", and no Mode, Ruleset or fixed clock to choose.
  await picker.locator('.next').click();
  expect(await state(page)).toMatchObject({ scene: 'lobby', ruleset: 'night-run', playlist: null });
  const lobby = page.locator('.lobby');
  await expect(lobby.locator('.chosenrow')).toContainText('Sprint');
  await expect(lobby.locator('.chosenrow')).toContainText('Night run');
  await expect(lobby.locator('select.mode, select.ruleset, select.playlist')).toHaveCount(0);
  await expect(lobby.locator('.clockkind')).toHaveCount(0);
  await page.screenshot({ path: 'production/qa/evidence/lobby-after-pick-2026-12-13.png' });

  // "Change" goes back with the choice kept.
  await lobby.locator('.change').click();
  await expect(page.locator('.picker .pill.chosen')).toHaveText([/^Sprint/, 'Night run']);
  expect(errors).toEqual([]);
});

test('a playlist chosen in the first step shows its matches; the lobby keeps the theme out (GDD 31 AC-22)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'manual=1&cheap=1&lang=en');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pill.playlist', { hasText: 'Grand tour' }).click();
  await expect(page.locator('.picker .about-mode h3')).toContainText('Grand tour');
  await expect(page.locator('.picker .about-ruleset .matches li')).toHaveCount(5);
  await page.screenshot({ path: 'production/qa/evidence/pick-playlist-2026-12-27.png' });
  await page.locator('.picker .next').click();
  expect(await state(page)).toMatchObject({ scene: 'lobby', playlist: null });
  await expect(page.locator('.lobby .chosenrow')).toContainText('Grand tour');
  await expect(page.locator('.lobby select.theme')).toHaveCount(0);
  await expect(page.locator('.lobby .playlistrow li')).toHaveCount(5);
});

test('the local lobby has no online seats; the keyboard goes menu → first step → lobby → match with Enter (GDD 31 AC-23)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&lang=en&ai=1');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  expect((await state(page)).scene).toBe('pick');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  expect((await state(page)).scene).toBe('lobby');
  // Seat 2 switches AI ↔ local, never online (GDD 31 rule 3).
  const kinds: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.locator('.seat .kind[data-i="1"]').click();
    kinds.push(await page.locator('.seat .kind[data-i="1"]').innerText());
  }
  expect(kinds).not.toContain('Online');
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); const g = window.game!; g.press('Enter'); g.step(1, true); });
  expect((await state(page)).scene).toBe('play');
});

test('"Play online" asks the name once, then offers to create a room (then the first step, online) or to join one with a pasted link (GDD 6 AC-14)', async ({ page }) => {
  // No room server here (the deployed one is never called by the checks): the room fails, the screens do not.
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'manual=1&cheap=1&lang=en&relay=http://127.0.0.1:9');
  await page.locator('.mainmenu .toonline').click();
  expect((await state(page)).scene).toBe('online');
  // No name yet: the field is empty (never the local "You"). The public rooms can be opened; this
  // page's server is not there, and the status line says so (GDD 6 rule 3c).
  await expect(page.locator('.online-entry .myname')).toHaveValue('');
  await expect(page.locator('.online-entry .open-lobbies')).toBeEnabled();
  await expect(page.locator('.online-entry .netstatus')).toHaveClass(/\bdown\b/);
  await page.screenshot({ path: 'production/qa/evidence/online-entry-2026-12-13.png' });
  // Something that is not an invite says so and stays.
  await page.locator('.online-entry .invite').fill('hello');
  await page.locator('.online-entry .join-room').click();
  await expect(page.locator('.online-entry .badcode')).toBeVisible();
  expect((await state(page)).scene).toBe('online');
  // A room needs a name: without one the screen asks for it and stays.
  await page.locator('.online-entry .create-room').click();
  await expect(page.locator('.online-entry .noname')).toBeVisible();
  await expect(page.locator('.online-entry .myname')).toBeFocused();
  expect((await state(page)).scene).toBe('online');
  await page.locator('.online-entry .myname').fill('Alessia');
  await page.locator('.online-entry .create-room').click();
  expect((await state(page)).scene).toBe('pick');
  await expect(page.locator('.picker h1')).toHaveText('New online room');
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby h1')).toHaveText('Online room');
  // The host's seat carries the name, and online there is no turbo: everyone plays at normal speed.
  await expect(page.locator('.lobby .seats .name').first()).toHaveValue('Alessia');
  await expect(page.locator('.lobby .turbo')).toHaveCount(0);
  await expect(page.locator('.lobby .help')).not.toContainText('turbo');
  // The name is kept: next time the screen has it already.
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.locator('.mainmenu .toonline').click();
  await expect(page.locator('.online-entry .myname')).toHaveValue('Alessia');
});

// GDD 22: the "i" beside the clock shows what this match is, to read; Esc or Close closes it.
for (const [label, size] of [['desktop', { width: 1280, height: 720 }], ['phone', { width: 390, height: 664 }]] as const) {
  test(`the "i" beside the clock shows the match's settings, to read (${label})`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'manual=1&cheap=1&lang=en&ai=1&scene=lobby');
    await page.locator('.lobby .start').click();
    await page.evaluate(() => window.game!.step(30, true));
    expect((await state(page)).scene).toBe('play');
    await page.locator('.topinfo .infobtn').click();
    const info = page.locator('.matchinfo');
    await expect(info).toBeVisible();
    // The Mode and the Ruleset explained (playtest of 2026-12-14), then how long it has lasted and the rest.
    await expect(info.locator('.explain .mode b')).toHaveText('Classic');
    await expect(info.locator('.explain .mode p')).toContainText('63 tiles');
    await expect(info.locator('.explain .ruleset b')).not.toBeEmpty();
    await expect(info.locator('dt')).toContainText(['Played for', 'Pack', 'Theme', 'Time of day', 'Players']);
    await expect(info.locator('.elapsed')).toHaveText(/^0:0\d$/);
    await expect(info).not.toContainText('Room');
    // Nothing to change here: no field, no select.
    await expect(info.locator('input, select')).toHaveCount(0);
    // A portrait screen puts each value under its label (request of 2026-12-14); a wide one beside it.
    const dt = (await info.locator('dt').first().boundingBox())!;
    const dd = (await info.locator('dd').first().boundingBox())!;
    if (label === 'phone') {
      expect(dd.y).toBeGreaterThanOrEqual(dt.y + dt.height - 1);
      expect(dd.x).toBeLessThan(dt.x + 2);
    } else {
      expect(dd.x).toBeGreaterThan(dt.x + dt.width);
    }
    await page.screenshot({ path: `production/qa/evidence/match-info-${label}-2026-12-14.png` });
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.game!.step(1, true));
    await expect(info).toBeHidden();
    expect((await state(page)).paused).toBe(false);
  });
}

// A short, wide handheld (request of 2026-12-13, a 16:9 console in landscape): a panel taller
// than the screen starts at the top of it and scrolls with the screen, so every button is reached.
test('on a short landscape screen the menus start at the top and scroll to their last button', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = await open(page, 'manual=1&cheap=1&lang=en&relay=' + encodeURIComponent('http://127.0.0.1:9'));
  const top = (sel: string): Promise<number> => page.locator(sel).evaluate(e => e.getBoundingClientRect().top);
  expect(await top('.mainmenu')).toBeGreaterThanOrEqual(0);
  await page.locator('.mainmenu .toonline').click();
  await expect(page.locator('.online-entry')).toBeVisible();
  expect(await top('.online-entry')).toBeGreaterThanOrEqual(0);
  const create = page.locator('.online-entry .create-room');
  const screen = page.locator('.screen:not(.hidden)').filter({ has: page.locator('.online-entry') });
  await screen.evaluate(e => e.scrollTo(0, e.scrollHeight));
  await expect(create).toBeInViewport();
  await page.screenshot({ path: 'production/qa/evidence/handheld-online-entry-2026-12-13.png' });
  // The relay here answers nobody on purpose: only that failed request may be logged.
  expect(errors.filter(e => !e.startsWith('Failed to load resource'))).toEqual([]);
  await ctx.close();
});

// Request of 2026-12-13: a change in the lobby redraws it, and it stays where the player was working.
test('a change in the lobby keeps the lobby scrolled where it was', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=lobby');
  const lobby = page.locator('.lobby');
  const kind = page.locator('.seat .kind[data-i="3"]');
  await kind.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const before = await lobby.evaluate(e => e.scrollTop);
  expect(before).toBeGreaterThan(50);
  const label = await kind.textContent();
  await kind.click();
  await expect(page.locator('.seat .kind[data-i="3"]')).not.toHaveText(label!);
  expect(await page.locator('.lobby').evaluate(e => e.scrollTop)).toBe(before);
  expect(errors).toEqual([]);
  await ctx.close();
});

// Request of 2026-12-13 (rule 10e): a full-screen switch right of the sun/moon in the main menu
// and right of the "i" in a match, for the browser's bars on a small device.
test('the full-screen switch sits in the main menu and in a match, and fills the screen', async ({ page }) => {
  await page.setViewportSize({ width: 732, height: 412 });
  const errors = await open(page, 'manual=1&cheap=1&lang=en');
  const corner = page.locator('.mainmenu .fsbtn');
  await expect(corner).toHaveAttribute('aria-label', 'Full screen');
  const right = (sel: string): Promise<number> => page.locator(sel).evaluate(e => e.getBoundingClientRect().left);
  expect(await right('.mainmenu .fsbtn')).toBeGreaterThan(await right('.mainmenu .uitoggle'));
  await page.screenshot({ path: 'production/qa/evidence/fullscreen-main-menu-2026-12-13.png' });
  await corner.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(corner).toHaveAttribute('aria-label', 'Leave full screen');
  await corner.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(false);

  await page.goto(build('manual=1&cheap=1&lang=en&scene=lobby'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.locator('.lobby .start').click();
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await page.evaluate(() => window.game!.step(1, true));
  const inMatch = page.locator('.topinfo .fsbtn');
  await expect(inMatch).toBeVisible();
  expect(await right('.topinfo .fsbtn')).toBeGreaterThan(await right('.topinfo .infobtn'));
  await page.screenshot({ path: 'production/qa/evidence/fullscreen-in-match-2026-12-13.png' });
  expect(errors).toEqual([]);
});

test('a name just typed does not swallow the click on Play: one click starts the match with that name', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&lang=en&scene=lobby');
  await page.locator('.seat .name[data-i="0"]').fill('Ada');
  // The click takes the focus from the field, whose change draws the lobby again under the pointer.
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  await expect(page.locator('.players .player').first()).toContainText('Ada');
  expect(errors).toEqual([]);
});

for (const [name, width, height] of [['phone', 307, 664], ['handheld', 854, 480], ['desktop', 1280, 720]] as const) test(`"Back" stays at the top left and "Next" or "Play" at the bottom right, from the top of the list to its end (${name}, GDD 31 AC-33)`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.addInitScript(() => localStorage.setItem('open-oca.settings', JSON.stringify({ language: 'it' })));
  const errors = await open(page, 'manual=1&cheap=1&scene=menu&seed=5&ai=3');
  await page.locator('.mainmenu .newlocal').click();
  for (const [screen, go] of [['picker', 'next'], ['lobby', 'start']] as const) {
    const panel = page.locator('.panel.lobby'), back = panel.locator('.back'), on = panel.locator(`.${go}`);
    await expect(on).toBeEnabled();
    for (const end of [false, true]) {
      await panel.evaluate((e, last) => { e.scrollTop = last ? e.scrollHeight : 0; }, end);
      const [box, b, n] = [(await panel.boundingBox())!, (await back.boundingBox())!, (await on.boundingBox())!];
      await expect(back).toBeInViewport({ ratio: 1 });
      await expect(on).toBeInViewport({ ratio: 1 });
      expect(b.x - box.x).toBeLessThan(40);
      expect(b.y - box.y).toBeLessThan(40);
      expect(box.x + box.width - n.x - n.width).toBeLessThan(40);
      expect(box.y + box.height - n.y - n.height).toBeLessThan(40);
      // Nothing lies over them: a press reaches the button.
      for (const r of [b, n]) expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button') !== null, [r.x + r.width / 2, r.y + r.height / 2])).toBe(true);
      if (!end) await page.screenshot({ path: `production/qa/evidence/back-next-${screen}-${name}-2026-12-27.png` });
    }
    // Down from the top goes through the whole list before the bar at the bottom, and is never under it.
    // (In the lobby the names and the lists take the arrows; gamepad.spec.ts goes through it with the pad.)
    if (screen === 'lobby') break;
    await panel.evaluate(e => { e.scrollTop = 0; });
    await back.focus();
    for (let i = 0; i < 60 && !(await on.evaluate(e => e === document.activeElement)); i++) {
      await page.keyboard.press('ArrowDown');
      const hidden = await page.evaluate(() => {
        const a = document.activeElement!, r = a.getBoundingClientRect(), foot = document.querySelector('.startrow.pinned')!.getBoundingClientRect();
        return !a.closest('.pinned') && r.bottom > foot.top + 1 ? a.outerHTML.slice(0, 80) : '';
      });
      expect(hidden).toBe('');
    }
    expect(await on.evaluate(e => e === document.activeElement)).toBe(true);
    await on.click();
  }
  expect(errors).toEqual([]);
});
