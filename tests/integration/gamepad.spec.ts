// design/gdd/accessibility.md (GDD 24 rule 7): the gamepad. A whole match with nothing else in every
// Mode, from the main menu to the results and back; the symbols of the pad in place of the keys'; the
// options and the panels; and the same moves with the keyboard's arrows. The pad is a fake one: the
// tests say which buttons are down (`tap`), the game reads it as it reads a real one.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const EVIDENCE = 'production/qa/evidence';
const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, start: 9, rs: 11, up: 12, down: 13, left: 14, right: 15 } as const;
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';

interface FakePad { id: string; mapping: string; down: number[]; axes: number[] }
interface PadWindow { pad: FakePad | null; tap(b: number): void; reach(sel: string): string }

/** Puts a fake pad in the page, and what drives it. */
async function plug(page: Page, id = XBOX): Promise<void> {
  await page.addInitScript(name => {
    const w = window as unknown as PadWindow;
    w.pad = { id: name, mapping: 'standard', down: [], axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => {
      const p = w.pad;
      return p ? [{ id: p.id, index: 0, connected: true, mapping: p.mapping, timestamp: 0, axes: p.axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: p.down.includes(i), touched: false, value: p.down.includes(i) ? 1 : 0 })) } as unknown as Gamepad] : [];
    };
    w.tap = b => { w.pad!.down = [b]; window.game!.step(1, false); w.pad!.down = []; window.game!.step(1, false); };
    // Goes to a control as a player does: towards where it is, and another way when that does not move.
    w.reach = sel => {
      for (let i = 0; i < 90; i++) {
        const to = document.querySelector<HTMLElement>(sel), at = document.activeElement as HTMLElement;
        if (!to) return `no ${sel}`;
        if (at === to) return 'there';
        const a = at.getBoundingClientRect(), b = to.getBoundingClientRect();
        const dy = b.top + b.height / 2 - (a.top + a.height / 2), dx = b.left + b.width / 2 - (a.left + a.width / 2);
        const upDown = dy > 0 ? 13 : 12, sides = dx > 0 ? 15 : 14;
        const order = b.bottom <= a.top + 2 || b.top >= a.bottom - 2 ? [upDown, sides] : [sides, upDown];
        for (const d of [...order, 13]) { w.tap(d); if (document.activeElement !== at) break; }
      }
      return `stuck on ${(document.activeElement as HTMLElement).className}`;
    };
  }, id);
}

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}
const tap = (page: Page, ...buttons: number[]): Promise<void> => page.evaluate(bs => { for (const b of bs) (window as unknown as PadWindow).tap(b); window.game!.step(1, true); }, buttons);
const reach = async (page: Page, sel: string): Promise<void> => { expect(await page.evaluate(s => (window as unknown as PadWindow).reach(s), sel)).toBe('there'); };
const scene = (page: Page): Promise<string> => page.evaluate(() => (window.game!.state as unknown as { scene: string }).scene);
/** What a symbol shows on screen. */
const symbol = (page: Page, sel: string): Promise<string> => page.locator(sel).first().evaluate(e => getComputedStyle(e, '::before').content.replace(/"/g, ''));
/** The keys and the pad's symbols on screen now, counted. */
const hints = (page: Page): Promise<{ keys: number; pads: number }> => page.evaluate(() => {
  const seen = (s: string): number => [...document.querySelectorAll<HTMLElement>(`.hud ${s}`)].filter(e => e.getClientRects().length > 0).length;
  return { keys: seen('kbd'), pads: seen('.pad') };
});

/** Plays to the end with the pad only: rolls, reads on, marks and confirms; says how often it did what. */
const playOut = (page: Page): Promise<{ scene: string; did: Record<string, number>; unsure: string[] }> => page.evaluate(async () => {
  const w = window as unknown as PadWindow, g = window.game!, did: Record<string, number> = {}, unsure: string[] = [];
  const on = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)].filter(e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !(e as HTMLButtonElement).disabled);
  const sceneNow = (): string => (g.state as unknown as { scene: string }).scene;
  const count = (k: string): void => { did[k] = (did[k] ?? 0) + 1; };
  const answered = (): number => g.events.filter(e => e.type === 'chose').length;
  let quick = 0;
  for (let i = 0; i < 60_000 && sceneNow() === 'play'; i++) {
    if (i % 400 === 0) await new Promise(r => setTimeout(r)); // let the page breathe
    if (on('.hand .pcard').length) {
      const before = answered();
      w.tap(0);
      if (answered() !== before) unsure.push('a card was played on the first press');
      w.tap(0); count('cards');
    } else if (on('.card .opt:not(.ok), .actions .opt:not(.ok)').length) {
      const n = on('.card .opts .opt').length || on('.actions .opt').length, before = answered();
      // Every other time straight with the button of the last of the first four answers, else marked and confirmed.
      if (quick++ % 2) { w.tap([2, 3, 4, 5][Math.min(n, 4) - 1]); count('buttons'); }
      else {
        // The list of the teammates opens with the first one marked: there one press is enough.
        const marked = document.activeElement?.matches('.opt') ?? false;
        w.tap(0);
        if (!marked && answered() !== before) unsure.push('an answer nobody had marked was given on the first press');
        if (!marked) { if (n > 1) w.tap(13); w.tap(0); }
        count('marked');
      }
    } else if (on('.roll').length) { w.tap(0); count('rolls'); }
    else if (on('.card .opts button').length) { w.tap(0); count('ok'); }
    else g.step(1, false);
  }
  return { scene: sceneNow(), did, unsure };
});

// Every Mode of the pack, from the main menu to the results and back to the lobby, with the pad alone.
for (const [mode, asks] of [['classic', 'rolls'], ['sprint', 'rolls'], ['quiz', 'marked'], ['coop', 'marked'], ['den', 'cards']] as const) {
  test(`a whole match of "${mode}" is played with the pad alone, from the menu to the results (GDD 24 AC-11)`, async ({ page }) => {
    test.setTimeout(120_000);
    await plug(page);
    const errors = await open(page, 'manual=1&cheap=1&seed=5&ai=1&scene=menu');
    await tap(page, B.down); // the pad is seen from its first press
    await reach(page, '.mainmenu .primary');
    await tap(page, B.a);
    expect(await scene(page)).toBe('pick');
    await reach(page, `.pill.mode[data-id="${mode}"]`);
    await tap(page, B.a);
    await expect(page.locator(`.pill.mode[data-id="${mode}"]`)).toHaveClass(/chosen/);
    await tap(page, B.start);
    await expect(page.locator('.lobby .seat').first()).toBeVisible();
    await tap(page, B.start);
    await expect.poll(async () => { await page.evaluate(() => window.game!.step(1)); return scene(page); }).toBe('play');
    await tap(page, B.rt, B.rt); // the fastest turbo
    const r = await playOut(page);
    expect(r.unsure).toEqual([]);
    expect(r.scene).toBe('results');
    expect(r.did[asks]).toBeGreaterThan(1);
    await tap(page, B.start);
    expect(await scene(page)).toBe('lobby');
    expect(errors).toEqual([]);
  });
}

/** A match of the Mode, started with the pad; the screen is the test's own size. */
async function start(page: Page, mode: string, query = 'manual=1&cheap=1&seed=4&ai=3&scene=menu'): Promise<string[]> {
  const errors = await open(page, query);
  await tap(page, B.down, B.start);
  await reach(page, `.pill.mode[data-id="${mode}"]`);
  await tap(page, B.a, B.start);
  await expect(page.locator('.lobby .seat').first()).toBeVisible();
  await tap(page, B.start);
  await expect.poll(async () => { await page.evaluate(() => window.game!.step(1)); return scene(page); }).toBe('play');
  return errors;
}
/** Steps until `sel` is on screen, rolling and answering with the first option on the way. */
const until = (page: Page, sel: string): Promise<boolean> => page.evaluate(s => {
  const g = window.game!, w = window as unknown as PadWindow;
  const on = (q: string): boolean => [...document.querySelectorAll<HTMLButtonElement>(q)].some(e => e.getClientRects().length > 0 && !e.disabled);
  for (let i = 0; i < 40_000 && g.scene === 'play'; i++) {
    if (on(s)) { g.step(1); return true; }
    if (on('.roll, .card .opts button')) w.tap(0); else g.step(1, false);
  }
  return false;
}, sel);
const focused = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement as HTMLElement).className);
const chosen = (page: Page): Promise<{ option: number; target?: string } | undefined> => page.evaluate(() => (window.game!.events as unknown as { type: string; option: number; target?: string }[]).filter(e => e.type === 'chose').at(-1));

test('the symbols are the pad\'s while it is in use and the keys\' again with the keyboard or the mouse (GDD 24 AC-12)', async ({ page }) => {
  await plug(page);
  const errors = await open(page, 'manual=1&cheap=1&seed=4&ai=3&scene=menu');
  await page.evaluate(() => window.game!.step(2, true));
  // The pad is there but nobody has touched it: the keys.
  await expect(page.locator('.mainmenu .help')).toContainText('Enter: new local match');
  await expect(page.locator('.mainmenu .help .bypad')).toBeHidden();
  // The press that wakes it does nothing but show its symbols and where it is.
  await tap(page, B.a);
  expect(await scene(page)).toBe('menu');
  await expect(page.locator('.mainmenu .help .bykeys')).toBeHidden();
  await expect(page.locator('.mainmenu .help .bypad')).toBeVisible();
  expect(await symbol(page, '.help .bypad .pad[data-b="confirm"]')).toBe('A');
  expect(await focused(page)).toContain('primary');

  // In a match: every hint has turned, on the roll, the cards, the turbo and the pause.
  await tap(page, B.start, B.start, B.start);
  await expect.poll(async () => { await page.evaluate(() => window.game!.step(1)); return scene(page); }).toBe('play');
  expect(await until(page, '.roll')).toBe(true);
  expect(await hints(page)).toMatchObject({ keys: 0 });
  expect(await symbol(page, '.roll .pad')).toBe('A');
  expect(await symbol(page, '.side .turbo .pad')).toBe('RT');
  await page.keyboard.press('Shift');
  const typing = await hints(page);
  expect(typing.pads).toBe(0);
  expect(typing.keys).toBeGreaterThan(2);
  await tap(page, B.rs);
  expect((await hints(page)).keys).toBe(0);
  await page.mouse.click(640, 200);
  expect((await hints(page)).pads).toBe(0);

  // A finger leaves them (a handheld has no keyboard), and what it pressed does not keep A: A rolls.
  await tap(page, B.rs);
  const speed = page.locator('.side .turbo');
  const rolls = (): Promise<number> => page.evaluate(() => window.game!.events.filter(e => e.type === 'rolled').length);
  const n = await rolls();
  await speed.evaluate((e: HTMLElement) => {
    e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    e.focus();
    e.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  });
  await expect(speed).toHaveAttribute('data-speed', 'turbo');
  expect((await hints(page)).keys).toBe(0);
  await tap(page, B.a);
  await expect(speed).toHaveAttribute('data-speed', 'turbo');
  expect(await rolls()).toBe(n + 1);

  // Another maker's pad has its own symbols; the options can ask for one's for good.
  await page.evaluate(id => { (window as unknown as PadWindow).pad!.id = id; }, DUALSENSE);
  await tap(page, B.rs);
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'playstation');
  expect(await symbol(page, '.side .turbo .pad')).toBe('R2');
  await page.evaluate(() => { (window as unknown as PadWindow).pad = null; dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' } })); window.game!.step(2, true); });
  await expect(page.locator('.hud')).not.toHaveAttribute('data-pad');
  expect(errors).toEqual([]);
});

test.describe('in Italian', () => {
test.use({ locale: 'it-IT' });
test('the options are changed with the pad: sliders, lists and switches; they say which pad it is and what is pressed (GDD 24 AC-13)', async ({ page }) => {
  await plug(page);
  const errors = await open(page, 'manual=1&scene=menu');
  await tap(page, B.down);
  await reach(page, '.mainmenu .tooptions');
  await tap(page, B.a);
  await expect(page.locator('.optionspanel')).toBeVisible();
  const saved = (): Promise<Record<string, unknown>> => page.evaluate(() => JSON.parse(localStorage.getItem('open-oca.settings') ?? '{}') as Record<string, unknown>);
  await reach(page, '.vol input[data-kind="music_volume"]');
  await tap(page, B.left, B.left);
  expect((await saved()).music_volume).toBeCloseTo(0.5);
  await reach(page, 'input[data-kind="show_fps"]');
  await tap(page, B.a);
  expect((await saved()).show_fps).toBe(true);
  await tap(page, B.a);
  await reach(page, 'select[data-kind="reading_scale"]');
  await tap(page, B.right);
  expect((await saved()).reading_scale).toBe(1.5);
  await tap(page, B.a);
  expect((await saved()).reading_scale).toBe(2);
  // Whose symbols: the list is there, and the screen follows at once.
  await reach(page, '.padpick select');
  await expect(page.locator('.padseen')).toContainText('Xbox 360 Controller');
  await tap(page, B.right, B.right, B.right);
  expect((await saved()).pad_style).toBe('nintendo');
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'nintendo');
  expect(await symbol(page, '.padlegend .pad[data-b="left"]')).toBe('Y');
  await page.evaluate(() => { (window as unknown as PadWindow).pad!.down = [2, 5]; window.game!.step(1, true); });
  await expect(page.locator('.padseen')).toContainText('2 5');
  await page.locator('.padlegend').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${EVIDENCE}/pad-options-2026-12-26.png` });
  await page.evaluate(() => { (window as unknown as PadWindow).pad!.down = []; window.game!.step(1, true); });
  // On a Nintendo pad A is on the right and B, at the bottom, goes back.
  await tap(page, B.a);
  expect(await scene(page)).toBe('menu');
  expect((await page.evaluate(() => (window.game!.state as unknown as { scene: string }).scene))).toBe('menu');
  expect(errors).toEqual([]);
});
});

test('a card is answered with its buttons or marked and confirmed, B goes back from the players (GDD 24 AC-14)', async ({ page }) => {
  await plug(page);
  const errors = await start(page, 'coop');
  // A help card whose second option gives a push to a teammate (GDD 35 rule 13).
  expect(await until(page, '.card .opts .opt:nth-child(2)')).toBe(true);
  expect(await Promise.all([1, 2].map(n => symbol(page, `.card .opts .opt:nth-child(${n}) .pad`)))).toEqual(['X', 'Y']);
  const before = await chosen(page);
  await tap(page, B.a); // marks the first, answers nothing
  expect(await chosen(page)).toEqual(before);
  expect(await focused(page)).toMatch(/\bopt\b/);
  await page.evaluate(() => window.game!.step(40, true));
  await page.screenshot({ path: `${EVIDENCE}/pad-card-2026-12-26.png` });
  await tap(page, B.y);
  await expect(page.locator('.card .pickfor')).toBeVisible();
  await tap(page, B.b);
  await expect(page.locator('.card .pickfor')).toHaveCount(0);
  expect(await scene(page)).toBe('play');
  await expect(page.locator('.menu')).toBeHidden();
  await tap(page, B.y);
  await reach(page, '.card .opts .target:nth-child(2)');
  await tap(page, B.a);
  expect(await chosen(page)).toMatchObject({ option: 1 });
  expect(errors).toEqual([]);
});

test('the other buttons: turbo, log, settings, pause, and the stick that turns the view and reads on (GDD 24 AC-15)', async ({ page }) => {
  await plug(page);
  const errors = await start(page, 'classic');
  expect(await until(page, '.roll')).toBe(true);
  const st = (): Promise<{ offFocus: boolean; zoom: number }> => page.evaluate(() => window.game!.state as unknown as { offFocus: boolean; zoom: number });
  const stick = (x: number, y: number, steps: number): Promise<void> => page.evaluate(([x, y, n]) => { const p = (window as unknown as PadWindow).pad!; p.axes = [0, 0, x, y]; window.game!.step(n, true); p.axes = [0, 0, 0, 0]; window.game!.step(1, true); }, [x, y, steps] as const);

  await tap(page, B.rt);
  await expect(page.locator('.side .turbo')).toHaveAttribute('data-speed', 'turbo');
  const look = await page.locator('.eventlog').getAttribute('class');
  await tap(page, B.lt);
  expect(await page.locator('.eventlog').getAttribute('class')).not.toBe(look);
  await stick(1, 0, 30);
  expect((await st()).offFocus).toBe(true);
  await stick(0, 1, 30);
  expect((await st()).zoom).toBeGreaterThan(1.2);
  await tap(page, B.rs);
  await page.evaluate(() => window.game!.step(240, true));
  expect((await st()).offFocus).toBe(false);

  // Settings on a low screen: the stick reads on; B closes them.
  await page.setViewportSize({ width: 853, height: 480 });
  await tap(page, B.view);
  await expect(page.locator('.matchinfo')).toBeVisible();
  const top = (): Promise<number> => page.evaluate(() => Math.max(...[...document.querySelectorAll('.matchinfo, .matchinfo .panel')].map(e => e.scrollTop)));
  const was = await top();
  await stick(0, 1, 20);
  expect(await top()).toBeGreaterThan(was);
  await tap(page, B.b);
  await expect(page.locator('.matchinfo')).toBeHidden();

  // Start pauses and goes on; in the menu the focus is on "Resume", and A presses it.
  await tap(page, B.start);
  await expect(page.locator('.menu')).toBeVisible();
  expect(await focused(page)).toContain('resume');
  await page.screenshot({ path: `${EVIDENCE}/pad-pause-handheld-2026-12-26.png` });
  await tap(page, B.start);
  await expect(page.locator('.menu')).toBeHidden();
  await tap(page, B.start, B.a);
  await expect(page.locator('.menu')).toBeHidden();
  // The turbo, reached with the d-pad and pressed, does not keep the button for the next roll.
  await reach(page, '.side .turbo');
  await tap(page, B.a);
  await expect(page.locator('.side .turbo')).toHaveAttribute('data-speed', 'hyper');
  await tap(page, B.up);
  const rolled = (): Promise<number> => page.evaluate(() => window.game!.events.filter(e => e.type === 'rolled').length);
  await reach(page, '.side .turbo');
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); });
  const rolls = await rolled();
  await tap(page, B.a);
  expect(await rolled()).toBe(rolls + 1);
  await page.locator('.side .turbo').evaluate(e => (e as HTMLElement).focus());
  await page.evaluate(() => { const g = window.game!; for (let i = 0; i < 20_000 && !document.querySelector('.roll:not(.hidden)'); i++) { const b = document.querySelector<HTMLElement>('.card:not(.hidden) .opts button'); if (b) b.click(); g.step(1, false); } g.step(1); });
  expect(await focused(page)).not.toContain('turbo');
  expect(errors).toEqual([]);
});

test.describe('in Italian', () => {
test.use({ locale: 'it-IT' });
test('the wise goose and the den say the pad\'s buttons, on a desktop and a handheld (GDD 24 AC-12)', async ({ page }) => {
  await plug(page);
  await start(page, 'quiz', 'manual=1&seed=3&ai=2&scene=menu');
  expect(await until(page, '.card.question .opts button')).toBe(true);
  expect(await Promise.all([1, 2, 3, 4].map(n => symbol(page, `.card.question .opts button:nth-child(${n}) .pad`)))).toEqual(['X', 'Y', 'LB', 'RB']);
  await page.setViewportSize({ width: 853, height: 480 });
  await tap(page, B.a);
  await page.screenshot({ path: `${EVIDENCE}/pad-question-handheld-2026-12-26.png` });
  await tap(page, B.lb);
  await expect(page.locator('.card.question')).toHaveClass(/revealed/);
  expect(await page.evaluate(() => (window.game!.events as unknown as { type: string; index?: number }[]).filter(e => e.type === 'answered').at(-1)!.index)).toBe(2);

  await page.setViewportSize({ width: 1280, height: 720 });
  await start(page, 'den', 'manual=1&seed=3&ai=2&scene=menu');
  expect(await until(page, '.hand .pcard')).toBe(true);
  await page.evaluate(() => window.game!.step(30, true));
  await tap(page, B.a);
  await expect(page.locator('.hand .say')).toContainText('Di nuovo');
  await page.waitForTimeout(400); // the cards are dealt in the browser's own time
  await page.screenshot({ path: `${EVIDENCE}/pad-den-2026-12-26.png` });
  await tap(page, B.b); // lowers it
  expect(await page.evaluate(() => (window.game!.state as unknown as { hand: { up: number | null } }).hand.up)).toBeNull();
});
});

test('a challenge is played with the pad: the four buttons answer, and its results do not close by mistake (GDD 24 AC-11)', async ({ page }) => {
  test.setTimeout(90_000);
  await plug(page);
  // No server is there: the result waits to be sent (GDD 33 AC-11).
  const errors = await open(page, 'manual=1&cheap=1&scene=menu&relay=http%3A%2F%2F127.0.0.1%3A9');
  await tap(page, B.down, B.start);
  await reach(page, '.pill.mode[data-id="quiz"]');
  await tap(page, B.a);
  await expect(page.locator('.pill.ruleset', { hasText: 'The challenge' })).toBeVisible();
  const id = await page.locator('.pill.ruleset', { hasText: 'The challenge' }).getAttribute('data-id');
  await reach(page, `.pill.ruleset[data-id="${id}"]`);
  await tap(page, B.a, B.start);
  await expect(page.locator('.lobby .kindtag.async')).toBeVisible();
  await page.locator('.lobby .seat .name').fill('Ada'); // a name needs a keyboard, the screen's or a real one
  await tap(page, B.start);
  await expect.poll(async () => { await page.evaluate(() => window.game!.step(1)); return scene(page); }).toBe('play');
  const r = await playOut(page);
  expect(r).toMatchObject({ scene: 'results', unsure: [] });
  expect(r.did.buttons).toBeGreaterThan(3);
  await page.evaluate(() => window.game!.step(5, true));
  await tap(page, B.start);
  expect(await scene(page)).toBe('results');
  await reach(page, '.ghostresults .tolobby');
  await tap(page, B.a);
  await expect.poll(() => scene(page)).toBe('lobby');
  expect(errors).toEqual([]);
});

test('with the keyboard: the arrows move the focus, Enter and Space mark an answer and then give it (GDD 24 AC-16, BUG-006)', async ({ page }) => {
  await plug(page);
  const errors = await start(page, 'coop');
  const press = async (key: string): Promise<void> => { await page.keyboard.press(key); await page.evaluate(() => window.game!.step(1, true)); };
  for (const key of ['Space', 'Enter']) {
    expect(await until(page, '.card .opts .opt:nth-child(2)')).toBe(true);
    const before = await page.evaluate(() => window.game!.events.filter(e => e.type === 'chose').length);
    const given = (): Promise<number> => page.evaluate(() => window.game!.events.filter(e => e.type === 'chose').length);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await press(key);
    expect(await given()).toBe(before);
    expect(await focused(page)).toMatch(/\bopt\b/);
    expect((await hints(page)).pads).toBe(0);
    await press(key);
    expect(await given()).toBe(before + 1);
    await page.evaluate(() => window.game!.step(30, false));
  }
  // At the roll, a control reached with the arrows is the one Enter presses, and only that.
  expect(await until(page, '.roll')).toBe(true);
  const rolls = (): Promise<number> => page.evaluate(() => window.game!.events.filter(e => e.type === 'rolled').length);
  await page.locator('.pausebtn').focus();
  const n = await rolls();
  for (let i = 0; i < 12 && !(await focused(page)).includes('turbo'); i++) await press('ArrowDown');
  expect(await focused(page)).toContain('turbo');
  const speed = await page.locator('.side .turbo').getAttribute('data-speed');
  await press('Enter');
  expect(await page.locator('.side .turbo').getAttribute('data-speed')).not.toBe(speed);
  expect(await rolls()).toBe(n);
  // A button the mouse has clicked does not keep Space: it rolls.
  await page.locator('.side .turbo').click();
  await page.evaluate(() => window.game!.step(1, true));
  const after = await page.locator('.side .turbo').getAttribute('data-speed');
  await press('Space');
  expect(await rolls()).toBe(n + 1);
  expect(await page.locator('.side .turbo').getAttribute('data-speed')).toBe(after);
  expect(errors).toEqual([]);
});

/** The controls of the screen on top that the d-pad does not reach from where it starts. */
const lost = (page: Page): Promise<string[]> => page.evaluate(() => {
  const w = window as unknown as PadWindow;
  const top = [...document.querySelectorAll<HTMLElement>('.screen, .lookpanel')].filter(e => e.getClientRects().length > 0).at(-1) ?? document.querySelector<HTMLElement>('.hud')!;
  const all = (): HTMLElement[] => [...top.querySelectorAll<HTMLElement>('button, select, input, a[href], summary, [tabindex="0"]')].filter(e => e.getClientRects().length > 0 && !(e as HTMLButtonElement).disabled && getComputedStyle(e).visibility !== 'hidden');
  w.tap(13);
  const seen = new Set<Element>([document.activeElement!]), todo = [document.activeElement as HTMLElement];
  while (todo.length) {
    const from = todo.pop()!;
    // Left and right on a slider, a list or a number change it: the way out is up or down.
    const holds = from.matches('select, input[type="range"], input[type="number"], input[type="time"]');
    for (const d of holds ? [12, 13] : [12, 13, 14, 15]) {
      from.focus({ preventScroll: true });
      // A panel with more to read scrolls first.
      for (let i = 0; i < 40 && document.activeElement === from; i++) { w.tap(d); if (d > 13) break; }
      const at = document.activeElement as HTMLElement;
      if (!seen.has(at)) { seen.add(at); todo.push(at); }
    }
  }
  return all().filter(e => !seen.has(e)).map(e => `${e.tagName}.${e.className} ${e.getAttribute('aria-label') ?? e.textContent!.trim().slice(0, 30)}`);
});

test.describe('every screen', () => {
test.use({ locale: 'it-IT' });
for (const [name, width, height] of [['a desktop', 1280, 720], ['a handheld', 853, 480], ['a phone', 390, 844]] as const) {
  test(`the d-pad reaches every control of every screen on ${name} (GDD 24 AC-17)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await plug(page);
    await open(page, 'manual=1&cheap=1&seed=4&ai=3&scene=menu');
    await tap(page, B.down);
    const found: Record<string, string[]> = { menu: await lost(page) };
    await page.evaluate(() => window.game!.step(2, true));
    await page.screenshot({ path: `${EVIDENCE}/pad-menu-${name.slice(2)}-2026-12-26.png` });
    await reach(page, '.mainmenu .tooptions');
    await tap(page, B.a);
    found.options = await lost(page);
    await tap(page, B.b, B.start);
    expect(await scene(page)).toBe('pick');
    found.picker = await lost(page);
    await tap(page, B.start);
    await expect(page.locator('.lobby .seat').first()).toBeVisible();
    found.lobby = await lost(page);
    await page.evaluate(() => window.game!.step(2, true));
    await page.screenshot({ path: `${EVIDENCE}/pad-lobby-${name.slice(2)}-2026-12-26.png` });
    await reach(page, '.lobby .seat .look');
    await tap(page, B.a);
    await expect(page.locator('.lookpanel')).toBeVisible();
    found.look = await lost(page);
    await tap(page, B.b, B.start);
    await expect.poll(async () => { await page.evaluate(() => window.game!.step(1)); return scene(page); }).toBe('play');
    await tap(page, B.start);
    await expect(page.locator('.menu')).toBeVisible();
    found.pause = await lost(page);
    await tap(page, B.b, B.view);
    await expect(page.locator('.matchinfo')).toBeVisible();
    found.info = await lost(page);
    expect(found).toEqual({ menu: [], options: [], picker: [], lobby: [], look: [], pause: [], info: [] });
  });
}
});
