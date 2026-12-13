// Playwright: a match over the network (GDD 6, ADR-0009) between two browser contexts,
// through the real screens: the host's room writes the invite link, the guest opens it
// and gets a reply code, the host pastes it, both play to the results on one chain hash.
// No server: the offer travels in the link, the answer back by hand; `?ice=none` uses only
// this machine's addresses (no STUN), so the check runs offline.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { firefox } from 'playwright-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DAY = '2026-12-13';
const shot = (name: string): string => `production/qa/evidence/${name}-${DAY}.png`;

interface Online { role: string; ready?: boolean; state?: string; seats?: { id: string; state: string; status: string; link: string | null }[]; reply?: string | null }
interface State { scene: string; hash: string | null; online: Online | null; match: { phase: string } | null }

const state = (p: Page): Promise<State> => p.evaluate(() => window.game!.state as unknown as State);

/** Collects page errors, so a silent failure on either side fails the check. */
function errorsOf(p: Page): string[] {
  const errors: string[] = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

/** Steps a page and presses the keys of a human who rolls, picks the first option and says OK. */
const play = (p: Page): Promise<void> => p.evaluate(() => {
  const g = window.game!;
  g.press('Space'); g.press('Digit1'); g.press('Enter');
  g.step(20, false);
});

/** The whole match through the screens; the guest in `guestBrowser`. Screenshots only with `shots`. */
async function onlineMatch(browser: Browser, guestBrowser: Browser, shots: boolean): Promise<void> {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guestCtx = await guestBrowser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage(), guest = await guestCtx.newPage();
  const hostErrors = errorsOf(host), guestErrors = errorsOf(guest);

  // The host's lobby: seat 1 cycles AI → online; the third seat stays an AI.
  await host.goto(build('scene=online-lobby&manual=1&ai=2&ice=none&seed=11&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await host.locator('.seat .kind[data-i="1"]').click();
  await expect(host.locator('.seat .kind[data-i="1"]')).toHaveText('Online');
  await host.locator('.lobby .start').click();
  await expect(host.locator('.room')).toBeVisible();
  await expect(host.locator('.room .start')).toBeDisabled(); // GDD 6: not before every guest is in
  const link = await expect.poll(() => host.locator('.room .link').inputValue(), { timeout: 20_000 }).toMatch(/#join=a[A-Za-z0-9_-]+$/)
    .then(() => host.locator('.room .link').inputValue());
  if (shots) await host.screenshot({ path: shot('online-host-room') });

  // The guest opens the link and gets its reply code.
  await guest.goto(link);
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(guest.locator('.join .replycode')).not.toHaveValue('', { timeout: 20_000 });
  await guest.locator('.join .name').fill('Bea');
  await guest.locator('.join .name').dispatchEvent('change');
  const reply = await guest.locator('.join .replycode').inputValue();
  expect(reply).toMatch(/^a[A-Za-z0-9_-]+$/);
  if (shots) await guest.screenshot({ path: shot('online-guest-reply') });

  // The host pastes the reply: the channel opens, the guest says hello and names its seat.
  await host.locator('.room .reply[data-i="1"]').fill(reply);
  await host.locator('.room .connect[data-i="1"]').click();
  await expect.poll(async () => (await state(host)).online?.ready, { timeout: 20_000 }).toBe(true);
  await expect(host.locator('.room .seat.online .who')).toHaveText('Bea');
  await expect(host.locator('.room .start')).toBeEnabled();
  expect((await state(guest)).online?.state).toBe('room');
  // The host's seat, left as "You" in the lobby, is "Host" to the guest.
  await expect(guest.locator('.join .seats')).toContainText('Host');
  await expect(guest.locator('.join .seats')).toBeVisible();
  if (shots) await guest.screenshot({ path: shot('online-guest-room') });

  // The match: both play their own seat until the results.
  await host.locator('.room .start').click();
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  let midShot = false;
  for (let i = 0; i < 6000; i++) {
    const [h, g] = await Promise.all([state(host), state(guest)]);
    if (h.scene === 'results' && g.scene === 'results') break;
    expect(g.online?.state).not.toBe('desync');
    if (shots && !midShot && i === 40) { await guest.screenshot({ path: shot('online-guest-table') }); midShot = true; }
    await Promise.all([play(host), play(guest)]);
  }
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect(h.scene).toBe('results');
  expect(g.scene).toBe('results');
  expect(g.online?.state).toBe('playing');
  expect(g.hash).toBe(h.hash); // ADR-0001: one log on both peers
  if (shots) await guest.screenshot({ path: shot('online-guest-results') });
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guestCtx.close();
}

test('a host and a guest on two browsers play a match from an invite link and end on the same hash', async ({ browser }) => {
  test.setTimeout(240_000);
  await onlineMatch(browser, browser, true);
});

// ADR-0001 across engines, over a real connection: a Chromium host and a Firefox guest.
test('a Chromium host and a Firefox guest play a match and end on the same hash', async ({ browser }) => {
  test.skip(!existsSync(firefox.executablePath()), 'Firefox not installed (npx playwright install firefox)');
  test.setTimeout(300_000);
  const ff = await firefox.launch({ executablePath: firefox.executablePath(), args: [], firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false } });
  try { await onlineMatch(browser, ff as unknown as Browser, false); } finally { await ff.close(); }
});

/** A guest opens `link` in a fresh context; the host pastes its reply on seat 1. Returns the guest page. */
async function joinSeat1(host: Page, browser: Browser, link: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await ctx.newPage();
  await guest.goto(link);
  await expect(guest.locator('.join .replycode')).not.toHaveValue('', { timeout: 20_000 });
  await host.locator('.room .reply[data-i="1"]').fill(await guest.locator('.join .replycode').inputValue());
  await host.locator('.room .connect[data-i="1"]').click();
  return guest;
}

const inviteOf = async (host: Page): Promise<string> => {
  await expect(host.locator('.room .link[data-i="1"]')).toHaveValue(/#join=a/, { timeout: 20_000 });
  return host.locator('.room .link[data-i="1"]').inputValue();
};

// GDD 6, rule 7: a guest who leaves comes back on the same seat, where the match is.
test('a guest who leaves mid-match gets a new invite from the room and catches up', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&ice=none&seed=5&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await host.locator('.seat .kind[data-i="1"]').click();
  await host.locator('.lobby .start').click();
  let guest = await joinSeat1(host, browser, await inviteOf(host));
  await expect.poll(async () => (await state(host)).online?.ready, { timeout: 20_000 }).toBe(true);
  await host.locator('.room .start').click();
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  for (let i = 0; i < 30; i++) await Promise.all([play(host), play(guest)]);

  // The guest's browser goes away: the host's room comes up over the match, with a new invite.
  await guest.context().close();
  await expect.poll(async () => (await state(host)).online?.seats?.find(s => s.id === 'p1')?.state, { timeout: 30_000 }).toBe('away');
  await host.evaluate(() => window.game!.step(1, true));
  await expect(host.locator('.room .reinvite')).toBeVisible();
  // A guest who never typed a name keeps the lobby's seat name, never "You".
  await expect(host.locator('.room .seat.online .who')).toHaveText('Bruna');
  await host.screenshot({ path: shot('online-host-guest-left') });
  await host.locator('.room .reinvite').click();
  guest = await joinSeat1(host, browser, await inviteOf(host));
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  const [h0, g0] = await Promise.all([state(host), state(guest)]);
  expect(g0.hash).toBe(h0.hash); // the replica starts where the host's match is
  await host.locator('.room .back').click(); // "Back to the match"

  for (let i = 0; i < 6000; i++) {
    const [h, g] = await Promise.all([state(host), state(guest)]);
    if (h.scene === 'results' && g.scene === 'results') break;
    await Promise.all([play(host), play(guest)]);
  }
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect([h.scene, g.scene]).toEqual(['results', 'results']);
  expect(g.hash).toBe(h.hash);
  expect(hostErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
});

test('a broken invite link says so and offers the way back', async ({ page }) => {
  await page.goto(build('manual=1&ice=none&lang=en') + '#join=aNotARealCode');
  await expect(page.locator('.join .bad')).toHaveText(/broken or incomplete/, { timeout: 20_000 });
  await page.locator('.join .back').click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('menu');
});
