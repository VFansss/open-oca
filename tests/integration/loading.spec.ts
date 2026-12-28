// The loading screen and what the web page downloads before the main menu (design/gdd/screens.md
// rule 2, performance.md rule 6, audio.md rule 2). The other checks open the one-file build from
// disk; this one serves the folder build, as the site does, and can slow the game's file down.
import { expect, test, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { PINNED_COOP_SEED7_HASH, PINNED_SEED7_HASH } from '../shared/pinned';

const DAY = '2026-12-28';
/** GDD 27 rule 6: what the page downloads before the main menu, with gzip. */
const MAX_START_BYTES = 3 * 1024 * 1024;
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2', ogg: 'audio/ogg', mp3: 'audio/mpeg' };

/** The folder build on a port, and how it answers for the game's file. */
class Site {
  /** Every file asked for, in order; `js 304` when the browser already had the game's file. */
  asked: string[] = [];
  mode: 'whole' | 'halves' | 'missing' = 'whole';
  /** Sends the second half of the game's file (`halves`). */
  release: () => void = () => {};
  private readonly server: Server;

  constructor(private readonly root: string) {
    this.server = createServer((req, res) => {
      const path = (req.url ?? '/').split('?')[0], name = path === '/' ? 'index.html' : path.slice(1), ext = name.split('.').at(-1)!;
      const js = ext === 'js';
      if (js && this.mode === 'missing') { this.asked.push(name); res.statusCode = 404; res.end(); return; }
      let body: Buffer;
      try { body = readFileSync(join(this.root, name)); } catch { res.statusCode = 404; res.end(); return; }
      res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('ETag', `"${body.length}"`);
      if (req.headers['if-none-match'] === `"${body.length}"`) { this.asked.push(`${ext} 304`); res.statusCode = 304; res.end(); return; }
      this.asked.push(name);
      if (js && this.mode === 'halves') {
        const half = body.length >> 1;
        res.write(body.subarray(0, half));
        this.release = () => res.end(body.subarray(half));
        return;
      }
      res.end(body);
    });
  }
  async open(): Promise<string> {
    await new Promise<void>(done => this.server.listen(0, '127.0.0.1', done));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/`;
  }
  close(): void { this.server.closeAllConnections(); this.server.close(); }
}

const OUT = resolve(`test-results/web-${process.pid}`);
let site: Site, url = '';
test.beforeAll(async () => { await build({ logLevel: 'silent', build: { outDir: OUT, emptyOutDir: true } }); });
test.beforeEach(async () => { site = new Site(OUT); url = await site.open(); });
test.afterEach(() => site.close());

const errorsOf = (page: Page): string[] => { const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); return errors; };
const settings = (page: Page, s: object): Promise<void> => page.addInitScript(v => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ...v })), s);
const barColour = (page: Page): Promise<string> => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content);
const part = async (page: Page): Promise<number> => Number(await page.locator('#loading .bar').getAttribute('aria-valuenow'));

test('the main menu comes after at most 3 MB, with no music among them, and the game is the same as in one file (GDD 27 AC-01b)', { tag: '@ci' }, async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(`${url}?manual=1&cheap=1&scene=menu`);
  await expect(page.locator('.mainmenu')).toBeVisible();
  await expect(page.locator('#loading')).toHaveCount(0);
  const files = site.asked.filter(f => !f.endsWith(' 304'));
  expect(files.filter(f => /\.(ogg|mp3)$/.test(f))).toEqual([]);
  expect(files.filter(f => f.endsWith('.js'))).toHaveLength(1); // downloaded once, though the bar reads it and the page runs it
  expect(files.reduce((sum, f) => sum + gzipSync(readFileSync(join(OUT, f))).length, 0)).toBeLessThanOrEqual(MAX_START_BYTES);
  // The pack's hash counts a track's length: it must not change with the tracks outside the page.
  expect(await page.evaluate(() => window.game!.check.matchHash(7))).toBe(PINNED_SEED7_HASH);
  expect(await page.evaluate(() => window.game!.check.coopHash(7))).toBe(PINNED_COOP_SEED7_HASH);
  expect(errors).toEqual([]);
});

for (const [name, viewport, look] of [['phone-307-light', { width: 307, height: 683 }, 'light'], ['phone-360-dark', { width: 360, height: 740 }, 'dark'], ['handheld', { width: 853, height: 480 }, 'light'], ['desktop', { width: 1280, height: 720 }, 'dark']] as const) {
  test(`the loading screen counts the download, ${name} (GDD 22 rule 2)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await settings(page, { language: 'it', ui_theme: look });
    site.mode = 'halves';
    await page.goto(`${url}?cheap=1`, { waitUntil: 'commit' });
    await expect(page.locator('#loading p')).toHaveText('Carico il gioco… 40%');
    expect(await part(page)).toBe(40);
    expect(await barColour(page)).toBe(look === 'dark' ? '#2b2433' : '#fffaf2');
    await expect(page.locator('#loading button')).toBeHidden();
    for (const box of [await page.locator('#loading .name').boundingBox(), await page.locator('#loading .bar').boundingBox()]) {
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300); // the bar slides for a quarter of a second
    await page.screenshot({ path: `production/qa/evidence/loading-${name}-${DAY}.png` });
    site.mode = 'whole';
    site.release();
    await expect(page.locator('.mainmenu')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#loading')).toHaveCount(0);
    expect(await barColour(page)).not.toBe('#fffaf2'); // the sky of the table now
  });
}

test('when the game does not come the screen says so, and "Try again" loads it (GDD 22 AC-17)', { tag: '@ci' }, async ({ page }) => {
  await page.setViewportSize({ width: 307, height: 683 });
  await settings(page, { language: 'it', ui_theme: 'light' });
  site.mode = 'missing';
  await page.goto(`${url}?manual=1&cheap=1&scene=menu`);
  await expect(page.locator('#loading p')).toHaveText('Il gioco non si è caricato. Controlla la connessione.');
  await expect(page.locator('#loading .bar')).toBeHidden();
  await page.screenshot({ path: `production/qa/evidence/loading-failed-phone-${DAY}.png` });
  site.mode = 'whole';
  await page.locator('#loading button', { hasText: 'Riprova' }).click();
  await expect(page.locator('.mainmenu')).toBeVisible({ timeout: 20_000 });
});

test('the music on, only the track of the theme on screen is downloaded, and it plays (GDD 23 AC-12)', async ({ page }) => {
  await page.goto(`${url}?manual=1&cheap=1&scene=menu&music=1`);
  const music = (): Promise<{ title: string; playing: boolean } | null> => page.evaluate(() => (window.game!.state as { music: { title: string; playing: boolean } | null }).music);
  await expect(page.locator('.mainmenu')).toBeVisible();
  await expect.poll(music).toMatchObject({ title: 'Town Theme RPG', playing: false });
  await page.mouse.click(4, page.viewportSize()!.height - 4);
  await expect.poll(music).toMatchObject({ title: 'Town Theme RPG', playing: true });
  expect(site.asked.filter(f => /\.(ogg|mp3)$/.test(f)).map(f => f.replace(/^.*\/|-[\w-]{8}\./g, m => (m.endsWith('.') ? '.' : '')))).toEqual(['town-theme-rpg.mp3']);
});

test('with the music at zero no track is downloaded, until it is turned up (GDD 23 AC-12)', async ({ page }) => {
  await settings(page, { music_volume: 0 });
  await page.goto(`${url}?manual=1&cheap=1&scene=menu&music=1`);
  await expect(page.locator('.mainmenu')).toBeVisible();
  await page.mouse.click(4, page.viewportSize()!.height - 4);
  await page.waitForTimeout(500);
  expect(site.asked.filter(f => /\.(ogg|mp3)$/.test(f))).toEqual([]);
  await page.locator('.mainmenu .musicbtn').click();
  await page.locator('.mainmenu .musicpop input').fill('50');
  await expect.poll(() => site.asked.filter(f => /\.(ogg|mp3)$/.test(f)).length).toBe(1);
});
