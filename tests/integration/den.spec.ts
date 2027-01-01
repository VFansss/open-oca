// "The fox's den" (design/gdd/card-mode.md, GDD 36): the hand opens as a fan and a card is played
// with two taps or two keys, its die rolls by itself, the rage burns, the fox falls, and whoever
// arrives loses for everybody. Evidence for rules 7, 9–13.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NARROW_PHONE } from '../shared/overflow';
import { FONT_STACKS } from '../../src/ui/theme-css';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DAY = '2026-12-25';
/** The cards still move when the match stops stepping: they settle before the picture. */
const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `production/qa/evidence/den-${name}-${DAY}.png` });
};

interface DenCard { option: number; resting: boolean; loses: number[]; wins: number[] }
interface DenState { scene: string; humanTurn: boolean; enemyLife: number; rage: Record<string, number>; hand: { up: number | null; fury: number; cards: DenCard[] } | null }

/** What a check changes of the den, so that it comes to its point at once: the balance is the simulation's (AC-10). */
interface Changes { life?: number; rage?: number; seats?: number; /** Every tile between the ends is this one. */ tile?: string }

async function open(page: Page, o: Changes = {}, settings: Record<string, unknown> = {}, query = 'ai=2'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ...s })), settings);
  await page.addInitScript(c => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files), path = 'attributes/den.json';
      const list = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { id: string; initial?: number; by_players?: number[] }[];
      for (const a of list) {
        if (a.id === 'life' && c.life !== undefined) a.by_players = a.by_players!.map(() => c.life!);
        if (a.id === 'rage' && c.rage !== undefined) a.initial = c.rage;
      }
      out.set(path, new TextEncoder().encode(JSON.stringify(list)));
      if (c.tile !== undefined) {
        const at = 'boards/den-40.json';
        const board = JSON.parse(new TextDecoder().decode(out.get(at)!)) as { length: number; tiles: Record<string, { type: string }> };
        for (let i = 1; i < board.length; i++) board.tiles[i] = { type: c.tile };
        out.set(at, new TextEncoder().encode(JSON.stringify(board)));
      }
      return out;
    };
  }, o);
  await page.goto(build(`manual=1&cheap=1&lang=en&scene=menu&seed=7&${query}`));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** From the main menu to the den: Local match, the Mode, its Ruleset, Next, Start. */
async function startDen(page: Page, ruleset = 'Open hand', mode = "The fox's den"): Promise<void> {
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-mode', { hasText: mode }).click();
  await page.locator('.picker .pick-ruleset', { hasText: ruleset }).click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
}

const state = (page: Page): Promise<DenState> => page.evaluate(() => window.game!.state as unknown as DenState);

/** Steps until the fan is open for the player here. */
function toHand(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 12000; n++) {
      if ((g.state as unknown as DenState).hand) { g.step(20); return true; }
      if (g.scene !== 'play') return false;
      g.step(1, false);
    }
    return false;
  });
}

/** Plays to the end, always the last card that can be played (Charge when it is there); how it ended. */
function playOut(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 60000; n++) {
      if (g.scene === 'results') { g.step(60); return true; }
      const h = (g.state as unknown as DenState).hand;
      if (h) g.press(`Digit${h.cards.filter(c => !c.resting).at(-1)!.option + 1}`);
      g.step(1, false);
    }
    return false;
  });
}

test('two taps play a card, and its die rolls by itself (GDD 36 rules 9-10)', { tag: '@ci' }, async ({ page }) => {
  const errors = await open(page);
  await startDen(page);
  expect(await toHand(page)).toBe(true);
  const cards = page.locator('.hand .pcard');
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.enemy .life .n')).toHaveText('135/135');
  await shot(page, 'fan');
  await cards.nth(1).click();
  await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect((await state(page)).hand!.up).toBe(1);
  await cards.nth(0).click(); // another card is raised instead, nothing is played
  expect((await state(page)).hand!.up).toBe(0);
  await cards.nth(1).click();
  await shot(page, 'raised');
  await cards.nth(1).click();
  await page.evaluate(() => window.game!.step(2));
  await expect(page.locator('.hand')).toHaveClass(/hidden/);
  await expect(page.locator('.played .nm')).toHaveText('Peck');
  // Nothing more is pressed: the die, the blow, then the steps.
  await page.evaluate(() => { const g = window.game!; for (let n = 0; n < 600 && !g.events.some(e => (e as { type: string }).type === 'strike'); n++) g.step(1, false); });
  const strike = await page.evaluate(() => window.game!.events.find(e => (e as { type: string }).type === 'strike') as unknown as { damage: number; steps: number; total: number });
  expect(strike.damage).toBe(strike.total);
  expect(strike.steps).toBe(strike.total);
  // The next hand: the card played lies face down and does not answer.
  expect(await toHand(page)).toBe(true);
  await expect(cards.nth(1)).toBeDisabled();
  await page.evaluate(() => { const g = window.game!; g.press('Digit2'); g.step(2); });
  expect((await state(page)).hand!.up).toBeNull();
  await shot(page, 'resting');
  expect(errors).toEqual([]);
});

test('the keyboard raises, lowers and plays a card (GDD 36 rule 9)', async ({ page }) => {
  const errors = await open(page);
  await startDen(page);
  expect(await toHand(page)).toBe(true);
  const press = (code: string): Promise<void> => page.evaluate(k => { const g = window.game!; g.press(k); g.step(2); }, code);
  await press('Digit3');
  expect((await state(page)).hand!.up).toBe(2);
  await press('Escape'); // lowers the card, does not pause
  expect((await state(page)).hand!.up).toBeNull();
  await press('Enter');
  expect((await state(page)).hand!.up).toBe(0);
  await press('Enter');
  expect((await state(page)).hand).toBeNull();
  const chose = await page.evaluate(() => window.game!.events.filter(e => (e as { type: string }).type === 'chose').at(-1));
  expect(chose).toMatchObject({ option: 0 });
  expect(errors).toEqual([]);
});

test('with the counted hand a used card is gone from the fan (GDD 36 rule 5)', async ({ page }) => {
  const errors = await open(page);
  await startDen(page, 'Counted hand');
  expect(await toHand(page)).toBe(true);
  await page.evaluate(() => { const g = window.game!; g.press('Digit1'); g.step(1); g.press('Digit1'); g.step(1); });
  expect(await toHand(page)).toBe(true);
  await expect(page.locator('.hand .pcard .nm')).toHaveText(['Peck', 'Charge']);
  await shot(page, 'counted');
  expect(errors).toEqual([]);
});

test('at 3 Rage the pawn burns and the blow counts double (GDD 36 rule 7)', async ({ page }) => {
  const errors = await open(page, { rage: 3 }, { lobby: { seats: [{ kind: 'human' }] } }, 'ai=0');
  await startDen(page);
  expect(await toHand(page)).toBe(true);
  const s = await state(page);
  expect(s.hand!.fury).toBe(2);
  expect(Object.values(s.rage)[0]).toBe(1);
  await expect(page.locator('.hand')).toHaveClass(/fury/);
  await shot(page, 'fury');
  await page.evaluate(() => { const g = window.game!; g.press('Digit2'); g.step(1); g.press('Digit2'); for (let n = 0; n < 600 && !g.events.some(e => (e as { type: string }).type === 'strike'); n++) g.step(1, false); });
  const strike = await page.evaluate(() => window.game!.events.find(e => (e as { type: string }).type === 'strike') as unknown as { damage: number; steps: number; total: number });
  expect(strike.damage).toBe(strike.total * 2);
  expect(strike.steps).toBe(strike.total);
  expect(errors).toEqual([]);
});

test('on a phone the played card and what it did stay on the screen, in Italian too (GDD 36 rule 10)', async ({ page }) => {
  const errors = await open(page, { rage: 3 }, { language: 'it', lobby: { seats: [{ kind: 'human' }] } }, 'ai=0');
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-mode', { hasText: 'La tana della volpe' }).click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  expect(await toHand(page)).toBe(true);
  await page.evaluate(() => { const g = window.game!; g.press('Digit2'); g.step(1); g.press('Digit2'); for (let n = 0; n < 600 && !g.events.some(e => (e as { type: string }).type === 'strike'); n++) g.step(1, false); });
  await page.evaluate(() => window.game!.step(45));
  for (const width of [NARROW_PHONE, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(page.locator('.played .fire')).toHaveText('In fiamme! ×2');
    await page.waitForTimeout(300); // the card's landing is CSS
    const out = await page.locator('.played :is(.pcard, .by, .did span), .die').evaluateAll(all => all.map(e => ({ of: e.className, b: e.getBoundingClientRect() }))
      .filter(({ b }) => b.left < 0 || b.right > innerWidth).map(({ of, b }) => `${of} ${Math.round(b.left)}..${Math.round(b.right)}`));
    expect(out, `${width} px`).toEqual([]);
    if (width === NARROW_PHONE) await shot(page, 'fury-phone-307-it');
  }
  expect(errors).toEqual([]);
});

test('the fox falls on the last blow and the team wins (GDD 36 rules 1, 12-13)', async ({ page }) => {
  const errors = await open(page, { life: 9 });
  await startDen(page);
  expect(await toHand(page)).toBe(true);
  // Before choosing, a card says the rolls that end it.
  expect((await state(page)).hand!.cards[2].wins).toEqual([5, 6]);
  await expect(page.locator('.pcard .odds .win')).toHaveText('5, 6: you win');
  await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 20000 && (g.state as unknown as DenState).enemyLife > 0; n++) {
      const h = (g.state as unknown as DenState).hand;
      if (h) g.press(`Digit${h.cards.filter(c => !c.resting).at(-1)!.option + 1}`);
      g.step(1, false);
    }
    g.step(75);
  });
  expect((await state(page)).enemyLife).toBe(0);
  await shot(page, 'fox-down');
  expect(await playOut(page)).toBe(true);
  await expect(page.locator('.results')).toContainText('The fox is down');
  await shot(page, 'won');
  // A team's win is everybody's: each seat has its cup, in the results and back in the lobby (GDD 31 rule 13).
  await expect(page.locator('.results .wins')).toHaveText(['🏆 1', '🏆 1', '🏆 1']);
  await page.locator('.results .tolobby').click();
  await expect(page.locator('.lobby .seat .wins')).toHaveText(['🏆 1', '🏆 1', '🏆 1']);
  await page.evaluate(() => window.game!.step(20));
  await page.screenshot({ path: 'production/qa/evidence/den-lobby-cups-2026-12-28.png' });
  expect(errors).toEqual([]);
});

test('charging on, somebody arrives and everybody loses (GDD 36 rules 1, 11, 13)', async ({ page }) => {
  const errors = await open(page);
  await startDen(page);
  expect(await playOut(page)).toBe(true);
  const result = await page.evaluate(() => window.game!.events.find(e => (e as { type: string }).type === 'teamResult'));
  expect(result).toMatchObject({ won: false });
  await shot(page, 'lost');
  await page.locator('.results .tolobby').click();
  await expect(page.locator('.lobby .seat').first()).toBeVisible();
  await expect(page.locator('.lobby .wins')).toHaveCount(0); // a lost match gives no cup
  expect(errors).toEqual([]);
});

/** Plays Peck or the first ready card until the screen says the fox is held, or no longer says it. */
function playUntilHeld(page: Page, held: boolean): Promise<boolean> {
  return page.evaluate(wanted => {
    const g = window.game!;
    for (let n = 0; n < 20000; n++) {
      const label = document.querySelector('.enemy .held');
      if (label && label.classList.contains('hidden') !== wanted) { g.step(2); return true; }
      const h = (g.state as unknown as DenState).hand;
      if (h) g.press(`Digit${(h.cards.find(c => c.option === 1 && !c.resting) ?? h.cards.find(c => !c.resting)!).option + 1}`);
      g.step(1, false);
    }
    return false;
  }, held);
}

for (const [size, viewport, look] of [['desktop', { width: 1280, height: 720 }, 'light'], ['phone', { width: 307, height: 683 }, 'dark'], ['handheld', { width: 853, height: 480 }, 'light']] as const) {
  test.describe(`the fox in the brambles, ${size}`, () => {
    test.use({ viewport });
    test('she is held until the attack she misses (GDD 35 rule 6b)', async ({ page }) => {
      const errors = await open(page, { tile: 'brambles', life: 900 }, { ui_theme: look, language: 'it' });
      await startDen(page, 'Mano aperta', 'La tana della volpe');
      const held = page.locator('.enemy .held');
      await expect(held).toBeHidden();
      expect(await playUntilHeld(page, true)).toBe(true);
      await expect(held).toBeVisible();
      const box = (await held.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `production/qa/evidence/den-held-${size}-2026-12-28.png` });
      expect(await playUntilHeld(page, false)).toBe(true);
      await expect(page.locator('body')).toContainText("La volpe salta l'attacco.");
      await page.screenshot({ path: `production/qa/evidence/den-missed-${size}-2026-12-28.png` });
      expect(errors).toEqual([]);
    });
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  // Playtest build of 2026-12-25: with a serif theme "2–12" ran over the card's edge.
  test('the widest numbers stay inside their half of the card, in every theme font', async ({ page }) => {
    await open(page);
    await startDen(page);
    expect(await toHand(page)).toBe(true);
    const over = await page.evaluate(fonts => {
      const card = document.querySelectorAll<HTMLElement>('.hand .pcard')[2];
      card.style.animation = 'none';
      card.style.transform = 'none';
      card.querySelectorAll('.stats b').forEach(b => { b.textContent = '4–24'; }); // a furious Charge
      const box = card.getBoundingClientRect(), middle = box.left + box.width / 2;
      return Object.entries(fonts).flatMap(([name, stack]) => {
        card.style.fontFamily = stack;
        return [...card.querySelectorAll('.stats b')].map(b => {
          const text = document.createRange();
          text.selectNodeContents(b);
          const r = text.getBoundingClientRect(), damage = !!b.closest('.dmg');
          return { name, over: Math.max(r.right - (damage ? middle : box.right), (damage ? box.left : middle) - r.left) };
        });
      }).filter(x => x.over > 0);
    }, FONT_STACKS);
    expect(over).toEqual([]);
  });
  test('the fan fits the width and is played with the thumb', async ({ page }) => {
    const errors = await open(page, {}, { ui_theme: 'dark' });
    await startDen(page);
    expect(await toHand(page)).toBe(true);
    const cards = page.locator('.hand .pcard');
    // The cards are dealt in the page's real time: measured once they are down, on the narrowest phone too.
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await cards.evaluateAll(all => Promise.all(all.flatMap(c => c.getAnimations().map(a => a.finished))));
      for (let k = 0; k < 3; k++) {
        const box = (await cards.nth(k).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.width).toBeGreaterThanOrEqual(48);
      }
    }
    await shot(page, 'phone');
    await cards.nth(0).tap();
    await cards.nth(0).tap();
    await page.evaluate(() => window.game!.step(2));
    expect((await state(page)).hand).toBeNull();
    expect(errors).toEqual([]);
  });
});
