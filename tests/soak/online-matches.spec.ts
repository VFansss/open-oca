// Milestone 3's gate: 20 online matches with spectators, 0 desyncs. Each is a whole match of one of
// the pack's Modes through the real pages and the room server: a host, a guest who plays, one who
// watches from the start and one who comes in halfway. On the way some matches are paused for
// everyone, some have the player's page closed and opened again. At the end the four pages must have
// the same log: the chain hash and the length (ADR-0001).
import { expect, test, type Browser, type Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BunProcess } from '../../server/tests/adapters/bun-process';
import { startRelay } from '../integration/relay-server';

const MATCHES = Number(process.env.SOAK_MATCHES ?? 20);
const MODES = ['classic', 'coop', 'quiz', 'den', 'sprint'];

let server: BunProcess;
test.beforeAll(async () => { server = await startRelay(); });
test.afterAll(async () => { await server.close(); });

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}&relay=${encodeURIComponent(server.url)}`;

interface State { scene: string; hash: string | null; logLength: number; roomHold: { state: string } | null; online: { state?: string; seat?: string | null; seats?: { id: string; kind: string }[] } | null }
const state = (p: Page): Promise<State> => p.evaluate(() => window.game!.state as unknown as State);
const ready = (p: Page): Promise<void> => expect.poll(() => p.evaluate(() => typeof window.game?.step)).toBe('function');

/** A page of its own browser that goes into the room from its link. */
async function join(browser: Browser, link: string, name: string, errors: string[]): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.goto(link);
  await enter(page, name);
  return page;
}
async function enter(page: Page, name: string): Promise<void> {
  await ready(page);
  await page.locator('.join .name').fill(name);
  await page.locator('.join .go').click();
  await expect.poll(async () => (await state(page)).online?.state, { timeout: 30_000 }).not.toBe('joining');
}

/**
 * A quarter of a second of a page, at its own pace: it steps the game 40 steps at a time and lets the
 * room's messages in between; on its own turn it rolls, says OK and takes an option, not always the
 * first, so that the matches take different ways. The loop is in the page: a call for every few steps
 * costs more than the steps.
 */
const play = (p: Page, pick: number): Promise<void> => p.evaluate(async from => {
  const g = window.game!, end = performance.now() + 250;
  for (let n = from; performance.now() < end && (g.state as unknown as { scene: string }).scene === 'play'; n++) {
    g.press('Space'); g.press(`Digit${1 + n % 4}`);
    g.step(40, false);
    await new Promise(r => setTimeout(r, 0));
  }
}, pick);

for (let i = 0; i < MATCHES; i++) {
  const mode = MODES[i % MODES.length], paused = i % 4 === 1, reopened = i % 4 === 3;
  test(`match ${i + 1}, ${mode}${paused ? ', paused for everyone' : ''}${reopened ? ', the player\'s page opened again' : ''}: four pages, one log`, async ({ browser }) => {
    const errors: string[] = [];
    const host = await (await browser.newContext()).newPage();
    host.on('pageerror', e => errors.push(`host: ${e.message}`));
    await host.goto(build(`scene=online-lobby&manual=1&cheap=1&ai=2&seed=${100 + i}`));
    await ready(host);
    await expect(host.locator('.lobby .roombar .link')).toHaveValue(/#room=[2-9A-Z]{6}$/, { timeout: 30_000 });
    const link = await host.locator('.lobby .roombar .link').inputValue();
    await host.locator('.lobby .change').click();
    await host.locator(`.pill.mode[data-id="${mode}"]`).click();
    await host.locator('.picker .next').click();
    await expect(host.locator('.lobby .start')).toBeVisible();

    const player = await join(browser, link, 'Bea', errors), watcher = await join(browser, link, 'Carlo', errors);
    await player.locator('.join .sit').first().click();
    await expect.poll(async () => (await state(player)).online?.seat ?? (await state(host)).online?.seats?.some(s => s.kind === 'guest'), { timeout: 20_000 }).toBeTruthy();
    await host.locator('.lobby .start').click();
    await expect(host.locator('.countdown')).toBeVisible();
    await host.evaluate(() => window.game!.step(60 * 8, false));
    const pages = [host, player, watcher];
    for (const p of pages) await expect.poll(async () => (await state(p)).scene, { timeout: 30_000 }).toBe('play');

    let late: Page | null = null, held = !paused, back = !reopened, last = -1, still = 0;
    for (let n = 0; n < 5000; n++) {
      const all = await Promise.all(pages.map(state));
      for (const s of all.slice(1)) expect(s.online?.state).not.toBe('desync');
      if (all.every(s => s.scene === 'results')) break;
      const far = all[0].logLength;
      still = far === last ? still + 1 : 0;
      last = far;
      expect(still, `the match stands still at event ${far}`).toBeLessThan(80);
      if (!late && far > 60) { late = await join(browser, link, 'Dana', errors); pages.push(late); await expect.poll(async () => (await state(late!)).scene, { timeout: 30_000 }).toBe('play'); continue; }
      if (!held && far > 90 && all[0].scene === 'play') {
        held = true;
        await host.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(1, false); });
        await host.locator('.menu .pauseall').click();
        await host.evaluate(() => window.game!.step(30, false));
        await host.locator('.menu .resume').click();
        for (const p of pages) await p.evaluate(() => window.game!.step(60 * 5, false));
      }
      if (!back && far > 90 && all[0].scene === 'play') {
        back = true;
        await player.reload();
        await enter(player, 'Bea');
        await expect.poll(async () => (await state(player)).scene, { timeout: 30_000 }).toBe('play');
        // The room opened over the host's table when the player went away (GDD 6 rule 8): back to the match.
        await host.locator('.room .back').click();
      }
      await Promise.all(pages.map((p, k) => play(p, n + k + i)));
    }

    const ends = await Promise.all(pages.map(state));
    mkdirSync('test-results', { recursive: true });
    appendFileSync('test-results/soak.jsonl', `${JSON.stringify({ match: i + 1, mode, seed: 100 + i, paused: paused && held, reopened: reopened && back, pages: ends.length, events: ends[0].logLength, scenes: ends.map(s => s.scene), states: ends.slice(1).map(s => s.online?.state), hashes: ends.map(s => s.hash), errors })}\n`);
    expect(ends.map(s => s.scene)).toEqual(ends.map(() => 'results'));
    expect(ends).toHaveLength(4);
    expect(new Set(ends.map(s => s.hash)).size).toBe(1);
    expect(new Set(ends.map(s => s.logLength)).size).toBe(1);
    expect(held && back).toBe(true);
    expect(errors).toEqual([]);
    for (const p of pages) await p.context().close();
  });
}
