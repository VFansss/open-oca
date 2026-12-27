// The camera's close looks in slow motion (design/gdd/camera.md, GDD 18 rule 10), on the
// single-file build: ?shots=1 asks for them in a manual check. Each shot comes, stays over the
// table and shows no edge of the world; the player who wants none, or holds the camera, has none.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NARROW_PHONE } from '../shared/overflow';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DAY = '2026-12-27';
const DESKTOP = { width: 1280, height: 720 }, PHONE = { width: NARROW_PHONE, height: 664 };
/** The default play of seed 7 with three AI players has a bankruptcy, and every match an arrival and a winner. */
const CLASSIC = 'La Classica', DEN = 'La tana della volpe';

interface Look { kind: string; holding: boolean; eye: [number, number, number]; farthest: number | null }
interface State { scene: string; humanTurn: boolean; closeLook: Look | null; hand: { cards: { option: number; resting: boolean }[] } | null }
/** A shot that was seen: its steps, and the farthest ground on screen while it held, in table radii. */
interface Seen { kind: string; steps: number; farthest: number; low: number }

async function start(page: Page, mode: string, settings: Record<string, unknown> = {}, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, language: 'it', camera_shots: 'often', ...s })), settings);
  // A den that comes to its point at once: little life, and everybody in a rage.
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files), path = 'attributes/den.json';
      const list = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { id: string; initial?: number; by_players?: number[] }[];
      for (const a of list) {
        if (a.id === 'life') a.by_players = a.by_players!.map(() => 40);
        if (a.id === 'rage') a.initial = 3;
      }
      out.set(path, new TextEncoder().encode(JSON.stringify(list)));
      return out;
    };
  });
  await page.goto(build(`manual=1&cheap=1&shots=1&scene=menu&seed=7&ai=3${query}`));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.locator('.mainmenu .newlocal').click();
  if (mode === DEN) await page.locator('.picker .pill.mode', { hasText: DEN }).click();
  await page.locator('.picker .next').click();
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  return errors;
}

/** Plays on until a shot of a kind not in `known` holds; its kind, or null when the match is over. */
function toShot(page: Page, known: readonly string[] = []): Promise<string | null> {
  return page.evaluate(seen => {
    const g = window.game!;
    for (let n = 0; n < 120000; n++) {
      const s = g.state as unknown as State;
      if (s.scene === 'results') return null;
      if (s.closeLook?.holding && !seen.includes(s.closeLook.kind)) return s.closeLook.kind;
      if (s.hand) g.press(`Digit${s.hand.cards.filter(c => !c.resting).at(-1)!.option + 1}`);
      else if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return null;
  }, known);
}

/** Lets a shot run to its end, drawing `picture` when the camera has arrived. */
async function watch(page: Page, kind: string, picture: string | null): Promise<Seen> {
  const run = (most: number): Promise<Omit<Seen, 'kind'>> => page.evaluate(n => {
    const g = window.game!, out = { steps: 0, farthest: 0, low: Infinity };
    for (; out.steps < n; out.steps++) {
      const l = (g.state as unknown as State).closeLook;
      if (!l) break;
      // Infinity, the horizon on screen, comes out of the page as null: never good.
      if (l.holding && out.steps > 30) { out.farthest = Math.max(out.farthest, l.farthest ?? Infinity); out.low = Math.min(out.low, l.eye[1]); }
      g.step(1, false);
    }
    return out;
  }, most);
  const first = await run(70);
  if (picture) {
    await page.evaluate(() => window.game!.step(0));
    await page.waitForTimeout(350);
    await page.screenshot({ path: `production/qa/evidence/shot-${kind}-${picture}-${DAY}.png` });
  }
  const rest = await run(600);
  return { kind, steps: first.steps + rest.steps, farthest: Math.max(first.farthest, rest.farthest), low: Math.min(first.low, rest.low) };
}

for (const [mode, kinds] of [[CLASSIC, ['setback', 'finish', 'victory']], [DEN, ['fury', 'fall']]] as const)
  for (const [name, size] of [['desktop', DESKTOP], ['phone-307', PHONE]] as const)
    test(`${mode}, ${name}: every shot comes, over the table and with no edge of the world in sight`, async ({ page }) => {
      await page.setViewportSize(size);
      const errors = await start(page, mode);
      const seen: Seen[] = [];
      for (let k = await toShot(page); k; k = await toShot(page, seen.map(s => s.kind))) seen.push(await watch(page, k, name));
      expect(seen.map(s => s.kind).sort()).toEqual([...kinds].sort());
      for (const s of seen) {
        expect(s.farthest, `${s.kind}: the farthest ground`).toBeGreaterThan(0);
        expect(s.farthest, `${s.kind}: the farthest ground`).toBeLessThanOrEqual(4.01); // camera_shots.view_reach
        expect(s.low, `${s.kind}: the eye's height`).toBeGreaterThanOrEqual(2.9);
        expect(s.steps, `${s.kind}: it ends`).toBeLessThan(300);
      }
      expect(await page.evaluate(() => window.game!.scene)).toBe('results');
      expect(errors).toEqual([]);
    });

for (const [name, settings, query] of [
  ['"Never"', { camera_shots: 'off' }, ''],
  ['reduced motion', { reduce_motion: 'on' }, ''],
  ['Turbo', {}, '&turbo'],
] as const)
  test(`with ${name} no shot comes in a whole match`, async ({ page }) => {
    await start(page, CLASSIC, settings);
    if (query) await page.locator('.turbo').click();
    expect(await toShot(page)).toBeNull();
    expect(await page.evaluate(() => window.game!.scene)).toBe('results');
  });

test('a drag of the camera ends the shot, and the match is at full speed again', async ({ page }) => {
  await start(page, CLASSIC);
  expect(await toShot(page)).not.toBeNull();
  await page.evaluate(() => window.game!.step(20));
  await page.mouse.move(640, 420);
  await page.mouse.down();
  await page.mouse.move(700, 420, { steps: 4 });
  await page.mouse.up();
  const look = await page.evaluate(() => { const g = window.game!; g.step(1); return (g.state as unknown as State).closeLook; });
  expect(look?.holding ?? false).toBe(false);
  expect(await page.evaluate(() => { const g = window.game!; g.step(60); return (g.state as unknown as State).closeLook; })).toBeNull();
});

test('the options offer Never, Rarely and Often, Rarely by default, and keep the choice', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.addInitScript(() => { if (!localStorage.getItem('open-oca.settings')) localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, language: 'it' })); });
  await page.goto(build('manual=1&cheap=1&scene=menu&seed=7'));
  const pick = page.locator('.shotpick select');
  const open = async (): Promise<void> => {
    await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
    await page.locator('.mainmenu .tooptions').click();
    await pick.scrollIntoViewIfNeeded();
  };
  await open();
  await expect(pick).toHaveValue('rare');
  await expect(pick.locator('option')).toHaveText(['Mai', 'Raramente', 'Spesso']);
  await page.screenshot({ path: `production/qa/evidence/shot-options-phone-307-${DAY}.png` });
  await pick.selectOption('often');
  await page.reload();
  await open();
  await expect(pick).toHaveValue('often');
});
