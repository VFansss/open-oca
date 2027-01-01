// design/gdd/screens.md rule 5h: every menu but the main one has the same frame. "Back" is at the
// top left and the way forward, where there is one, at the bottom right; both stay on screen while
// the middle scrolls. Looked at in Italian on the screens the game is made for, by day and by night.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NARROW_PHONE, stickingOut } from '../shared/overflow';

const RELAY = 'https://rooms.test';
const URL_MENU = `${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&cheap=1&seed=7&scene=menu&relay=${encodeURIComponent(RELAY)}`;
const SCREENS = [
  { name: 'narrow', viewport: { width: NARROW_PHONE, height: 664 }, look: 'light', touch: true },
  { name: 'phone', viewport: { width: 390, height: 844 }, look: 'dark', touch: true },
  { name: 'handheld', viewport: { width: 854, height: 480 }, look: 'light', touch: false },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, look: 'dark', touch: false },
] as const;
/** A finger's width (art bible, section 7). */
const TOUCH = 44;
/** "At the edge": how far from its panel's corner a button of the frame may lie. */
const EDGE = 40;

const room = (code: string, host: string, title: string, players: number, free: number, inMatch: boolean): object =>
  ({ code, at: 1, host, ruleset: 'classic', title, players, free, inMatch, pack: { id: 'openoca', version: '1.0.0', hash: '0123456789abcdef', name: 'Il gioco dell\'oca' } });
const ROOMS = [
  room('K7Q2MF', 'Massimiliano WWW', 'Classica · Partita veloce', 3, 3, false),
  room('ABCD23', 'Bea', 'Tutti contro la volpe · Tutti per oca', 2, 1, true),
  room('WXYZ45', 'Ugo', 'L\'oca saputella · La sfida', 1, 5, false),
  room('HJKM67', 'Anna', 'La tana della volpe · Mano aperta', 4, 2, false),
];

async function openMenu(page: Page, look: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route(`${RELAY}/**`, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json',
    body: JSON.stringify({ rooms: ROOMS, playing: { rooms: 2, players: 7 } }) }));
  await page.addInitScript(ui => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, language: 'it', ui_theme: ui })), look);
  await page.goto(URL_MENU);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.evaluate(() => document.fonts.load('800 20px Nunito'));
  return errors;
}

/** The menus behind the main menu's buttons: how to get there from it, the panel, its title. */
const MENUS: readonly { name: string; open: (p: Page) => Promise<void>; panel: string; title: string; forward?: string }[] = [
  { name: 'options', open: p => p.locator('.mainmenu .tooptions').click(), panel: '.optionspanel', title: 'Opzioni' },
  { name: 'credits', open: p => p.locator('.mainmenu .tocredits').click(), panel: '.creditspanel', title: 'Crediti & Readme' },
  { name: 'loadpack', open: p => p.locator('.mainmenu .toloadpack').click(), panel: '.loadpackpanel', title: 'Carica un pack' },
  { name: 'online', open: p => p.locator('.mainmenu .toonline').click(), panel: '.online-entry', title: 'Gioca online', forward: '.create-room' },
  {
    name: 'rooms', panel: '.publicrooms', title: 'Stanze pubbliche',
    open: async p => {
      await p.locator('.mainmenu .toonline').click();
      await p.locator('.online-entry .open-lobbies').click();
      await p.locator('.publicrooms .minebox').uncheck();
      await expect(p.locator('.publicrooms .pubroom')).toHaveCount(ROOMS.length);
    },
  },
];

for (const s of SCREENS) {
  test.describe(`on a ${s.name}`, () => {
    test.use({ viewport: s.viewport, ...(s.touch ? { hasTouch: true, isMobile: true } : {}) });
    for (const m of MENUS) {
      test(`${m.name}: Back at the top left, the way forward at the bottom right, both always there (GDD 22 rule 5h, AC-18)`, async ({ page }) => {
        const errors = await openMenu(page, s.look);
        await m.open(page);
        const panel = page.locator(m.panel), back = panel.locator('.back');
        await expect(panel.locator('h1')).toHaveText(m.title);
        await expect(back).toHaveAccessibleName('Indietro');
        await page.screenshot({ path: `production/qa/evidence/framed-${m.name}-${s.name}-2026-12-28.png` });
        for (const at of ['top', 'end'] as const) {
          await panel.evaluate((e, end) => { e.scrollTop = end ? e.scrollHeight : 0; }, at === 'end');
          const box = (await panel.boundingBox())!, b = (await back.boundingBox())!;
          expect(b.x - box.x, `${at}: Back at the left`).toBeLessThanOrEqual(EDGE);
          expect(b.y - box.y, `${at}: Back at the top`).toBeLessThanOrEqual(EDGE);
          expect(b.y).toBeGreaterThanOrEqual(0);
          expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(TOUCH);
          if (m.forward) {
            const f = (await panel.locator(m.forward).boundingBox())!;
            expect(box.x + box.width - f.x - f.width, `${at}: forward at the right`).toBeLessThanOrEqual(EDGE);
            expect(box.y + box.height - f.y - f.height, `${at}: forward at the bottom`).toBeLessThanOrEqual(EDGE);
            expect(f.y + f.height).toBeLessThanOrEqual(s.viewport.height);
          }
        }
        if (await panel.evaluate(e => e.scrollHeight > e.clientHeight + 1)) {
          await page.screenshot({ path: `production/qa/evidence/framed-${m.name}-end-${s.name}-2026-12-28.png` });
        }
        // Keys are named to who has them, not to a finger.
        await expect(panel.locator('.help .bykeys:visible, kbd:visible')).toHaveCount(s.touch ? 0 : await panel.locator('.help .bykeys, kbd').count());
        expect(await stickingOut(page, m.name)).toEqual([]);
        await back.click();
        await expect(page.locator(m.name === 'rooms' ? '.online-entry' : '.mainmenu')).toBeVisible();
        expect(errors).toEqual([]);
      });
    }
  });
}

for (const s of SCREENS) {
  test.describe(`over a match, on a ${s.name}`, () => {
    test.use({ viewport: s.viewport, actionTimeout: 5000 });
    test('the options opened from the pause lie over all of the table: nothing covers a control (GDD 22 rule 5h)', async ({ page }) => {
      const errors = await openMenu(page, s.look);
      await page.goto(URL_MENU.replace('scene=menu', 'scene=lobby'));
      await page.locator('.lobby .start').click();
      await expect.poll(() => page.evaluate(() => { window.game!.step(30, false); return window.game!.scene; })).toBe('play');
      await page.evaluate(() => { window.game!.step(300, false); });
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.game!.step(1, true));
      await page.locator('.menu button', { hasText: 'Opzioni' }).click();
      const covered = await page.locator('.optionspanel').evaluate(p => [...p.querySelectorAll<HTMLElement>('button, input, select')].flatMap(e => {
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return top && (e.contains(top) || top.closest('label')?.contains(e)) ? [] : [`${e.tagName} ${e.className} ${e.dataset.kind ?? ''} under ${top?.className}`];
      }));
      expect(covered).toEqual([]);
      await page.locator('.optionspanel').evaluate(p => { p.scrollTop = 0; });
      await page.evaluate(() => window.game!.step(1, true));
      await page.screenshot({ path: `production/qa/evidence/framed-options-pause-${s.name}-2026-12-28.png` });
      expect(errors).toEqual([]);
    });
  });
}
