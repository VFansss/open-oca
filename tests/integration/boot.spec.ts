// Playwright: the single-file build opened from disk, driven through the
// game-state hook (src/hook.ts). npm run smoke runs only the @boot test.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stickPackZip } from '../shared/stick-figure';
import config from '../../data/config.json' with { type: 'json' };

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

/** Opens the build and collects every page error and console error; in the lobby unless the query names a scene. */
async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query.includes('scene=') ? query : `${query}&scene=lobby`));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

interface MatchState {
  scene: string;
  controller: string | null;
  humanTurn: boolean;
  match: { phase: string; ranking: string[] | null; players: { id: string; pos: number }[] } | null;
}

/** Plays a whole match as the human (roll, first option, ok) until the results screen. */
async function playMatch(page: Page): Promise<{ state: MatchState; events: number; steps: number }> {
  return page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false); // lobby → match
    let steps = 0;
    while (g.scene === 'play' && steps < 200000) {
      g.press('Space'); g.press('Digit1'); g.press('Enter');
      g.step(10, false);
      steps += 10;
    }
    return { state: g.state as never, events: (g.events ?? []).length, steps };
  });
}

test('boots to the main menu with no errors @boot', { tag: '@ci' }, async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&scene=menu');
  expect(await page.evaluate(() => window.game!.scene)).toBe('menu');
  await expect(page.locator('.hud .panel h1')).toHaveText('Open Oca');
  await expect(page).toHaveTitle('Open Oca');
  const size = await page.locator('#game').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});

// GDD 22, request of 2026-12-06: the game opens on a main menu; "Nuova partita locale" leads
// to a two-column lobby (players left, options right, "Gioca" in a row under both); on a
// phone the columns stack. "Crediti & Readme" links the source code.
test('the main menu leads to the lobby and to the credits, and back', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&scene=menu');
  await expect(page.locator('.mainmenu .newlocal')).toHaveText('Local match');
  await page.screenshot({ path: 'production/qa/evidence/main-menu-2026-12-06.png' });
  await page.locator('.mainmenu .tocredits').click();
  expect(await page.evaluate(() => window.game!.scene)).toBe('credits');
  await expect(page.locator('.creditspanel a.source')).toHaveAttribute('href', 'https://github.com/VFansss/open-oca');
  // Two columns (playtest of 2026-12-14): the game on the left, the pack in use on the right.
  const [game, packCol] = await Promise.all(['.creditspanel section.game', '.creditspanel section.pack'].map(async x => (await page.locator(x).boundingBox())!));
  expect(packCol.x).toBeGreaterThan(game.x + game.width);
  await expect(page.locator('.creditspanel section.game')).toContainText('Game version');
  await expect(page.locator('.creditspanel section.pack .packname')).toContainText('The classic game of the goose');
  await expect(page.locator('.creditspanel section.pack')).toContainText('By open-oca');
  await expect(page.locator('.creditspanel section.pack')).toContainText('Licence: CC-BY-4.0');
  // The soundtrack runs under both columns (2026-12-21): with nine tracks, Back stays on a 720 px screen.
  await expect(page.locator('.creditspanel section.soundtrack ul.music li').first()).toBeVisible();
  const music = (await page.locator('.creditspanel section.soundtrack').boundingBox())!;
  expect(music.y).toBeGreaterThanOrEqual(game.y + game.height);
  expect(music.width).toBeGreaterThan(game.width + packCol.width);
  const back = (await page.locator('.creditspanel .back').boundingBox())!;
  expect(back.y + back.height).toBeLessThanOrEqual(720);
  await page.screenshot({ path: 'production/qa/evidence/credits-two-columns-2026-12-14.png' });
  await page.setViewportSize({ width: 390, height: 664 });
  const [g2, p2, m2] = await Promise.all(['.creditspanel section.game', '.creditspanel section.pack', '.creditspanel section.soundtrack'].map(async x => (await page.locator(x).boundingBox())!));
  expect(p2.y).toBeGreaterThanOrEqual(g2.y + g2.height);
  expect(m2.y).toBeGreaterThanOrEqual(p2.y + p2.height);
  await page.screenshot({ path: 'production/qa/evidence/credits-phone-2026-12-14.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(1, true); });
  expect(await page.evaluate(() => window.game!.scene)).toBe('menu');
  // GDD 31 rule 1b: Enter opens the first step, Enter again the lobby; Back goes one step back each time.
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); g.press('Enter'); g.step(1, true); });
  expect(await page.evaluate(() => window.game!.scene)).toBe('lobby');
  await page.locator('.lobby .back').click();
  expect(await page.evaluate(() => window.game!.scene)).toBe('pick');
  await page.locator('.picker .back').click();
  expect(await page.evaluate(() => window.game!.scene)).toBe('menu');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
  await expect(page.locator('.lobby')).toBeVisible();
});

for (const [name, size, sideBySide] of [['desktop', { width: 1280, height: 720 }, true], ['phone', { width: 390, height: 844 }, false]] as const) {
  test(`the lobby has players and match options ${sideBySide ? 'side by side' : 'one under the other'}, "Play" under both (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'manual=1&cheap=1');
    const players = (await page.locator('.lobby .players-col').boundingBox())!;
    const options = (await page.locator('.lobby .options-col').boundingBox())!;
    if (sideBySide) {
      expect(options.x).toBeGreaterThanOrEqual(players.x + players.width);
      expect(Math.abs(options.y - players.y)).toBeLessThan(4);
    } else {
      expect(options.y).toBeGreaterThanOrEqual(players.y + players.height);
    }
    // "Play" is in view at once; at the end of the list nothing is under its bar (GDD 31 AC-33).
    await expect(page.locator('.lobby .start')).toBeInViewport({ ratio: 1 });
    await page.locator('.lobby').evaluate(e => { e.scrollTop = e.scrollHeight; });
    const start = (await page.locator('.lobby .startrow').boundingBox())!;
    const ends = await page.locator('.lobby .cols > .col:visible').evaluateAll(cs => cs.map(c => c.getBoundingClientRect().bottom));
    expect(start.y + 1).toBeGreaterThanOrEqual(Math.max(...ends));
    await page.locator('.lobby').evaluate(e => { e.scrollTop = 0; });
    await page.screenshot({ path: `production/qa/evidence/lobby-${name}-2026-12-06.png` });
  });
}

test('without WebGL it shows a readable error screen instead of crashing', async ({ page }) => {
  // Arrange: a browser that refuses every WebGL context, as Firefox does in a VM without a GPU.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      if (kind.startsWith('webgl')) return null;
      return (original as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof original;
  });
  const uncaught: string[] = [];
  page.on('pageerror', e => uncaught.push(e.message));

  // Act
  await page.goto(build('manual=1&cheap=1'));
  await expect.poll(() => page.evaluate(() => window.game?.scene ?? null)).toBe('error');

  // Assert
  await expect(page.locator('.fatal')).toBeVisible();
  await expect(page.locator('.fatal')).toContainText('3D');
  expect(uncaught).toEqual([]);
});

test('a full match against one AI ends on the results screen with a ranking', { tag: '@ci' }, async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const { state, events } = await playMatch(page);
  expect(state.scene).toBe('results');
  expect(state.match!.ranking).toHaveLength(2);
  expect(events).toBeGreaterThan(20);
  await expect(page.locator('.results ol:not(.loglines) > li')).toHaveCount(2);
  // GDD 11, AC-07: Enter on the results goes back to the lobby.
  expect(await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, false); return g.scene; })).toBe('lobby');
  expect(errors).toEqual([]);
});

test('the same seed plays the same match', { tag: '@ci' }, async ({ page }) => {
  test.setTimeout(90_000); // two whole matches: 18 s alone, past the default 30 s under a full run
  await open(page, 'manual=1&cheap=1&seed=11&ai=2');
  const first = await playMatch(page);
  await open(page, 'manual=1&cheap=1&seed=11&ai=2');
  const second = await playMatch(page);
  expect(second.state.match).toEqual(first.state.match);
  expect(second.events).toBe(first.events);
});

test('a real match gets a fresh random seed, a manual check the fixed one (GDD 31, rule 10)', async ({ page }) => {
  const seedOfNewMatch = async (query: string): Promise<number> => {
    await open(page, query);
    await page.evaluate(() => { window.game!.press('Enter'); window.game!.step(1, false); window.game!.step(60 * 6, false); }); // past the countdown of a real match (GDD 22 rule 5g)
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    return page.evaluate(() => (window.game!.state as { seed: number }).seed);
  };
  const first = await seedOfNewMatch('cheap=1');
  const second = await seedOfNewMatch('cheap=1');
  expect(first).not.toBe(second);
  expect([first, second]).not.toContain(1);
  expect(await seedOfNewMatch('manual=1&cheap=1')).toBe(1);
  expect(await seedOfNewMatch('manual=1&cheap=1&seed=9')).toBe(9);
});

test('the human can roll only when the screen has caught up', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=3&ai=1');
  const r = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    const s = () => g.state as { humanTurn: boolean; match: { players: { pos: number }[] } };
    g.press('Space'); g.step(1, false); // too early: the loop is still being shown
    const early = s().match.players[0].pos;
    let n = 0;
    while (!s().humanTurn && n++ < 600) g.step(1, false);
    const ready = s().humanTurn;
    g.press('Space'); g.step(1, false);
    return { early, ready, after: s().match.players[0].pos };
  });
  expect(r.early).toBe(0);
  expect(r.ready).toBe(true);
  expect(r.after).toBeGreaterThan(0);
});

// The playtest of 2026-12-14: whose turn it is was not clear. "You" beside this device's player,
// "Now" beside the player whose turn it is: right of the rows on a wide screen, left on a phone.
for (const [label, size] of [['desktop', { width: 1280, height: 720 }], ['phone', { width: 390, height: 664 }]] as const) {
  test(`"You" marks this device's player and "Now" slides to the player whose turn it is (${label})`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'manual=1&cheap=1&seed=5&ai=1&lang=en');
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const centre = (b: { y: number; height: number }) => b.y + b.height / 2;
    // The human's turn: "Now" sits on "You", beside the human's row.
    await page.evaluate(() => {
      const g = window.game!;
      g.press('Enter'); g.step(1, false);
      let n = 0;
      while (!(g.state as { humanTurn: boolean }).humanTurn && n++ < 600) g.step(1, false);
      g.step(30, true);
    });
    await expect(page.locator('.side .mark.you')).toHaveText('You');
    await expect(page.locator('.side .mark.now')).toHaveText('Now');
    await expect(page.locator('.side .mark.now')).toHaveClass(/onyou/);
    const row = await box('.player.turn'), you = await box('.side .mark.you');
    expect(Math.abs(centre(you) - centre(row))).toBeLessThan(4);
    if (label === 'desktop') expect(you.x).toBeGreaterThan(row.x + row.width);
    else expect(you.x + you.width).toBeLessThan(row.x);
    // "Now" slides in real time (.35 s) and stops on "You", a little up and to the side.
    await expect.poll(async () => Math.abs(centre(await box('.side .mark.now')) - centre(you) + 15)).toBeLessThan(4);
    await page.screenshot({ path: `production/qa/evidence/marks-your-turn-${label}-2026-12-14.png` });
    // The AI's turn: "Now" has slid to its row, "You" stays on the human's.
    await page.evaluate(() => {
      const g = window.game!;
      g.press('Space'); g.step(1, false);
      let n = 0;
      // Until the screen has caught up with the AI's turn: its row is the one on screen.
      const s = () => g.state as { actor: string | null; controller: string | null };
      while (!(s().actor === 'p1' && s().controller === 'caughtUp') && n++ < 3000) { g.press('Enter'); g.step(1, false); }
      g.step(1, true);
    });
    await expect(page.locator('.side .mark.now')).not.toHaveClass(/onyou/);
    const ai = await box('.player.turn');
    // It slides in real time (.35 s): wait for it to get there.
    await expect.poll(async () => Math.abs(centre(await box('.side .mark.now')) - centre(ai))).toBeLessThan(4);
    expect(Math.abs(centre(await box('.side .mark.you')) - centre(ai))).toBeGreaterThan(10);
    await page.screenshot({ path: `production/qa/evidence/marks-ai-turn-${label}-2026-12-14.png` });
  });
}

// Request of 2026-12-21: Chrome on a phone drew its bars in the page's leftover colour. They take
// the sky's, by day and by night, and the page behind the canvas has it too.
test('the browser bars take the colour of the sky behind the table, light by day and dark by night', async ({ browser }) => {
  const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  const lum = (hex: string) => [1, 3, 5].reduce((a, i) => a + parseInt(hex.slice(i, i + 2), 16), 0);
  const bar = async (ui: 'light' | 'dark'): Promise<string> => {
    const page = await browser.newPage();
    await page.addInitScript(v => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ui_theme: v })), ui);
    await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
    const [meta, behind] = await page.evaluate(() => [document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content, getComputedStyle(document.documentElement).backgroundColor]);
    expect(meta).toMatch(/^#[0-9a-f]{6}$/);
    expect(behind).toBe(rgb(meta));
    await page.close();
    return meta;
  };
  const day = await bar('light'), night = await bar('dark');
  expect(lum(night)).toBeLessThan(lum(day) - 60);
});

test('the mobile bottom inset follows the selected theme and leaves the HUD above the gesture bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ui_theme: 'light' })));
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=lobby');
  // Desktop Chromium's mobile viewport has no native gesture bar.
  await page.evaluate(() => document.documentElement.style.setProperty('--game-safe-bottom', '28px'));
  const bar = () => page.evaluate(() => {
    const bottom = getComputedStyle(document.body, '::after');
    return {
      meta: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content,
      fill: bottom.backgroundColor,
      height: bottom.height,
      hudBottom: innerHeight - document.querySelector('.hud')!.getBoundingClientRect().bottom,
    };
  });
  await page.locator('.lobby select.theme').selectOption('sol-y-socarrat');
  await expect.poll(bar).toEqual({ meta: '#ffd094', fill: 'rgb(255, 208, 148)', height: '28px', hudBottom: 28 });
  await page.locator('.lobby select.theme').selectOption('marina');
  await expect.poll(bar).toEqual({ meta: '#cfe6f0', fill: 'rgb(207, 230, 240)', height: '28px', hudBottom: 28 });
});

// Bug of 2026-12-26: a table built on the canvas of the one before took over its additive blending,
// left by the night's halos, and its first frame summed up to white.
test('the first frame of a match in the dark interface is dark too, not a white flash', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark', viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
  await open(page, 'manual=1&seed=7&scene=menu');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .start').click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  // The mean light of the screen, 0–255: the match's table is drawn once, by its first resize.
  const light = async (): Promise<number> => page.evaluate(async png => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return sum / 1024;
  }, (await page.screenshot()).toString('base64'));
  const first = await light();
  await page.evaluate(() => window.game!.step(1, true));
  expect(Math.abs(first - await light())).toBeLessThan(25);
  await ctx.close();
});

// Request of 2026-12-21: with a pack of figures the lobby took seconds on a phone, after a "Next"
// that did nothing to show it. It says "Loading…" at once, then the lobby comes.
test('"Next" in the Mode picker says "Loading…" as soon as it is pressed, then the lobby opens', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu&lang=en');
  await page.locator('.mainmenu .newlocal').click();
  const said = await page.evaluate(() => {
    const next = document.querySelector<HTMLButtonElement>('.picker .next')!;
    next.click();
    return [next.textContent, next.disabled, document.querySelectorAll('.lobby .seat').length];
  });
  expect(said).toEqual(['Loading…', true, 0]); // the lobby is drawn after the next paint
  await expect(page.locator('.lobby .seat').first()).toBeVisible();
});

// Request of 2026-12-21, on a phone: the players' list covered the hour, info and full screen
// at the top; "Back to focus" covered the roll button at the bottom.
test('on a narrow phone the players clear the top buttons and "Back to focus" clears the roll button', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, locale: 'it-IT' });
  const page = await ctx.newPage();
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    let n = 0;
    while (!(g.state as { humanTurn: boolean }).humanTurn && n++ < 600) g.step(1, false);
    g.step(30, true);
    document.querySelector('.hud .focus')!.classList.remove('hidden');
  });
  await expect(page.locator('.actions .roll')).toBeVisible();
  const apart = (r: { x: number; y: number; width: number; height: number }, a: { x: number; y: number; width: number; height: number }): boolean =>
    r.x + r.width <= a.x || a.x + a.width <= r.x || r.y + r.height <= a.y || a.y + a.height <= r.y;
  const side = (await page.locator('.side').boundingBox())!;
  const tops = (await Promise.all((await page.locator('.pausebtn, .topinfo > *').all()).map(async t => [await t.boundingBox(), await t.evaluate(e => e.className)] as const))).filter(([b]) => b !== null);
  expect(tops.length).toBeGreaterThan(2); // pause, info, full screen
  for (const [b, name] of tops) expect(apart(side, b!), `the players cover ${name}`).toBe(true);
  expect(apart((await page.locator('.hud .focus').boundingBox())!, (await page.locator('.actions .roll').boundingBox())!)).toBe(true);
  await page.screenshot({ path: 'production/qa/evidence/phone-top-and-focus-2026-12-21.png' });
  await ctx.close();
});

// GDD 21 rule 7b (playtest of 2026-12-14): on a wide screen the messages go to a log at the top
// right, newest first, names bold in their colour, a change in green or red under its cause.
test('the event log replaces the top messages on a wide screen, cycles four looks and resizes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'manual=1&cheap=1&seed=5&ai=1&lang=en');
  // Play turns until the log holds a change of an attribute and a few lines.
  const played = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 20000; n++) {
      if (document.querySelector('.eventlog .loglines li.sub .delta') && document.querySelectorAll('.eventlog .loglines li').length >= 6) break;
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      if (document.querySelector('.actions .act.opt')) (document.querySelector('.actions .act.opt') as HTMLElement).click();
      g.step(1, false);
    }
    g.step(1, true);
    return document.querySelectorAll('.eventlog .loglines li').length;
  });
  expect(played).toBeGreaterThanOrEqual(6);
  const log = page.locator('.eventlog');
  await expect(log).toHaveClass(/strong/);
  await expect(log).toBeVisible();
  // The toasts stay away while the log is on.
  await expect(page.locator('.toast')).toBeHidden();
  // Names bold in the seat's colour, a change marked good or bad.
  const who = page.locator('.eventlog .loglines b.who').first();
  expect(await who.getAttribute('style')).toMatch(/--pc:#[0-9a-f]{6}/i);
  expect(await who.evaluate(b => getComputedStyle(b).fontWeight)).toBe('800');
  await expect(page.locator('.eventlog .loglines li.sub .delta').first()).toHaveClass(/good|bad/);
  // Newest first: after one more roll its line is on top, once the die has stopped (playtest of
  // 2026-12-15: not while it tumbles). The die's border is the roller's colour.
  const roll = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 3000; n++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.step(1, false); break; }
      if (document.querySelector('.actions .act.opt')) (document.querySelector('.actions .act.opt') as HTMLElement).click();
      g.step(1, false);
    }
    g.step(1, true);
    const top = (): string => document.querySelector('.eventlog .loglines li')!.textContent!;
    const tumbling = top();
    const edge = document.querySelector('.die svg rect')!.getAttribute('stroke');
    g.step(60, true);
    return { tumbling, stopped: top(), edge };
  });
  expect(roll.tumbling).not.toMatch(/rolls \d+/);
  expect(roll.stopped).toMatch(/^You rolls \d+$/);
  const youColor = await page.locator('.side .player').first().evaluate(r => getComputedStyle(r).getPropertyValue('--c').trim());
  expect(roll.edge?.toLowerCase()).toBe(youColor.toLowerCase());
  // The newest line fades in (in real time): wait it out for the picture.
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'production/qa/evidence/event-log-strong-2026-12-14.png' });
  // The switch cycles strong → light → faint → off; L does the same.
  const toggle = page.locator('.eventlog .logtoggle');
  await toggle.click();
  await expect(log).toHaveClass(/light/);
  await page.screenshot({ path: 'production/qa/evidence/event-log-light-2026-12-14.png' });
  await page.evaluate(() => { const g = window.game!; g.press('KeyL'); g.step(1, true); });
  await expect(log).toHaveClass(/faint/);
  await page.screenshot({ path: 'production/qa/evidence/event-log-faint-2026-12-14.png' });
  await toggle.click();
  await expect(log).toHaveClass(/off/);
  await expect(page.locator('.eventlog .loglines')).toBeHidden();
  await expect(toggle).toBeVisible();
  // Off: the next message is a toast again.
  await expect.poll(() => page.evaluate(() => {
    const g = window.game!;
    for (let i = 0; i < 30; i++) { if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space'); g.step(1, false); }
    g.step(1, true);
    return !document.querySelector('.toast')!.classList.contains('hidden');
  }), { timeout: 20_000 }).toBe(true);
  await page.screenshot({ path: 'production/qa/evidence/event-log-off-2026-12-14.png' });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings')!) as { event_log: string; event_log_size: { w: number; h: number } | null });
  expect((await saved()).event_log).toBe('off');
  await toggle.click();
  await expect(log).toHaveClass(/strong/);
  // The bottom-left corner drags: left widens the panel, down makes it taller; the size is kept.
  const before = (await log.boundingBox())!;
  const grip = (await page.locator('.eventlog .loggrip').boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 - 120, grip.y + grip.height / 2 + 60, { steps: 5 });
  await page.mouse.up();
  const after = (await log.boundingBox())!;
  expect(after.width).toBeGreaterThan(before.width + 100);
  expect(after.height).toBeGreaterThan(before.height + 40);
  expect(Math.abs(after.x + after.width - (before.x + before.width))).toBeLessThan(2);
  expect((await saved()).event_log_size).toEqual({ w: Math.round(after.width), h: Math.round(after.height) });
  // The corner is square, so the grip shows whole (playtest of 2026-12-15).
  expect(await log.evaluate(l => getComputedStyle(l).borderBottomLeftRadius)).toBe('0px');
  // The handle at the top left moves the panel down only; the place is kept.
  const handle = (await page.locator('.eventlog .logmove').boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 - 200, handle.y + handle.height / 2 + 120, { steps: 5 });
  await page.mouse.up();
  const moved = (await log.boundingBox())!;
  expect(Math.abs(moved.y - after.y - 120)).toBeLessThan(2);
  expect(Math.abs(moved.x - after.x)).toBeLessThan(2);
  expect(await saved()).toMatchObject({ event_log_top: Math.round(moved.y) });
  await page.screenshot({ path: 'production/qa/evidence/event-log-moved-2026-12-15.png' });
});

// GDD 21 rule 7c: out of debug mode the results show the ranking alone, with no way to the log.
test('out of debug mode the results have no event log and no button for it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&lang=en');
  const { state } = await playMatch(page);
  expect(state.scene).toBe('results');
  await expect(page.locator('.results .tolobby')).toBeVisible();
  await expect(page.locator('.results .showlog')).toHaveCount(0);
  await expect(page.locator('.results .matchlog')).toHaveCount(0);
});

// GDD 21 rule 7c (playtest of 2026-12-15): in debug mode "Event log", left of "Back to the lobby",
// opens the match's log on the right of the ranking, to read again and copy.
test('in debug mode the Event log button opens the match log beside the ranking, and Copy copies it as text', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  await page.addInitScript(() => { if (!localStorage.getItem('open-oca.settings')) localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, debug: true })); });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&lang=en');
  const { state } = await playMatch(page);
  expect(state.scene).toBe('results');
  // Closed at first: the ranking stands alone, the button sits left of "Back to the lobby".
  await expect(page.locator('.results .matchlog')).toBeHidden();
  const show = page.locator('.results .startrow .showlog');
  await expect(show).toHaveText('Event log');
  const back = (await page.locator('.results .startrow .tolobby').boundingBox())!;
  const showBox = (await show.boundingBox())!;
  expect(showBox.x + showBox.width).toBeLessThanOrEqual(back.x);
  // One row, each label on one line.
  expect(Math.abs(showBox.y - back.y)).toBeLessThan(2);
  expect(showBox.height).toBeLessThan(50);
  await page.screenshot({ path: 'production/qa/evidence/results-log-closed-2026-12-15.png' });
  await show.click();
  await expect(show).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.results .matchlog')).toBeVisible();
  const lines = page.locator('.results .matchlog ol.loglines > li');
  expect(await lines.count()).toBeGreaterThan(20);
  await expect(lines.first()).toContainText('Match over');
  await expect(page.locator('.results .matchlog b.who').first()).toBeVisible();
  // The log is right of the ranking.
  const ranking = (await page.locator('.results ol:not(.loglines)').boundingBox())!;
  const log = (await page.locator('.results .matchlog').boundingBox())!;
  expect(log.x).toBeGreaterThan(ranking.x + ranking.width);
  await page.screenshot({ path: 'production/qa/evidence/results-match-log-2026-12-15.png' });
  await page.locator('.results .copylog').click();
  await expect(page.locator('.copiednote')).toHaveText('Match log copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.split('\n')[0]).toContain('Match over');
  expect(text).toMatch(/\n {4}\S+: [+-]\d+ /);
  expect(text.split('\n').length).toBe(await lines.count());
  // Pressed again, it closes.
  await show.click();
  await expect(page.locator('.results .matchlog')).toBeHidden();
  await ctx.close();
});

test('on a phone the event log is not shown and the messages stay on top, in their short form', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, 'manual=1&cheap=1&seed=5&ai=1&lang=en');
  // The messages shown while a few turns are played (playtest of 2026-12-15: short on a phone).
  const said = await page.evaluate(() => {
    const g = window.game!;
    const seen = new Set<string>();
    g.press('Enter'); g.step(1, false);
    for (let i = 0; i < 4000 && ![...seen].some(t => t.includes('🎲')); i++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      if (document.querySelector('.actions .act.opt')) (document.querySelector('.actions .act.opt') as HTMLElement).click();
      g.step(1, false);
      const toast = document.querySelector('.toast')!;
      if (!toast.classList.contains('hidden') && toast.textContent) seen.add(toast.textContent);
    }
    g.step(1, true);
    return [...seen];
  });
  expect(said.some(t => /^\S+ · 🎲 \d+$/.test(t))).toBe(true);
  expect(said.filter(t => / rolls \d| moves (forward|back) /.test(t))).toEqual([]);
  await expect(page.locator('.eventlog')).toBeHidden();
});

// Playtest of 2026-12-28: the die rolled under the NOW tag. The card had its own fix (2026-12-25), the die and the messages did not.
for (const [size, viewport] of [['307', { width: 307, height: 683 }], ['360', { width: 360, height: 740 }]] as const) {
  test(`on a phone ${size} px wide the die is over the YOU and NOW tags (GDD 21 rule 2)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, 'manual=1&cheap=1&seed=5&ai=3&lang=it');
    const top = await page.evaluate(() => {
      const g = window.game!;
      g.press('Enter'); g.step(1, false);
      const die = document.querySelector<HTMLElement>('.die')!, seen: string[] = [];
      for (let i = 0; i < 20000 && seen.length < 3; i++) {
        if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
        (document.querySelector('.actions .act.opt') as HTMLElement | null)?.click();
        g.step(1, false);
        if (die.classList.contains('hidden')) continue;
        const d = die.getBoundingClientRect();
        for (const mark of document.querySelectorAll<HTMLElement>('.mark:not(.hidden)')) {
          const m = mark.getBoundingClientRect();
          const l = Math.max(d.left, m.left), r = Math.min(d.right, m.right), t = Math.max(d.top, m.top), b = Math.min(d.bottom, m.bottom);
          if (r - l < 4 || b - t < 4) continue;
          die.style.pointerEvents = mark.style.pointerEvents = 'auto'; // so that the page can say which is on top
          // Both must be at the point: a rolling die is tilted, and its rectangle has empty corners.
          const at = document.elementsFromPoint((l + r) / 2, (t + b) / 2).filter(x => x === die || x === mark);
          if (at.length === 2) seen.push(at[0] === die ? 'die' : 'mark');
          die.style.pointerEvents = mark.style.pointerEvents = '';
        }
      }
      g.step(1, true);
      return seen;
    });
    await page.screenshot({ path: `production/qa/evidence/die-over-tags-phone-${size}-2026-12-28.png` });
    expect(top.length).toBeGreaterThan(0); // they do cross at this width
    expect([...new Set(top)]).toEqual(['die']);
  });
}

// Playtest of 2026-12-28: "Alex · The gull" alone did not say what the gull does.
test('on a phone the message of a special tile says under its name what the tile does (GDD 21 rule 7)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, 'manual=1&cheap=1&seed=5&ai=1&lang=en');
  const said = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let i = 0; i < 20000; i++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      (document.querySelector('.actions .act.opt') as HTMLElement | null)?.click();
      g.step(1, false);
      const effect = document.querySelector('.toast:not(.hidden) .effect');
      if (effect) { g.step(1, true); return [document.querySelector('.toast b')!.textContent, effect.textContent]; }
    }
    return null;
  });
  expect(said).not.toBeNull();
  expect(said![0]).toMatch(/^\S+ · \D+$/);
  expect(said![1]!.length).toBeGreaterThan(5);
  const box = (await page.locator('.toast').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'production/qa/evidence/toast-effect-phone-2026-12-28.png' });
});

// Playtest of 2026-12-15: the plain button left of the log's switch turns its lines short and back.
test('the short-lines button turns the log lines short and back, and the choice is kept', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'manual=1&cheap=1&seed=5&ai=1&lang=en');
  await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 20000; n++) {
      const texts = [...document.querySelectorAll('.eventlog .loglines li')].map(li => li.textContent ?? '');
      if (document.querySelector('.eventlog .loglines li.sub .delta') && texts.some(t => / moves (forward|back) /.test(t)) && texts.some(t => / rolls \d/.test(t))) break;
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      if (document.querySelector('.actions .act.opt')) (document.querySelector('.actions .act.opt') as HTMLElement).click();
      g.step(1, false);
    }
    g.step(1, true);
  });
  const lines = (): Promise<string[]> => page.locator('.eventlog .loglines li').allTextContents();
  const full = await lines();
  expect(full.some(t => / moves (forward|back) /.test(t))).toBe(true);
  // A plain button, no ring, left of the switch.
  const short = page.locator('.eventlog .loghead .logshort');
  const [btn, toggle] = await Promise.all([short, page.locator('.eventlog .logtoggle')].map(async l => (await l.boundingBox())!));
  expect(btn.x + btn.width).toBeLessThanOrEqual(toggle.x + 1);
  expect(await short.evaluate(b => getComputedStyle(b).borderTopWidth)).toBe('0px');
  await expect(short).toHaveAttribute('aria-pressed', 'false');
  await short.click();
  await expect(short).toHaveAttribute('aria-pressed', 'true');
  const terse = await lines();
  expect(terse).toHaveLength(full.length);
  expect(terse.filter(t => / rolls \d| moves (forward|back) | — /.test(t))).toEqual([]);
  expect(terse.some(t => /^\S+ · 🎲 \d+$/.test(t))).toBe(true);
  expect(terse.some(t => / · → \d+ \([+-]\d+\)$/.test(t))).toBe(true);
  await expect(page.locator('.eventlog .loglines li.sub .delta').first()).toHaveClass(/good|bad/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings')!).event_log_short)).toBe(true);
  await page.screenshot({ path: 'production/qa/evidence/event-log-short-2026-12-15.png' });
  // Pressed again, the full lines come back.
  await short.click();
  expect(await lines()).toEqual(full);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings')!).event_log_short)).toBe(false);
});

test('dragging the view shows "back to focus", and pressing it brings the camera back', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=1');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(30, true); });
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(900, 360, { steps: 5 });
  await page.mouse.up();
  await page.evaluate(() => window.game!.step(1, true));
  expect(await page.evaluate(() => (window.game!.state as { offFocus: boolean }).offFocus)).toBe(true);
  await expect(page.locator('button.focus')).toBeVisible();
  // On a wide screen it sits just above the timeline, at its left end (playtest of 2026-12-14).
  const [focus, timeline] = await Promise.all(['button.focus', '.timeline'].map(async x => (await page.locator(x).boundingBox())!));
  expect(focus.y + focus.height).toBeLessThanOrEqual(timeline.y);
  expect(timeline.y - (focus.y + focus.height)).toBeLessThan(20);
  expect(Math.abs(focus.x - timeline.x)).toBeLessThan(20);
  await page.screenshot({ path: 'production/qa/evidence/back-to-focus-desktop-2026-12-14.png' });
  await page.locator('button.focus').click();
  await page.evaluate(() => window.game!.step(60, true)); // GDD 18 AC-03: within 1 s
  expect(await page.evaluate(() => (window.game!.state as { offFocus: boolean }).offFocus)).toBe(false);
  await expect(page.locator('button.focus')).toBeHidden();
});

// GDD 18 rule 8 (request of 2026-12-20): the wheel zooms the match, and "back to focus" undoes it.
test('the wheel zooms the view out and in, and "back to focus" restores it', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=1');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(30, true); });
  const zoom = (): Promise<number> => page.evaluate(() => (window.game!.state as { zoom: number }).zoom);
  // Act: wheel down over the scene moves away...
  await page.mouse.move(640, 360);
  await page.mouse.wheel(0, 300);
  await page.evaluate(() => window.game!.step(1, true));
  expect(await zoom()).toBeGreaterThan(1.3);
  // ...no farther than zoom_max, however far the wheel turns (2026-12-20: not too far out).
  await page.mouse.wheel(0, 3000);
  await page.evaluate(() => window.game!.step(1, true));
  expect(await zoom()).toBeCloseTo(1.6, 2);
  expect(await page.evaluate(() => (window.game!.state as { offFocus: boolean }).offFocus)).toBe(true);
  await expect(page.locator('button.focus')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/zoom-out-desktop-2026-12-20.png' });
  // ...wheel up comes closer, no nearer than zoom_min.
  await page.mouse.wheel(0, -3000);
  await page.evaluate(() => window.game!.step(1, true));
  expect(await zoom()).toBeCloseTo(0.4, 2);
  await page.screenshot({ path: 'production/qa/evidence/zoom-in-desktop-2026-12-20.png' });
  // "Back to focus" brings the zoom back to the configured view.
  await page.locator('button.focus').click();
  await page.evaluate(() => window.game!.step(60, true));
  expect(await zoom()).toBe(1);
  await expect(page.locator('button.focus')).toBeHidden();
});

test('a pinch zooms the view on a touch screen', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await open(page, 'manual=1&cheap=1&seed=5&ai=1');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(30, true); });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type: string, span: number) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195 - span, y: 420, id: 1 }, { x: 195 + span, y: 420, id: 2 }],
  });
  // Act: two fingers move together (a pinch in) → the camera moves away.
  await touch('touchStart', 120);
  for (const span of [100, 80, 60]) await touch('touchMove', span);
  await touch('touchEnd', 0);
  await page.evaluate(() => window.game!.step(1, true));
  const zoom = await page.evaluate(() => (window.game!.state as { zoom: number }).zoom);
  expect(zoom).toBeCloseTo(1.6, 2); // ln(120/60) would be twice as far: held at zoom_max
  await expect(page.locator('button.focus')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/zoom-pinch-phone-2026-12-20.png' });
  await ctx.close();
});

test('the timeline shows the current loop and the roll button appears on the human turn', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    let n = 0;
    while (!(g.state as { humanTurn: boolean }).humanTurn && n++ < 600) g.step(1, false);
    g.step(1, true);
  });
  await expect(page.locator('.timeline .loop.current')).toHaveCount(1);
  await expect(page.locator('.timeline .loop.current .tag')).toHaveText('now');
  await expect(page.locator('.timeline .tag')).toHaveText(['now', 'future']);
  await expect(page.locator('.timeline .loop')).toHaveCount(await page.locator('.timeline .loop').count());
  expect(await page.locator('.timeline .loop').count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator('button.roll')).toBeVisible();
});

/** The current loop's centre and the window's centre, across (desktop) or down (phone). */
async function centres(page: Page, axis: 'x' | 'y'): Promise<{ loop: number; screen: number }> {
  const box = (await page.locator('.timeline .loop.current').boundingBox())!;
  const view = page.viewportSize()!;
  return axis === 'x' ? { loop: box.x + box.width / 2, screen: view.width / 2 } : { loop: box.y + box.height / 2, screen: view.height / 2 };
}

// GDD 21 rule 2b (decision 2026-12-07): with more players than the screen holds (phone 3, desktop 8)
// the panel shows the human, the leader, a "+K" marker, then the player on screen and the next in turn.
for (const [name, size, rows] of [['phone', { width: 390, height: 844 }, 3], ['desktop', { width: 1280, height: 720 }, 6]] as const) {
  test(`six players fit the players panel as ${rows} rows (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await open(page, 'manual=1&cheap=1&seed=5&ai=5');
    // Act: start and let a few loops play, so the turn is not the first player's.
    await page.evaluate(() => {
      const g = window.game!;
      g.press('Enter'); g.step(1, false);
      for (let n = 0; n < 600; n++) { g.press('Space'); g.press('Enter'); g.step(1, false); }
      g.step(1, true);
    });
    const players = page.locator('.side .players .player');
    await expect(players).toHaveCount(rows);
    if (rows < 6) {
      await expect(page.locator('.side .players .playersgap')).toHaveText(/\+3/);
      // The marker sits between the second row (the leader) and the third (the next in turn).
      const order = await page.locator('.side .players > *').evaluateAll(es => es.map(e => e.className.split(' ')[0]));
      expect(order).toEqual(['player', 'player', 'playersgap', 'player']);
      // The human never drops out (decision 2026-12-12): "Tu" is always the first row.
      await expect(players.first()).toContainText('(you)');
    } else {
      await expect(page.locator('.side .players .playersgap')).toHaveCount(0);
    }
    await page.screenshot({ path: `production/qa/evidence/players-cramped-${name}-2026-12-07.png` });
    expect(errors).toEqual([]);
  });
}

for (const [name, size, axis] of [['desktop', { width: 1280, height: 720 }, 'x'], ['phone', { width: 390, height: 844 }, 'y']] as const) {
  test(`the current loop stays in the middle of the screen as the match goes on (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'manual=1&cheap=1&seed=5&ai=3');
    await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, false); });
    const keys = new Set<string>();
    for (let i = 0; i < 4; i++) {
      // Act: let the match move on by a few loops (AI turns play themselves).
      await page.evaluate(() => {
        const g = window.game!;
        const first = document.querySelector<HTMLElement>('.timeline .loop.current')?.dataset.key;
        for (let n = 0; n < 900 && document.querySelector<HTMLElement>('.timeline .loop.current')?.dataset.key === first; n++) {
          g.press('Space'); g.press('Enter'); g.step(1, false);
        }
        g.step(1, true);
      });
      keys.add(await page.locator('.timeline .loop.current').getAttribute('data-key') ?? '');
      // Assert: once the slide ends, the current loop is centred on the screen.
      await expect.poll(async () => { const c = await centres(page, axis); return Math.abs(c.loop - c.screen); }, { timeout: 3000 }).toBeLessThan(3);
    }
    expect(keys.size).toBeGreaterThan(1);
  });
}

test('a turn that will be skipped carries a no-entry sign on the timeline', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 60000 && g.scene === 'play'; n++) {
      if (document.querySelector('.timeline .loop.skipped')) return true;
      g.press('Space'); g.press('Digit1'); g.press('Enter'); g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  const skipped = page.locator('.timeline .loop.skipped').first();
  await expect(skipped.locator('.no svg')).toHaveCount(1);
  await expect(skipped).toHaveAttribute('title', /Turn skipped/);
  await expect(page.locator('.timeline .loop:not(.skipped) .no')).toHaveCount(0);
});

test('an event loop shows its group, not the event, until it is drawn (GDD 20 rule 5, GDD 32 rule 2b)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 60000 && g.scene === 'play'; n++) {
      if (document.querySelector('.timeline .loop.event[data-group="events"]:is(.future, .projected)')) return true;
      g.press('Space'); g.press('Digit1'); g.press('Enter'); g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  const loop = page.locator('.timeline .loop.event[data-group="events"]:is(.future, .projected)').first();
  await expect(loop).toHaveAttribute('title', 'Chance');
  // The engine default of the "events" group: the chance icon in its violet, not the director star.
  await expect(loop.locator('.ic svg circle').first()).toHaveAttribute('fill', '#7a55c8');
  await loop.click();
  await expect(page.locator('.detail h3')).toHaveText('Chance');
  // GDD 20, AC-03: the group's name and the surprise line, never the event's title.
  await expect(page.locator('.detail p')).toContainText('what it is will be seen when it comes');
  await page.screenshot({ path: 'production/qa/evidence/timeline-event-group-2026-12-06.png' });
});

test('an option that would bankrupt its player says so on the card (GDD 9, cross-review D2-1)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=3&ai=1');
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 40000 && g.scene === 'play'; n++) {
      if (document.querySelector('.card .warn')) return true;
      g.press('Space'); g.press('Digit1'); g.press('Enter'); g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  const warn = page.locator('.card .warn').first();
  await expect(warn).toHaveText('⚠ Bankruptcy');
  await expect(warn).toHaveAttribute('title', 'This choice triggers: Bankruptcy');
  await page.screenshot({ path: 'production/qa/evidence/card-bankruptcy-warning-2026-12-06.png' });
});

test('the pause button stops the whole match until Resume, and Esc does the same', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 600 && !(g.state as { humanTurn: boolean }).humanTurn; n++) g.step(1, false);
    g.press('Space'); g.step(10, true); // the die is rolling
  });
  expect(await page.evaluate(() => (window.game!.state as { hold: { type: string } | null }).hold?.type)).toBe('rolled');
  const pause = page.locator('.pausebtn');
  await expect(pause).toBeVisible();
  const box = (await pause.boundingBox())!;
  expect(box.x).toBeLessThan(40);
  expect(box.y).toBeLessThan(40);
  // Act: open the menu in the middle of the roll, then let a lot of time pass.
  await pause.click();
  await expect(page.locator('.menu .resume')).toHaveText('Resume');
  await expect(page.locator('.menu .pauseall')).toBeHidden(); // only online (GDD 28 AC-09)
  await expect(page.locator('.menu .quit')).toHaveText('Back to the main menu');
  const snap = (): Promise<string> => page.evaluate(() => {
    const s = window.game!.state as { hold: unknown; match: { players: unknown } };
    return JSON.stringify([window.game!.events.length, s.hold, s.match.players, document.querySelector('.die')?.className]);
  });
  const before = await snap();
  await page.evaluate(() => window.game!.step(600, true));
  // Assert: nothing moved, not even the hold's clock.
  expect(await snap()).toBe(before);
  expect(await page.evaluate(() => (window.game!.state as { paused: boolean }).paused)).toBe(true);
  await page.locator('.menu .resume').click();
  await expect(page.locator('.menu')).toBeHidden();
  await page.evaluate(() => window.game!.step(600, true));
  expect(await snap()).not.toBe(before);
  // Esc opens and closes it too.
  await page.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(1, true); });
  await expect(page.locator('.menu')).toBeVisible();
  await expect(page.locator('.menu .resume')).toBeFocused(); // GDD 22, AC-04
  await page.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(1, true); });
  await expect(page.locator('.menu')).toBeHidden();
});

test('Back to the main menu leaves the match for the main menu', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(5, true); });
  await page.locator('.pausebtn').click();
  await page.locator('.menu .quit').click();
  expect(await page.evaluate(() => window.game!.scene)).toBe('menu');
  await expect(page.locator('.mainmenu')).toBeVisible();
  await expect(page.locator('.pausebtn')).toBeHidden();
  await expect(page.locator('.menu')).toBeHidden();
  // GDD 22, AC-05: "Nuova partita locale" opens the lobby as it was.
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
  await expect(page.locator('.lobby .seat .kind')).toHaveText(['Local', 'AI', 'AI', 'AI']);
});

// Regression (performance AC-09 flaked, 2026-12-12): the quit button keeps the focus while it
// hides until the browser next renders; an Enter read before that went to a hidden button and
// was lost, so the main menu did not open the lobby. Click, Enter and step in one task, no render.
// Since GDD 31 rule 1b Enter on the main menu opens the first step, Mode and Ruleset.
test('Enter right after "Back to the main menu" opens the first step, even before the next render', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(5, true); });
  await page.locator('.pausebtn').click();
  const scene = await page.evaluate(() => {
    const g = window.game!;
    const quit = document.querySelector<HTMLButtonElement>('.menu .quit')!;
    quit.focus();
    quit.click();
    g.press('Enter');
    g.step(1, false);
    return g.scene;
  });
  expect(scene).toBe('pick');
});

// Request of 2026-12-14: on a phone held upright the answers live only bottom right, so the
// message and "Back to focus" must not sit on them.
test('on an upright phone the message and "Back to focus" clear the answers of a card', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&lang=en');
  // Arrange: play until a card waits for the human's answer.
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 40000 && g.scene === 'play'; n++) {
      if (document.querySelector('.card:not(.hidden)') && document.querySelector('.actions .act.opt:not(.ok)')) { g.step(1, true); return true; }
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  // Act: the message and the camera's "Back to focus" both on screen.
  await page.evaluate(() => {
    const toast = document.querySelector<HTMLElement>('.toast')!;
    toast.textContent = 'You — Chance (tile 7)';
    toast.classList.remove('hidden');
    document.querySelector('.hud .focus')!.classList.remove('hidden');
  });
  // Assert: the answers are not in the card on a phone (they took too much of the screen)...
  expect(await page.locator('.card button').evaluateAll(bs => bs.filter(b => b.getClientRects().length > 0).length)).toBe(0);
  // ...and neither the message nor "Back to focus" overlaps a button of the action zone.
  const answers = await Promise.all((await page.locator('.actions .act').all()).map(b => b.boundingBox()));
  expect(answers.length).toBeGreaterThan(1);
  for (const sel of ['.toast', '.hud .focus']) {
    const r = (await page.locator(sel).boundingBox())!;
    for (const a of answers) {
      const apart = r.x + r.width <= a!.x || a!.x + a!.width <= r.x || r.y + r.height <= a!.y || a!.y + a!.height <= r.y;
      expect(apart, `${sel} overlaps an answer`).toBe(true);
    }
  }
  await page.screenshot({ path: 'production/qa/evidence/card-answers-phone-upright-2026-12-14.png' });
  await ctx.close();
});

test('on a wide screen the answers to a card are in the card and in the action zone, the main one at the bottom', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  // Arrange: play the human's turns until a card waits for the human's answer.
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 20000; n++) {
      const s = g.state as { humanTurn: boolean; match: { phase: string } };
      if (s.humanTurn && s.match.phase !== 'await_roll' && document.querySelector('.actions .act')) return true;
      if (s.humanTurn && s.match.phase === 'await_roll') g.press('Space');
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  await page.evaluate(() => window.game!.step(1, true));

  // Assert: on a wide screen every answer is in the card and in the zone, in the same order
  // (2026-12-06; restored after the playtest of 2026-12-14, BUG-011); the main answer is the
  // lowest button of the zone.
  const inCard = await page.locator('.card .opts button').allInnerTexts();
  expect(inCard.length).toBeGreaterThan(0);
  expect(await page.locator('.actions .act').allInnerTexts()).toEqual(inCard);
  const main = await page.locator('.actions .act.main').boundingBox();
  for (const b of await page.locator('.actions .act').all()) {
    expect((await b.boundingBox())!.y).toBeLessThanOrEqual(main!.y);
  }

  // Act: answering from the zone closes the card.
  await page.locator('.actions .act.main').click();
  await page.evaluate(() => window.game!.step(1, true));
  await expect(page.locator('.actions .act')).toHaveCount(0);
});

// design/gdd/pack-format.md, AC-20: an invalid pack stops at an error screen with the
// problems, readable, and the game's version; the match does not start.
test('an invalid pack shows its problems and the game version, and no match starts', async ({ page }) => {
  await page.goto(build('manual=1&cheap=1&pack=missing'));
  const alert = page.locator('.fatal[role=alert]');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('missing');
  await expect(alert).toContainText(`Game version: ${config.game_version}`);
  await expect(alert).toContainText('pack.json');
  expect(await page.evaluate(() => window.game?.scene)).toBe('error');
  await page.screenshot({ path: 'production/qa/evidence/pack-format-ac20-invalid-pack.png' });
});

// systems-index, request 2 (revised 2026-12-06): turbo is a button under the player
// list, on all through the match; the cards to read no longer carry it. Decision 2026-12-07:
// it has three states, "Turbo" (off, muted), "Turbo ⚡", "Turbo ⚡⚡" (Turbo 2).
test('turbo is a three-state button under the player list, and no card carries it', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 20000; n++) {
      if ((g.state as { cardShown: boolean }).cardShown) return true;
      const s = g.state as { humanTurn: boolean; match: { phase: string } };
      if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  await page.evaluate(() => window.game!.step(1, true));
  const sw = page.locator('.side .turbo');
  await expect(sw).toBeVisible();
  await expect(page.locator('.card .turbo')).toHaveCount(0);
  const list = (await page.locator('.side .players').boundingBox())!;
  expect((await sw.boundingBox())!.y).toBeGreaterThanOrEqual(list.y + list.height);
  await expect(sw).toHaveAttribute('data-speed', 'off');
  await expect(sw).toHaveText('TurboT');
  await expect(sw.locator('.bolt')).toHaveCount(0);
  expect(Number(await sw.evaluate(e => getComputedStyle(e).opacity))).toBeLessThan(1); // off reads as off
  await expect(sw).toBeEnabled(); // but it is a button you can press
  await sw.screenshot({ path: 'production/qa/evidence/turbo-off-2026-12-07.png' });
  await sw.click();
  await expect(sw).toHaveAttribute('data-speed', 'turbo');
  await expect(sw.locator('.bolt')).toHaveCount(1);
  await sw.screenshot({ path: 'production/qa/evidence/turbo-on-2026-12-07.png' });
  await page.evaluate(() => { window.game!.press('KeyT'); window.game!.step(1, true); });
  await expect(sw).toHaveAttribute('data-speed', 'hyper');
  await expect(sw.locator('.bolt')).toHaveCount(2);
  await page.screenshot({ path: 'production/qa/evidence/hyperturbo-button-2026-12-07.png' });
  await sw.click();
  await expect(sw).toHaveAttribute('data-speed', 'off');
});

// Decision 2026-12-25 (GDD 30 rules 5 and 5b): normal shows every card; turbo leaves out the AIs' and
// says them in a message; Turbo 2 also leaves out the director's. Each match ends sooner than the one before.
test('normal shows the cards of every turn, turbo all but the AIs\', Turbo 2 only the human\'s; each is quicker', async ({ page }) => {
  test.setTimeout(90_000);
  const play = async (speed: 'off' | 'turbo' | 'hyper'): Promise<{ frames: number; choices: number; director: number; said: number }> => {
    await open(page, 'manual=1&cheap=1&seed=7&ai=3');
    // The turbo is saved between visits: press until the button shows the speed wanted.
    for (let i = 0; i < 3 && await page.locator('.lobby .turbo').getAttribute('data-speed') !== speed; i++) await page.locator('.lobby .turbo').click();
    await expect(page.locator('.lobby .turbo')).toHaveAttribute('data-speed', speed);
    return page.evaluate(() => {
      const g = window.game!;
      g.press('Enter'); g.step(1, false);
      let frames = 0, choices = 0, director = 0, said = 0, wasOpen = false, toast = '';
      for (; frames < 60 * 60 * 30; frames++) {
        const s = g.state as { humanTurn: boolean; cardShown: boolean; controller: string | null };
        if (s.controller === 'done') break;
        if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
        g.step(1, false);
        const open = (g.state as { cardShown: boolean }).cardShown;
        const who = document.querySelector('.card:not(.hidden) .who')?.textContent ?? '';
        if (open && !wasOpen) { if (who.includes('is choosing')) choices++; else if (who.includes('Director')) director++; }
        wasOpen = open;
        const message = document.querySelector('.toast:not(.hidden)');
        const now = (message?.querySelector('b') ?? message)?.textContent ?? ''; // without the effect of a tile, on its own line
        if (now !== toast && / · .+: /.test(now)) said++; // "Mage · The fork: Right"
        toast = now;
      }
      return { frames, choices, director, said };
    });
  };
  await page.setViewportSize({ width: 390, height: 844 }); // a phone has no event log: the messages are toasts, in their short form
  const off = await play('off'), turbo = await play('turbo'), hyper = await play('hyper');
  expect([off.choices > 0, off.director > 0, off.said]).toEqual([true, true, 0]); // the seed has both
  expect([turbo.choices, turbo.director, turbo.said]).toEqual([0, off.director, off.choices]);
  expect([hyper.choices, hyper.director, hyper.said]).toEqual([0, 0, 0]);
  expect(turbo.frames).toBeLessThan(off.frames);
  expect(hyper.frames).toBeLessThan(turbo.frames);
});

// On a wide screen a card to read offers "Avanti" in the card and in the action zone (2026-12-06,
// BUG-011); an AI's options are listed in the card and its pick is marked.
test('a card to read has "Next" in both places on a wide screen, and an AI pick is marked in the card', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 20000 && !(g.state as { cardShown: boolean }).cardShown; n++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    g.step(1, true);
  });
  await expect(page.locator('.card .opts .skip')).toBeVisible();
  await expect(page.locator('.actions .act.skip')).toBeVisible();
  // Pressing "Avanti" in the zone goes on: the card on screen changes or closes.
  const title = await page.locator('.card h3').innerText();
  await page.locator('.actions .act.skip').click();
  await page.evaluate(() => window.game!.step(30, true));
  const after = await page.locator('.card:not(.hidden) h3').allInnerTexts();
  expect(after.length === 0 || after[0] !== title || (await page.locator('.card .choices li.picked').count()) === 1).toBe(true);
});

// System 31, first cut (2026-12-06): the lobby sets the seats (local, AI; ✕ empties one, since
// 2026-12-20), their names and turbo; two humans share the device and each rolls on their turn.
test('the lobby sets two humans, a name and turbo, and each human rolls on their turn', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  const kind = (i: number) => page.locator(`.lobby .seat .kind[data-i="${i}"]`);
  const clear = (i: number) => page.locator(`.lobby .seat .clear[data-i="${i}"]`);
  // A local lobby has no online seats (GDD 31 rule 1b).
  await kind(1).click(); // AI → local
  await clear(3).click(); await clear(2).click(); // the ✕ empties a seat, and its row goes
  await page.locator('.lobby .seat .name[data-i="1"]').fill('Zia Carla');
  await page.locator('.lobby .seat .name[data-i="1"]').press('Tab');
  await page.locator('.lobby .turbo').click();
  await expect(page.locator('.lobby .turbo')).toHaveAttribute('data-speed', 'turbo');
  await expect(page.locator('.lobby .seat .kind')).toHaveText(['Local', 'Local']);
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, true));

  await expect(page.locator('.side .players .player .who > b')).toHaveText(['You', 'Zia Carla']);
  // GDD 13, AC-03: with two humans on one device, nobody is "(tu)".
  await expect(page.locator('.side .players .player .who i')).toHaveCount(0);
  await expect(page.locator('.side .turbo')).toHaveAttribute('data-speed', 'turbo');
  const rollers = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 4000; n++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return [...new Set((g.events as { type: string; playerId?: string }[]).filter(e => e.type === 'rolled').map(e => e.playerId))];
  });
  expect(rollers.sort()).toEqual(['p0', 'p1']);
});

test('the lobby will not start without a second player', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  await page.locator('.lobby .seat .clear[data-i="1"]').click(); // the ✕ empties the AI's seat
  await expect(page.locator('.lobby .start')).toBeDisabled();
  await page.evaluate(() => { window.game!.press('Enter'); window.game!.step(1, true); });
  expect(await page.evaluate(() => window.game!.scene)).toBe('lobby');
  await expect(page.locator('.lobby .help')).toContainText('At least 2 players');
});

// Request of 2026-12-06: a card holds the game for its countdown. While it is open
// nothing else happens on screen; it closes before its effects play, with or without turbo.
// Seed 3 has an AI card with effects early on: the case that showed the bug.
for (const [seed, turbo] of [[3, false], [3, true], [7, true]] as const) {
  test(`nothing moves under an open card (seed ${seed}${turbo ? ', turbo' : ''})`, async ({ page }) => {
    await open(page, `manual=1&cheap=1&seed=${seed}&ai=3`);
    if (turbo) await page.locator('.lobby .turbo').click();
    const bad = await page.evaluate(() => {
      const g = window.game!;
      g.press('Enter'); g.step(1, false);
      const wrong: string[] = [];
      let cards = 0, wasOpen = false;
      for (let f = 0; f < 60 * 150; f++) {
        const s = g.state as { humanTurn: boolean; cardShown: boolean; hold: { type: string } | null };
        if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
        g.step(1, false);
        const t = (g.state as { hold: { type: string } | null }).hold?.type;
        const open = (g.state as { cardShown: boolean }).cardShown;
        if (open && !wasOpen) cards++;
        wasOpen = open;
        if (open && t && ['rolled', 'moved', 'landed', 'attribute', 'skipNext', 'loopStarted'].includes(t)) wrong.push(`${f}:${t}`);
      }
      return { wrong, cards };
    });
    expect(bad.cards).toBeGreaterThan(0);
    expect(bad.wrong).toEqual([]);
  });
}

// Bug of 2026-12-06: a director "-25 coins" changed the player's row as soon as the die
// was drawn, before the card came up. A row's coins change only when the screen shows the change.
test('the coins in a player row change only when the screen shows the change', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=3&ai=3');
  await page.locator('.lobby .turbo').click();
  const seen = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    const coins = (): string => [...document.querySelectorAll('.side .players .player .attrs')].map(a => a.textContent).join('|');
    const wrong: string[] = [];
    let changes = 0, last = coins();
    for (let f = 0; f < 60 * 150; f++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
      const now = coins();
      if (now === last) continue;
      const t = (g.state as { hold: { type: string } | null }).hold?.type;
      changes++;
      if (t !== 'attribute') wrong.push(`${f}:${t}`);
      last = now;
    }
    return { wrong, changes };
  });
  expect(seen.changes).toBeGreaterThan(0);
  expect(seen.wrong).toEqual([]);
});

// GDD 21 AC-05, GDD 30 AC-06: a row showed the tile of arrival as soon as the pawn set off.
// While the pawn walks, its row keeps the tile it left; it changes when the pawn is there.
test('a player row keeps the tile it left while the pawn walks, and shows the new one on arrival (GDD 21 AC-05, GDD 30 AC-06)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=3&ai=1');
  const seen = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    type S = { humanTurn: boolean; hold: { type: string; seq: number; elapsed: number; total: number } | null };
    const s = (): S => g.state as S;
    const row = (): string => document.querySelector('.side .players .player small')?.textContent ?? '';
    for (let n = 0; n < 600 && !s().humanTurn; n++) g.step(1, false);
    const before = row();
    g.press('Space');
    const midway: { from: number; row: string }[] = [];
    let moved: { from: number; to: number } | null = null;
    for (let f = 0; f < 60 * 20 && !(moved && s().humanTurn); f++) {
      g.step(1, false);
      const h = s().hold;
      if (h?.type !== 'moved') continue;
      const e = (g.events as { seq: number; type: string; playerId: string; from: number; to: number }[]).find(x => x.seq === h.seq)!;
      if (e.playerId !== 'p0' || e.from === e.to) continue;
      moved ??= { from: e.from, to: e.to };
      if (h.elapsed > 0 && h.elapsed < h.total / 2) midway.push({ from: e.from, row: row() });
    }
    return { before, midway, moved, after: row() };
  });
  expect(seen.moved).not.toBeNull();
  expect(seen.before).toContain(`Tile ${seen.moved!.from}`);
  expect(seen.midway.length).toBeGreaterThan(0);
  for (const m of seen.midway) expect(m.row).toContain(`Tile ${m.from}`);
  expect(seen.after).not.toContain(`Tile ${seen.moved!.from}`);
});

test('the lobby, the first name and turbo survive a reload; a fresh browser gets the defaults (GDD 25, AC-01, AC-02)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const name0 = page.locator('.lobby .seat .name[data-i="0"]');
  await expect(name0).toHaveValue('You');
  await expect(page.locator('.lobby .turbo')).toHaveAttribute('data-speed', 'off');
  await expect(page.locator('.lobby .turbo')).toHaveText('Normal'); // GDD 31 rule 8: the lobby says "Normal", not "Turbo"
  await page.screenshot({ path: 'production/qa/evidence/lobby-speed-normal-2026-12-07.png' });
  await name0.fill('Zia Carla');
  await name0.press('Tab');
  await page.locator('.lobby .addseat').click(); // seat 2: empty → AI
  await page.locator('.lobby .turbo').click();

  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(page.locator('.lobby .seat .name[data-i="0"]')).toHaveValue('Zia Carla');
  await expect(page.locator('.lobby .turbo')).toHaveAttribute('data-speed', 'turbo');
  await expect(page.locator('.lobby .turbo')).toHaveText('Turbo');
  await expect(page.locator('.lobby .seat .kind[data-i="2"]')).toHaveText('AI');
});

/** Every visible text on screen whose contrast with the background behind it is under 4.5:1 (WCAG AA). */
async function lowContrast(page: Page): Promise<string[]> {
  // The light/dark switch fades colours with a real-time CSS transition (hud-style.ts): measure
  // after it ends, or a loaded machine reads half-faded colours (BUG-001).
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => null))));
  return page.evaluate(() => {
    const rgb = (c: string): number[] | null => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a = '1'] = m[1].split(/[ ,/]+/).filter(Boolean);
      return Number(a) === 0 ? null : [Number(r), Number(g), Number(b)];
    };
    const lum = ([r, g, b]: number[]): number => {
      const f = (v: number): number => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el: Element | null): number[] => {
      for (; el; el = el.parentElement) { const c = rgb(getComputedStyle(el).backgroundColor); if (c) return c; }
      return [255, 255, 255];
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('.hud *')) {
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim() !== '');
      if (!own || el.closest('.hidden') || el.offsetParent === null) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || Number(st.opacity) < 1 || el.closest('.k-empty, [disabled]')) continue;
      // An outlined text (the title on the menu's lid) is read against its outline, which surrounds every letter.
      const outline = parseFloat(st.webkitTextStrokeWidth) >= 2 ? rgb(st.webkitTextStrokeColor) : null;
      const fg = rgb(st.color)!, bg = outline ?? bgOf(el);
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 4.5) out.push(`${el.className || el.tagName} "${el.textContent!.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
    }
    return out;
  });
}

for (const ui of ['light', 'dark'] as const) {
  test(`with ui_theme ${ui} the menu, the lobby and a match keep every text at 4.5:1 or more (GDD 32, AC-05)`, async ({ page }) => {
    await page.addInitScript(v => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ui_theme: v })), ui);
    await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
    await expect(page.locator('.hud')).toHaveAttribute('data-ui', ui);
    await expect(page.locator('.mainmenu .uitoggle')).toHaveAttribute('aria-pressed', String(ui === 'dark'));
    expect(await lowContrast(page)).toEqual([]);
    await page.evaluate(() => { window.game!.press('Enter'); window.game!.step(1, true); });
    await expect(page.locator('.lobby')).toBeVisible();
    await expect(page.locator('.lobby .ui')).toHaveCount(0); // the light is set in the menus now (GDD 32 rule 8)
    expect(await lowContrast(page)).toEqual([]);
    // The lobby proper (the step above is the Mode picker), then its look panel: the figures'
    // names were the browser's black on the dark surface (2026-12-21).
    await page.locator('.picker .next').click();
    await expect(page.locator('.lobby .seat').first()).toBeVisible();
    expect(await lowContrast(page)).toEqual([]);
    await page.locator('.lobby .seat .look[data-i="0"]').click();
    await expect(page.locator('.lookpanel .fig').first()).toBeVisible();
    expect(await lowContrast(page)).toEqual([]);
    await page.locator('.lookpanel .lookcard').screenshot({ path: `production/qa/evidence/look-panel-${ui}-2026-12-21.png` });
    await page.locator('.lookpanel .lookdone').click();
    await page.evaluate(() => { const g = window.game!; g.press('Enter'); for (let i = 0; i < 400; i++) g.step(1, false); g.step(1, true); });
    expect(await lowContrast(page)).toEqual([]);
    await page.screenshot({ path: `production/qa/evidence/ui-theme-${ui}-2026-12-06.png` });
  });
}

test('a 4-AI match draws in at most 200 calls and 150,000 triangles a frame (GDD 27, AC-02, AC-03)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  const render = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let i = 0; i < 600; i++) g.step(1, false); // 10 s of match
    g.step(1, true);
    return (g.state as { render: { calls: number; triangles: number } }).render;
  });
  expect(render.calls).toBeLessThanOrEqual(200);
  expect(render.triangles).toBeLessThanOrEqual(150_000);
});

test('the main menu opens "Load a pack": a file column with "Choose a zip", a link column coming, and Back or Esc back to the menu (GDD 22 rule 5b, AC-12)', async ({ page }) => {
  for (const [w, h, cols, shot] of [[1280, 800, 2, 'desktop'], [390, 844, 1, 'phone']] as const) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
    await expect(page.locator('.mainmenu input[type=file]')).toHaveCount(0); // the menu has no file input of its own
    await page.locator('.mainmenu .toloadpack').click();
    const panel = page.locator('.loadpackpanel');
    await expect(panel.locator('h1')).toHaveText('Load a pack');
    await expect(panel.locator('.fromdisk h2')).toHaveText('From a file');
    await expect(panel.locator('.fromdisk .pickzip')).toHaveText('Choose a zip');
    await expect(panel.locator('.fromdisk input[type=file]')).toHaveCount(1);
    await expect(panel.locator('.fromurl h2')).toHaveText('From a link (coming soon)');
    await expect(panel.locator('.fromurl code')).toContainText('?pack=https://');
    await expect(panel.locator('.fromurl input, .fromurl button, a')).toHaveCount(0); // the link way has nothing to use yet
    const tops = await panel.locator('.ways section').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(cols === 2 ? 1 : 2); // side by side on a wide screen, stacked on a phone
    await page.screenshot({ path: `production/qa/evidence/load-pack-screen-${shot}-2026-12-19.png` });
    await panel.locator('.back').click();
    await expect(page.locator('.mainmenu')).toBeVisible();
    await page.locator('.mainmenu .toloadpack').click();
    await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, false); });
    await expect(page.locator('.mainmenu')).toBeVisible();
  }
});

/** Loads zip bytes from "Load a pack" with its file input, as "Choose a zip" does. */
async function loadZip(page: Page, name: string, bytes: Uint8Array): Promise<void> {
  await page.locator('.mainmenu .toloadpack').click();
  await page.locator('.loadpackpanel .fromdisk input[type=file]').setInputFiles({ name, mimeType: 'application/zip', buffer: Buffer.from(bytes) });
  await expect(page.locator('.mainmenu')).toBeVisible();
}

test('a pack zip loaded from "Load a pack": an invalid one shows its problems and keeps openoca; a derived one is chosen, titles the menu and is played (GDD 3, AC-09; GDD 22 rule 5b, AC-10)', async ({ page }) => {
  const { zipSync, strToU8 } = await import('fflate');
  const json = (v: unknown) => strToU8(JSON.stringify(v));
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');

  const broken = zipSync({ 'rotto/pack.json': strToU8('{ non json') });
  await loadZip(page, 'rotto.zip', broken);
  await expect(page.locator('.mainmenu .packproblems')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/menu-pack-problems-2026-12-19.png' });
  await expect(page.locator('.mainmenu h1')).toHaveText('Open Oca');
  await expect(page.locator('.mainmenu .presents')).toHaveCount(0);
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
  await expect(page.locator('.lobby .packrow b')).toHaveText('The classic game of the goose');
  await expect(page.locator('.lobby .loadpack')).toHaveCount(0); // the pack is chosen before the lobby
  await page.evaluate(() => { window.game!.press('Enter'); window.game!.step(1, false); });
  expect(await page.evaluate(() => (window.game!.state as { scene: string }).scene)).toBe('play');

  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  const derived = zipSync({
    'corto/pack.json': json({ game_version: '0.1.0', id: 'corto', version: '1.0.0', name: 'Oca corta', license: 'CC-BY-4.0', default_language: 'en', base: { id: 'openoca', min_version: '1.0.0' } }),
    'corto/rules.json': json({ max_chain: 5 }),
  });
  await loadZip(page, 'corto.zip', derived);
  await expect(page.locator('.mainmenu .pack')).toHaveValue('corto');
  await expect(page.locator('.mainmenu .packproblems')).toHaveCount(0);
  await expect(page.locator('.mainmenu .presents')).toHaveText('Open Oca presents');
  await expect(page.locator('.mainmenu h1')).toHaveText('Oca corta');
  await page.screenshot({ path: 'production/qa/evidence/menu-presents-2026-12-19.png' });
  await page.locator('.mainmenu .pack').selectOption('openoca');
  await expect(page.locator('.mainmenu h1')).toHaveText('Open Oca');
  await page.locator('.mainmenu .pack').selectOption('corto');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
  await expect(page.locator('.lobby .packrow b')).toHaveText('Oca corta');
  const scene = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    return (g.state as { scene: string }).scene;
  });
  expect(scene).toBe('play');
});

test('the menu counts playable themes after a pack with a restricted theme list is loaded', async ({ page }) => {
  const { zipSync, strToU8 } = await import('fflate');
  const { readFileSync } = await import('node:fs');
  const json = (v: unknown) => strToU8(JSON.stringify(v));
  const files = {
    'pack.json': json({
      game_version: '0.1.0', id: 'two-themes', version: '1.0.0', name: 'Two themes',
      license: 'CC-BY-4.0', default_language: 'en', base: { id: 'openoca', min_version: '1.0.0' },
    }),
    ...Object.fromEntries(['classic', 'quiz', 'coop', 'den'].map(id => [
      `modes/${id}.json`, json({
        ...JSON.parse(readFileSync(`assets/openoca/packs/openoca/modes/${id}.json`, 'utf8')),
        themes: ['themes/openoca/', 'themes/japan/'],
      }),
    ])),
  };
  await open(page, 'manual=1&cheap=1&seed=7&scene=menu');
  const facts = page.locator('.mainmenu .inside');
  await expect(facts).toContainText('10 themes');
  await loadZip(page, 'two-themes.zip', zipSync(files));
  await expect(page.locator('.mainmenu .pack')).toHaveValue('two-themes');
  await expect(facts).toContainText('2 themes');
  await page.locator('.mainmenu .pack').selectOption('openoca');
  await expect(facts).toContainText('10 themes');
});

test('a pack with one stick figure: seat 0 wears it on a base of its colour, the other seat keeps its archetype (GDD 13, AC-08; GDD 3, AC-12)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  await loadZip(page, 'stick-figures.zip', stickPackZip(1));
  await expect(page.locator('.mainmenu .packproblems')).toHaveCount(0);
  await expect(page.locator('.mainmenu h1')).toHaveText('Stick figures');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .seat').first()).toBeVisible(); // drawn after "Loading…" is painted
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, false); });
  type Seen = { scene: string; pawns: string[] | null; figurePawns: string[] | null };
  await expect.poll(() => page.evaluate(() => { window.game!.step(1, true); return (window.game!.state as Seen).figurePawns?.length ?? 0; })).toBe(1);
  const seen = await page.evaluate(() => window.game!.state as Seen);
  expect(seen.scene).toBe('play');
  expect(seen.pawns!.length).toBe(2);
  expect(seen.figurePawns).toEqual(seen.pawns!.slice(0, 1));
  // GDD 13 rule 7 (decision of 2026-12-20): the figure's photo is its 2D icon; the archetype keeps its drawing.
  await page.evaluate(() => { for (let i = 0; i < 30; i++) window.game!.step(1, false); window.game!.step(1, true); });
  await expect(page.locator('.player[data-id="p0"] svg.photo image')).toHaveCount(1);
  await expect(page.locator('.player[data-id="p1"] svg.photo')).toHaveCount(0);
  expect(await page.locator('.player[data-id="p0"] svg.photo image').getAttribute('href')).toMatch(/^data:image\/png;base64,/);
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.game!.step(1, false); window.game!.step(1, true); });
  await page.screenshot({ path: 'production/qa/evidence/pawns-stick-figures-2026-12-19.png' });
  expect(errors).toEqual([]);
});

test('by night every pawn has a light of its colour on the ground around its base (request of 2026-12-20)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  await loadZip(page, 'stick-figures.zip', stickPackZip(1));
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .clockkind').selectOption('fixed'); // 21:00, night
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, false); });
  await expect.poll(() => page.evaluate(() => { window.game!.step(1, true); return (window.game!.state as { figurePawns: string[] | null }).figurePawns?.length ?? 0; })).toBe(1);
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.game!.step(1, false); window.game!.step(1, true); });
  expect(await page.evaluate(() => (window.game!.state as { night: number }).night)).toBe(1);
  await page.screenshot({ path: 'production/qa/evidence/pawns-night-glow-2026-12-20.png' });
  expect(errors).toEqual([]);
});

/**
 * A pack of two white stick men whose checker texture has its blue square (#5a8ce6) in the
 * player's colour (GDD 2 rule 13), with the mask as npm run pack makes it.
 */
async function tintedStickZip(): Promise<Uint8Array> {
  const { zipSync, strToU8 } = await import('fflate');
  const { default: sharp } = await import('sharp');
  const { parseHex, tintMask } = await import('../../src/game/pack/tint');
  const { checkerPng, stickPackFiles } = await import('../shared/stick-figure');
  // A white stick man whose texture is the checker; the blue square (#5a8ce6) takes the player's colour.
  const files = stickPackFiles(2, { texture: 64, color: [1, 1, 1] });
  // The mask as npm run pack makes it (tools/pack/build.ts): the game must not need the tool.
  const texture = await sharp(checkerPng(64)).ensureAlpha().raw().toBuffer();
  const mask = await sharp(tintMask(new Uint8Array(texture), parseHex('#5a8ce6')), { raw: { width: 64, height: 64, channels: 1 } }).toColourspace('b-w').png().toBuffer();
  files.set('figures.json', strToU8(JSON.stringify([1, 2].map(n => ({
    id: `stick-${n}`, name: `Stick ${n}`, model: `figures/stick-${n}.glb`, tint: '#5a8ce6', tint_mask: 'figures/stick.tint.png',
  })))));
  files.set('figures/stick.tint.png', new Uint8Array(mask));
  return zipSync(Object.fromEntries(files));
}

test('a figure with a tint wears its seat colour where the mask is white: two stick figures, two colours (GDD 2 rule 13, decision of 2026-12-20)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  await loadZip(page, 'tinted.zip', await tintedStickZip());
  await expect(page.locator('.mainmenu .packproblems')).toHaveCount(0);
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby')).toBeVisible();
  const palette = await page.evaluate(() => (window.game!.state as { access: { palette: string[] } }).access.palette);
  // The lobby's preview wears it too.
  await page.locator('.lobby .seat .look[data-i="0"]').click();
  await page.waitForTimeout(300);
  await page.locator('.lookpanel').screenshot({ path: 'production/qa/evidence/lobby-tinted-figure-2026-12-20.png' });
  await page.locator('.lookpanel .lookdone').click();
  await page.locator('.lobby .start').click();
  type Seen = { pawns: string[] | null; figurePawns: string[] | null; tintedPawns: Record<string, string> | null };
  await expect.poll(() => page.evaluate(() => { window.game!.step(1, true); return (window.game!.state as Seen).figurePawns?.length ?? 0; })).toBe(2);
  const seen = await page.evaluate(() => window.game!.state as Seen);
  expect(seen.tintedPawns).toEqual({ [seen.pawns![0]]: palette[0], [seen.pawns![1]]: palette[1] });
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.game!.step(1, false); window.game!.step(1, true); });
  await page.screenshot({ path: 'production/qa/evidence/pawns-tinted-figures-2026-12-20.png' });
  expect(errors).toEqual([]); // a shader that does not compile is a console error
});

test("an event card shows the face of the player it is for over its top edge, on a wide screen only (request of 2026-12-20)", async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  await loadZip(page, 'tinted.zip', await tintedStickZip());
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .seat').first()).toBeVisible(); // drawn after "Loading…" is painted
  await page.locator('.lobby .start').click();
  // Arrange: play the human's turns until a card waits for the human's answer.
  const found = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 20000; n++) {
      const s = g.state as { humanTurn: boolean; match: { phase: string } };
      if (s.humanTurn && s.match.phase !== 'await_roll' && document.querySelector('.actions .act')) return true;
      if (s.humanTurn && s.match.phase === 'await_roll') g.press('Space');
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  await page.evaluate(() => window.game!.step(1, true));
  const face = page.locator('.card .face svg.photo image');
  await expect(face).toHaveCount(1);
  expect(await face.getAttribute('href')).toBe(await page.locator('.player[data-id="p0"] svg.photo image').getAttribute('href'));
  const [f, c] = [(await page.locator('.card .face').boundingBox())!, (await page.locator('.card').boundingBox())!];
  expect(f.y).toBeLessThan(c.y); // over the top edge
  expect(Math.abs(f.x + f.width / 2 - (c.x + c.width / 2))).toBeLessThan(2); // centred
  await page.screenshot({ path: 'production/qa/evidence/card-face-desktop-2026-12-20.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.card .face')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the lobby lists only the taken seats, pill and ✕ in the same places on every row; "Add a player" takes the first empty seat as an AI (GDD 31 rule 4, AC-29)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  await loadZip(page, 'tinted.zip', await tintedStickZip());
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .lookhint')).toHaveText("A player's icon changes their character and colour");
  await expect(page.locator('.lobby .seat')).toHaveCount(2);
  await page.locator('.lobby .addseat').click();
  await expect(page.locator('.lobby .seat')).toHaveCount(3);
  await expect(page.locator('.lobby .seat .kind[data-i="2"]')).toHaveText('AI'); // an added player is an AI, its level left of the pill
  await expect(page.locator('.lobby .seat .level[data-i="2"]')).toBeVisible();
  const xs = (sel: string) => page.locator(sel).evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
  const pills = await xs('.lobby .seat .kind'), crosses = await xs('.lobby .seat .clear');
  expect(pills).toEqual(pills.map(() => pills[0]));
  expect(crosses).toEqual(crosses.map(() => crosses[0]));
  await expect(page.locator('.lobby .seat .clear[data-i="0"]')).toHaveCount(0); // the device's own seat has no ✕, only its place
  // The figure's photo wears the seat's colour (GDD 13 rule 7): another colour, another photo.
  const photo = () => page.locator('.lobby .seat .look[data-i="0"] svg.photo image').getAttribute('href');
  const before = await photo();
  await page.locator('.lobby .seat .look[data-i="0"]').click();
  await page.locator('.lookpanel .swatch[data-k="4"]').click();
  await page.locator('.lookpanel .lookdone').click();
  expect(await photo()).not.toBe(before);
  await page.screenshot({ path: 'production/qa/evidence/lobby-seat-rows-desktop-2026-12-20.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'production/qa/evidence/lobby-seat-rows-phone-2026-12-20.png' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('.lobby .seat .clear[data-i="2"]').click();
  await expect(page.locator('.lobby .seat')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('AC-27: the look panel greys out what another seat holds; seat 1 takes colour 6 and the King, and plays with them (GDD 31 rule 6b)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  await loadZip(page, 'stick-figures.zip', stickPackZip(1));
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click();
  await expect(page.locator('.lobby .seat .look')).toHaveCount(2); // only the occupied seats open a panel
  await page.locator('.lobby .seat .look[data-i="1"]').click();
  const panel = page.locator('.lookpanel');
  await expect(panel.locator('h3')).toContainText('Mage');
  await expect(panel.locator('.swatch')).toHaveCount(12);
  await expect(panel.locator('.swatch[data-k="0"]')).toBeDisabled();
  await expect(panel.locator('.swatch[data-k="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('.fig[data-ref="pack:stick-1"]')).toBeDisabled();
  await expect(panel.locator('.fig[data-ref="arch:1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('.fig')).toHaveText([/Stick 1/, /Knight/, /Mage/, /Farmer/, /King/, /Explorer/, /Monk/]);
  await expect(panel.locator('.fig[data-ref="pack:stick-1"] svg.photo')).toHaveCount(1); // the figure's photo, not a star
  await expect(page.locator('.lobby .seat .look[data-i="0"] svg.photo')).toHaveCount(1);
  // The preview turns, and a choice does not send it back to the start (playtest of 2026-12-20).
  const angle = () => page.evaluate(() => (window.game!.state as { lookAngle: number | null }).lookAngle ?? 0);
  await expect.poll(angle).toBeGreaterThan(1);
  const before = await angle();
  await panel.locator('.swatch[data-k="5"]').click();
  expect(await angle()).toBeGreaterThanOrEqual(before);
  await panel.locator('.fig[data-ref="arch:3"]').click();
  await expect(page.locator('.lookpanel .swatch[data-k="5"]')).toHaveAttribute('aria-pressed', 'true'); // still open after the redraw
  await expect(page.locator('.lookpanel .fig[data-ref="arch:3"]')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(300); // the preview turns a little
  await page.screenshot({ path: 'production/qa/evidence/lobby-look-panel-2026-12-20.png' });
  await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, false); });
  await expect(page.locator('.lookpanel')).toHaveCount(0);
  await expect(page.locator('.lobby')).toBeVisible(); // Esc closed the panel, not the lobby
  // Seat 0 cannot take what seat 1 now holds.
  await page.locator('.lobby .seat .look[data-i="0"]').click();
  await expect(page.locator('.lookpanel .swatch[data-k="5"]')).toBeDisabled();
  await expect(page.locator('.lookpanel .fig[data-ref="arch:3"]')).toBeDisabled();
  await page.locator('.lookpanel .lookdone').click();
  const palette = await page.evaluate(() => (window.game!.state as { access: { palette: string[] } }).access.palette);
  await page.locator('.lobby .start').click(); // the focus is back on the seat's pawn: Enter would press it
  expect(await page.evaluate(() => (window.game!.state as { scene: string }).scene)).toBe('play');
  await expect.poll(() => page.evaluate(() => { window.game!.step(1, true); return (window.game!.state as { figurePawns: string[] | null }).figurePawns?.length ?? 0; })).toBe(1);
  await page.evaluate(() => { for (let i = 0; i < 30; i++) window.game!.step(1, false); window.game!.step(1, true); });
  await expect(page.locator('.player[data-id="p1"]')).toHaveAttribute('style', new RegExp(`--c:${palette[5]}`));
  expect(errors).toEqual([]);
});

test('a player named <b>Ugo</b> reads as text in the event log, the player row and the timeline (GDD 5, AC-07)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const name0 = page.locator('.lobby .seat .name[data-i="0"]');
  await name0.fill('<b>Ugo</b>');
  await name0.press('Tab');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, false); g.press('Space'); for (let i = 0; i < 30; i++) g.step(1, false); g.step(1, true); });
  await expect(page.locator('.side .players .player .who > b').first()).toHaveText('<b>Ugo</b>');
  // GDD 13, AC-04: the one human is "(tu)".
  await expect(page.locator('.side .players .player .who i')).toHaveText(['(you)']);
  await expect.poll(() => page.evaluate(() => {
    const g = window.game!;
    for (let i = 0; i < 20; i++) { if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space'); g.step(1, false); }
    g.step(1, true);
    // On a wide screen the messages go to the event log (GDD 21 rule 7b).
    return document.querySelector('.eventlog .loglines')!.textContent;
  }), { timeout: 20_000 }).toContain('<b>Ugo</b> rolls');
  const html = await page.evaluate(() => ['.eventlog .loglines', '.side .players', '.timeline'].map(s => document.querySelector(s)!.innerHTML).join('\n'));
  expect(html).not.toContain('<b>Ugo</b>');
  expect(html).toContain('&lt;b&gt;Ugo&lt;/b&gt;');
});

// ADR-0002 (revised 2026-12-12): a player's name is text everywhere. Before the html tag
// (src/ui/safe-html.ts) the timeline detail's "Turno di …" put the name into the page as markup.
test('a player named <b>ciao</b> reads as text in the timeline detail and on the player list', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const name = page.locator('.lobby .seat .name[data-i="1"]');
  await name.fill('<b>ciao</b>');
  await name.press('Tab');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, true); });
  // The timeline loop of that player's turn: open its detail.
  const loop = page.locator('.timeline .loop.turn').filter({ hasText: '<b>ciao</b>' }).first();
  await loop.click();
  const detail = page.locator('.detail');
  await expect(detail).toBeVisible();
  await expect(detail.locator('h3')).toContainText('<b>ciao</b>');
  expect(await page.locator('.detail b, .side .players b, .timeline b').evaluateAll(bs => bs.filter(b => b.textContent === 'ciao').length)).toBe(0);
  await page.screenshot({ path: 'production/qa/evidence/player-name-literal-2026-12-12.png' });
  expect(errors).toEqual([]);
});

test('pack texts set to <b>ciao</b> read as text in the lobby, the credits, the event card and the player list (GDD 2, AC-11)', async ({ page }) => {
  // The bundled openoca, its texts changed in memory before validation (hook.ts, GAME_PACK_PATCH).
  await page.addInitScript(() => {
    const B = '<b>ciao</b>';
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files);
      const edit = (path: string, f: (j: never) => void): void => {
        const j = JSON.parse(new TextDecoder().decode(out.get(path)!));
        f(j as never);
        out.set(path, new TextEncoder().encode(JSON.stringify(j)));
      };
      edit('pack.json', (j: { name: unknown }) => { j.name = B; });
      edit('attributes/base.json', (j: { id: string; label: unknown }[]) => { for (const a of j) if (a.id === 'money') a.label = B; });
      edit('events/classic.json', (j: Record<string, { title: unknown; options?: { label: unknown }[] }[]>) => {
        for (const list of Object.values(j)) for (const e of list) { e.title = B; if (e.options) e.options[0].label = B; }
      });
      return out;
    };
  });
  const errors = await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const noB = async (sel: string): Promise<void> => {
    expect(await page.locator(`${sel} b`).evaluateAll(bs => bs.filter(b => b.textContent === 'ciao').length)).toBe(0);
    expect(await page.locator(sel).first().innerHTML()).toContain('&lt;b&gt;ciao&lt;/b&gt;');
  };

  // Lobby: the pack row.
  await expect(page.locator('.lobby .packrow')).toContainText('<b>ciao</b>');
  await noB('.lobby .packrow');
  await page.screenshot({ path: 'production/qa/evidence/pack-text-literal-lobby-2026-12-06.png' });

  // Credits: the pack line.
  await page.goto(build('manual=1&cheap=1&seed=7&ai=1&scene=menu'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.locator('.mainmenu .tocredits').click();
  await expect(page.locator('.creditspanel')).toContainText('<b>ciao</b>');
  await noB('.creditspanel');
  await page.screenshot({ path: 'production/qa/evidence/pack-text-literal-credits-2026-12-06.png' });

  // A match: the human's own row shows the attribute's name; play until a card with options opens.
  await page.goto(build('manual=1&cheap=1&seed=7&ai=1&scene=lobby'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  const found = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 40000 && g.scene === 'play'; n++) {
      const card = document.querySelector('.card:not(.hidden)');
      if (card && document.querySelector('.actions .act.opt:not(.ok)')) { g.step(1, true); return true; }
      if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  await expect(page.locator('.card h3')).toHaveText('<b>ciao</b>');
  await noB('.card');
  await expect(page.locator('.side .players .attr .lb').first()).toHaveText('<b>ciao</b>');
  await noB('.side .players');
  await page.screenshot({ path: 'production/qa/evidence/pack-text-literal-match-2026-12-06.png' });
  expect(errors).toEqual([]);
});

for (const [name, size] of [['desktop', { width: 1280, height: 720 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`the camera brings the pawn whose turn it is near the middle within 1.5 s (${name}; GDD 18, AC-01, AC-04)`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'manual=1&cheap=1&seed=7&ai=1');
    // Start, then play until the AI's (p1's) turn begins, then let 1.5 s of frames pass.
    const at = await page.evaluate(() => {
      const g = window.game!;
      type S = { focus: { id: string; x: number; y: number } | null };
      g.press('Enter'); g.step(1, true);
      for (let n = 0; n < 4000; n++) {
        const s = g.state as S;
        if (s.focus?.id === 'p1') break; // the screen has started p1's loop
        if ((g.state as { humanTurn: boolean }).humanTurn) g.press('Space');
        g.step(1, true);
      }
      g.step(90, true); // 1.5 s at 60 steps a second
      return (g.state as S).focus;
    });
    expect(at!.id).toBe('p1');
    expect(Math.abs(at!.x - 0.5)).toBeLessThan(0.15);
    if (name === 'phone') {
      expect(at!.y).toBeGreaterThan(0.5); // the lower half, with the tiles ahead above it
      await page.screenshot({ path: 'production/qa/evidence/camera-phone-focus-2026-12-06.png' });
    }
  });
}

test('Enter on the main menu opens the first step, Enter the lobby, and Enter again starts the match (GDD 22, AC-03; GDD 31 rule 1b)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  const scenes = await page.evaluate(() => {
    const g = window.game!;
    const seen = [g.scene];
    g.press('Enter'); g.step(1, false); seen.push(g.scene);
    g.press('Enter'); g.step(1, false); seen.push(g.scene);
    g.press('Enter'); g.step(1, false); seen.push(g.scene);
    return seen;
  });
  expect(scenes).toEqual(['menu', 'pick', 'lobby', 'play']);
});

test('with max_rounds 10 the timeline ends on the "End" flag of round 10 (GDD 20, AC-05)', async ({ page }) => {
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = files => {
      const out = new Map(files);
      const rules = JSON.parse(new TextDecoder().decode(out.get('rules/classic.json')!)) as { max_rounds: number | null };
      rules.max_rounds = 10;
      out.set('rules/classic.json', new TextEncoder().encode(JSON.stringify(rules)));
      return out;
    };
  });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2, true); });
  const last = page.locator('.timeline .loop').last();
  await expect(last).toHaveClass(/(^| )end( |$)/);
  await expect(last).toHaveAttribute('title', 'End');
  await last.click();
  await expect(page.locator('.detail')).toContainText('10');
});

test('with reduced motion the timeline does not slide (GDD 20, AC-06)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2, true); });
  const duration = await page.evaluate(() => {
    const track = document.querySelector<HTMLElement>('.timeline .track')!;
    track.classList.add('slide');
    return getComputedStyle(track).transitionDuration;
  });
  expect(duration.split(',').every(d => parseFloat(d) === 0)).toBe(true);
});

test('a second theme chosen in the lobby recolours the seats at once, and the match uses its colours everywhere (GDD 31 AC-05, GDD 32 AC-03, AC-04)', async ({ page }) => {
  // openoca with a second theme: the same theme, its player colours in reverse order.
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files);
      const t = JSON.parse(new TextDecoder().decode(out.get('themes/openoca/theme.json')!)) as { name: unknown; colors: { players: unknown[] }; music?: unknown };
      t.name = 'Notte';
      t.colors.players.reverse();
      delete t.music; // its track is a file of the openoca theme's folder, not of this copy (GDD 23 rule 1)
      out.set('themes/notte/theme.json', new TextEncoder().encode(JSON.stringify(t)));
      return out;
    };
  });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const seatColor = (i: number) => page.locator('.lobby .seat').nth(i).evaluate(e => (e as HTMLElement).style.getPropertyValue('--c'));
  const first = await seatColor(0);
  const select = page.locator('.lobby select.theme');
  const other = 'notte'; // the openoca themes share the Diorama pawns (GDD 32 rule 4b): only the patched one recolours
  await select.selectOption(other);
  await expect(page.locator('.lobby select.theme')).toHaveValue(other);
  const second = await seatColor(0);
  expect(second).not.toBe(first);
  await page.screenshot({ path: 'production/qa/evidence/lobby-second-theme-2026-12-06.png' });

  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2, true); });
  const row = await page.locator('.side .players .player').first().evaluate(e => (e as HTMLElement).style.getPropertyValue('--c'));
  const loop = await page.locator('.timeline .loop.turn').filter({ hasText: 'You' }).first().evaluate(e => (e as HTMLElement).style.getPropertyValue('--c'));
  expect([row.trim().toLowerCase(), loop.trim().toLowerCase()]).toEqual([second.trim().toLowerCase(), second.trim().toLowerCase()]);
});

test('"Back to the lobby" after a finished match opens the lobby as it was; "New match" plays again at once (GDD 31 AC-07, GDD 22 AC-08)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  await page.locator('.lobby .turbo').click();
  const before = await page.locator('.lobby .seat .kind').allTextContents();
  await playMatch(page);
  await expect(page.locator('.results .tolobby')).toHaveText('Back to the lobby');
  await expect(page.locator('.results .restart')).toHaveText('New match');
  await page.screenshot({ path: 'production/qa/evidence/results-buttons-2026-12-07.png' });
  await page.locator('.results .tolobby').click();
  expect(await page.evaluate(() => window.game!.scene)).toBe('lobby');
  await expect(page.locator('.lobby .seat .kind')).toHaveText(before);
  await expect(page.locator('.lobby .turbo')).toHaveAttribute('data-speed', 'turbo');
  // "Nuova partita": straight into a new match with the same players, from 0:00.
  await playMatch(page);
  await page.locator('.results .restart').click();
  const s = await page.evaluate(() => window.game!.state as { scene: string; seconds: number; match: { players: unknown[] } });
  expect(s.scene).toBe('play');
  expect(s.match.players).toHaveLength(2);
  expect(s.seconds).toBe(0);
  await expect(page.locator('.results')).toHaveCount(0);
});

test('the match duration counts played time only, and shows in the pause menu and on the results (GDD 22, rule 8b, AC-09)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=7&ai=1');
  const seconds = (): Promise<number> => page.evaluate(() => (window.game!.state as { seconds: number }).seconds);
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(1, false); });
  await page.evaluate(() => window.game!.step(5400, false)); // 90 s at 60 steps a second
  const played = await seconds();
  expect(played).toBe(90);
  await page.locator('.pausebtn').click();
  await expect(page.locator('.menu .duration')).toHaveText('Duration: 1:30');
  await page.screenshot({ path: 'production/qa/evidence/pause-duration-2026-12-07.png' });
  await page.evaluate(() => window.game!.step(1800, true)); // 30 s in pause
  expect(await seconds()).toBe(played);
  await page.locator('.menu .resume').click();
  const { state } = await playMatch(page);
  expect(state.scene).toBe('results');
  const total = await seconds();
  const m = Math.floor(total / 60), sec = String(Math.floor(total % 60)).padStart(2, '0');
  await expect(page.locator('.results .duration')).toHaveText(`Duration: ${m}:${sec}`);
});

test('the sun/moon switch is in the main menu and the pause menu, not in the lobby, and the choice survives a reload (GDD 32 rule 8, AC-08)', async ({ page }) => {
  // Each test's browser context starts with empty storage; no clearing script, because one
  // keyed on sessionStorage sometimes ran again on the reload and wiped the saved choice.
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&scene=menu');
  const hud = page.locator('.hud');
  await expect(hud).toHaveAttribute('data-ui', 'light'); // auto: the system's light
  const toggle = page.locator('.mainmenu .uitoggle');
  await expect(toggle).toHaveAttribute('aria-label', 'Switch to the dark interface');
  await toggle.click();
  await expect(hud).toHaveAttribute('data-ui', 'dark');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(600); // the 400 ms change of light (GDD 32 rule 8)
  await page.screenshot({ path: 'production/qa/evidence/main-menu-moon-2026-12-07.png' });
  await page.reload();
  await page.waitForFunction(() => window.game !== undefined);
  await expect(hud).toHaveAttribute('data-ui', 'dark');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
  await expect(page.locator('.lobby .seat').first()).toBeVisible(); // drawn after "Loading…" is painted
  await expect(page.locator('.lobby .uitoggle')).toHaveCount(0);
  await page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(5, true); });
  await page.locator('.pausebtn').click();
  await page.locator('.menu .uitoggle').click();
  await expect(hud).toHaveAttribute('data-ui', 'light');
  await expect(page.locator('.menu .uitoggle')).toHaveAttribute('aria-pressed', 'false');
});

test('the openoca lobby opens on "Random", first in the list, and offers its ten themes (GDD 31 rule 8, GDD 32 rule 1)', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  const select = page.locator('.lobby select.theme');
  await expect(select).toHaveValue('*');
  // GDD 14 rule 17: each theme says how many events it brings. Sol y Socarrat adds two.
  await expect(select.locator('option')).toHaveText(['Random', ...['Pastel diorama', 'Christmas in the snow', 'Neon cyberpunk', 'Downtown', 'Dark fantasy', 'Rice paper', 'Marina', 'Mountain city', 'Sol y Socarrat', 'Deep space'].map(n => `${n} · ${n === 'Sol y Socarrat' ? 27 : 25} events`)]);
});

// GDD 31 rule 8 (playtest of 2026-12-25): the draw is seeded here with ?themeseed=.
test('"Random" draws a theme for each match, never the last one, and stays the choice; a chosen theme stays chosen', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } });
  await open(page, 'manual=1&cheap=1&seed=7&ai=1&themeseed=5');
  const theme = (): Promise<string> => page.evaluate(() => (window.game!.state as { theme: string }).theme);
  const start = (): Promise<void> => page.evaluate(() => { window.game!.press('Enter'); window.game!.step(2, false); });
  const quit = async (): Promise<void> => {
    await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, false); });
    await page.locator('.menu .quit').click();
    await page.locator('.mainmenu .newlocal').click();
    await page.locator('.picker .next').click();
  };
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.lobby select.theme')).toHaveValue('*');
    const promised = await theme();
    await start();
    expect(await theme()).toBe(promised); // the table behind the lobby is the match's
    seen.push(promised);
    await quit();
  }
  expect(seen[1]).not.toBe(seen[0]);
  expect(seen[2]).not.toBe(seen[1]);
  await page.locator('.lobby select.theme').selectOption('japan');
  expect(await theme()).toBe('japan');
  await start();
  await quit();
  await expect(page.locator('.lobby select.theme')).toHaveValue('japan');
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(page.locator('.lobby select.theme')).toHaveValue('japan');
});

// GDD 14, AC-03 (rule 28): openoca has two Modes since 2026-12-13 (classic and the
// second map, sprint), each with two Rulesets. Since GDD 31 rule 1b they are chosen in the
// first step ("Change" from the lobby): Classic and "With the director" chosen; "Original"
// drops the director's events from the count (25 → 17) and is kept for next time; Sprint
// brings its own Rulesets.
test('the first step offers Mode and Ruleset, and the lobby theme counts its events (GDD 14 AC-03)', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } });
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  await expect(page.locator('.lobby .chosenrow')).toContainText('Classic · With the director');
  await page.locator('.lobby select.theme').selectOption('openoca');
  await expect(page.locator('.lobby select.theme option:checked')).toHaveText('Pastel diorama · 25 events');
  await page.screenshot({ path: 'production/qa/evidence/lobby-ruleset-2026-12-12.png' });
  await page.locator('.lobby .change').click();
  const picker = page.locator('.picker');
  await expect(picker.locator('.pick-mode')).toHaveText([/^ClassicPvP$/, /^The fox's denCoop$/, /^The wise goosePvP$/, /^Everyone against the foxCoop$/, /^SprintPvP$/]); // each with its kind, GDD 35 rule 26
  await expect(picker.locator('.pick-ruleset b')).toHaveText(['With the director', 'Original']);
  await picker.locator('.pick-ruleset', { hasText: 'Original' }).click();
  await picker.locator('.next').click();
  await expect(page.locator('.lobby .chosenrow')).toContainText('Classic · Original');
  await expect(page.locator('.lobby select.theme option:checked')).toHaveText('Pastel diorama · 17 events');
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(page.locator('.lobby .chosenrow')).toContainText('Classic · Original');
  await page.locator('.lobby .change').click();
  await picker.locator('.pick-mode', { hasText: 'Sprint' }).click();
  await expect(picker.locator('.pick-ruleset b')).toHaveText(['Sprint', 'Night run']);
  await picker.locator('.next').click();
  await expect(page.locator('.lobby .chosenrow')).toContainText('Sprint · Sprint');
});

// GDD 5 rule 1 and GDD 2 rule 3b: an Italian browser gets the Italian tables and the pack's
// Italian from its .it.json files; the game's own language stays English.
test.describe('in an Italian browser', () => {
  test.use({ locale: 'it-IT' });
  test('the lobby and the pack speak Italian (GDD 5 AC-11, GDD 2 rule 3b)', async ({ page }) => {
    await page.addInitScript(() => localStorage.clear());
    await open(page, 'manual=1&cheap=1&seed=7&ai=3');
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await expect(page.locator('.lobby h1')).toHaveText('Nuova partita locale');
    await expect(page.locator('.lobby .seat .kind')).toHaveText(['Locale', 'IA', 'IA', 'IA']);
    await expect(page.locator('.lobby .addseat')).toHaveText('＋ Aggiungi giocatore');
    await expect(page.locator('.lobby .chosenrow')).toContainText('Classica · Con il regista');
    await expect(page.locator('.lobby select.theme option')).toHaveText(['Casuale', ...['Diorama pastello', 'Natale sulla neve', 'Neon cyberpunk', 'Downtown', 'Fantasy oscuro', 'Carta di riso', 'Marina', 'Città di montagna', 'Sol y Socarrat', 'Spazio profondo'].map(n => `${n} · ${n === 'Sol y Socarrat' ? 27 : 25} eventi`)]);
    await expect(page.locator('.lobby .seat .name').nth(1)).toHaveValue('Maga'); // GDD 31 rule 3b: the character's name
    await page.screenshot({ path: 'production/qa/evidence/lobby-italian-2026-12-12.png' });
  });
});

const THEMES = [
  { id: 'cyberpunk', date: '2026-12-07', money: 'Credits', group: 'Glitch' },
  { id: 'fantasy', date: '2026-12-07', money: 'Gold', group: 'Omen' },
  { id: 'japan', date: '2026-12-12', money: 'Ryō', group: 'Kami' },
  { id: 'christmas', date: '2026-12-12', money: 'Nougats', group: 'Surprise' },
  { id: 'space', date: '2026-12-12', money: 'Crystals', group: 'Anomaly' },
  { id: 'marina', date: '2026-12-21', money: 'Shells', group: 'Sea breeze' },
  { id: 'downtown', date: '2026-12-21', money: 'Shares', group: 'Deal' },
  { id: 'mountain', date: '2026-12-21', money: 'Arrosticini', group: 'North wind' },
] as const;
for (const th of THEMES) {
  test(`the ${th.id} theme changes the landscape, the interface and the words, by day and by night, with every text readable (GDD 32 AC-08..AC-11)`, async ({ page }) => {
    await page.addInitScript(id => {
      localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ui_theme: 'light', lobby: { v: 2, seats: [{ kind: 'human' }, { kind: 'ai' }, { kind: 'ai' }, { kind: 'ai' }], theme: id } }));
    }, th.id);
    await open(page, 'manual=1&seed=7&ai=3&scene=menu');
    await expect(page.locator('.hud')).toHaveAttribute('data-theme', 'own');
    expect(await lowContrast(page)).toEqual([]);
    await page.locator('.mainmenu .newlocal').click();
    await page.locator('.picker .next').click(); // GDD 31 rule 1b: the first step keeps the last choice
    await expect(page.locator('.lobby select.theme')).toHaveValue(th.id);
    expect(await lowContrast(page)).toEqual([]);
    await page.evaluate(() => { const g = window.game!; g.press('Enter'); for (let i = 0; i < 400; i++) g.step(1, false); g.step(1, true); });
    // The theme's words: the currency in the player rows, its name for the surprises on the timeline.
    await expect(page.locator('.side .players .player').first()).toContainText(th.money);
    expect(await lowContrast(page)).toEqual([]);
    await page.screenshot({ path: `production/qa/evidence/theme-${th.id}-day-${th.date}.png` });
    // Night: the moon in the pause menu, then back to the match.
    await page.locator('.pausebtn').click();
    await page.locator('.menu .uitoggle').click();
    await page.locator('.menu .resume').click();
    await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 60; i++) g.step(1, false); g.step(1, true); });
    await expect(page.locator('.hud')).toHaveAttribute('data-ui', 'dark');
    expect(await page.evaluate(() => (window.game!.state as { night: number }).night)).toBe(1);
    expect(await lowContrast(page)).toEqual([]);
    await page.screenshot({ path: `production/qa/evidence/theme-${th.id}-night-${th.date}.png` });
  });
}

test('?cheap=1 draws with no shadows at half resolution (GDD 17 AC-05)', async ({ page }) => {
  type R = { render: { pixelRatio: number; shadows: boolean } };
  const look = async (query: string): Promise<R['render']> => {
    await open(page, query);
    return page.evaluate(() => (window.game!.state as R).render);
  };
  expect(await look('manual=1&cheap=1')).toEqual({ ...await look('manual=1&cheap=1'), pixelRatio: 0.5, shadows: false });
  const full = await look('manual=1');
  expect(full.shadows).toBe(true);
  expect(full.pixelRatio).toBeGreaterThan(0.5);
});

test('on an AI turn the action zone is empty; on the human turn it holds only the roll, with Space (GDD 21 AC-01, AC-03)', async ({ page }) => {
  await open(page, 'manual=1&cheap=1&seed=5&ai=3');
  const visible = (): Promise<string[]> => page.locator('.actions button:visible').allTextContents();
  await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    for (let n = 0; n < 600 && !(g.state as { humanTurn: boolean }).humanTurn; n++) g.step(1, false);
    g.step(1, true);
  });
  const human = await visible();
  expect(human).toHaveLength(1);
  await expect(page.locator('.actions button.roll')).toBeVisible();
  await expect(page.locator('.actions button.roll')).toContainText('Space');
  // The human rolls; then the AIs play. While an AI's turn is on screen and no card waits, nothing is offered.
  const aiTurn = await page.evaluate(() => {
    const g = window.game!;
    type S = { humanTurn: boolean; cardShown: boolean; focus: { id: string } | null };
    g.press('Space');
    const seen: number[] = [];
    for (let f = 0; f < 60 * 30 && seen.length < 60; f++) {
      g.step(1, true);
      const s = g.state as S;
      const subject = s.focus?.id; // the camera follows the turn on screen
      if (s.humanTurn || s.cardShown || !subject || subject === 'p0') continue;
      seen.push([...document.querySelectorAll<HTMLElement>('.actions button')].filter(b => b.getClientRects().length > 0).length);
    }
    return seen;
  });
  expect(aiTurn.length).toBeGreaterThan(0);
  expect(new Set(aiTurn)).toEqual(new Set([0]));
});

test('a director event for everyone does not move the camera focus (GDD 18 AC-05)', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'manual=1&cheap=1&seed=7&ai=3');
  await page.locator('.lobby .turbo').click();
  const r = await page.evaluate(() => {
    const g = window.game!;
    g.press('Enter'); g.step(1, false);
    type S = { scene: string; humanTurn: boolean; focus: { id: string } | null; hold: { type: string; seq: number } | null };
    const s = (): S => g.state as S;
    const log = (): { seq: number; type: string; kind?: string; subject?: string | null }[] => g.events as never;
    let before: string | null = null, during: (string | null)[] = [], loop = -1;
    for (let f = 0; f < 60 * 60 * 20 && s().scene === 'play'; f++) {
      if (s().humanTurn) { g.press('Space'); g.press('Digit1'); g.press('Enter'); }
      const last = s().focus?.id ?? null;
      g.step(1, false);
      const h = s().hold;
      const e = h ? log().find(x => x.seq === h.seq) : undefined;
      if (loop < 0 && e?.type === 'loopStarted' && e.kind === 'event' && e.subject === null) { loop = e.seq; before = last; continue; }
      if (loop >= 0) {
        if (e?.type === 'loopStarted' && e.seq !== loop) break; // the next loop
        during.push(s().focus?.id ?? null);
      }
    }
    return { found: loop >= 0, before, during };
  });
  expect(r.found).toBe(true);
  expect(r.before).not.toBeNull();
  expect(r.during.length).toBeGreaterThan(0);
  expect(new Set(r.during)).toEqual(new Set([r.before]));
});
