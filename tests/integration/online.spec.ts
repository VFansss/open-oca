// Playwright: a match over the network (GDD 6, ADR-0009) between two browser contexts,
// through the real screens: the host's lobby is the room; "Invite a friend" writes a link, the
// guest opens it and gets a reply code, the host pastes it; the guest takes a seat (or the host
// gives it one), and both play to the results on one chain hash.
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

interface RoomSeat { id: string; name: string; kind: string; guest: string | null; away: boolean; wins: number; playing: boolean }
interface Online { role: string; state?: string; seat?: string | null; seats?: RoomSeat[]; present?: { id: string; name: string }[] }
interface State { scene: string; hash: string | null; online: Online | null; match: { phase: string; players?: { id: string; pos: number }[] } | null; wins: Record<string, number> }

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
  // On the results Enter would go back to the lobby, and from there start a new match: stop there.
  if ((g.state as { scene: string }).scene === 'results') return;
  g.press('Space'); g.press('Digit1'); g.press('Enter');
  g.step(20, false);
});

/** The room's newest invite link, once written (GDD 6 rule 4b: "Invite a friend"). */
async function newInvite(host: Page, where: string): Promise<string> {
  await host.locator(`${where} .invitebtn`).click();
  const link = host.locator(`${where} .invitecard .link`).last();
  await expect(link).toHaveValue(/#join=a[A-Za-z0-9_-]+$/, { timeout: 20_000 });
  return link.inputValue();
}

/** A guest opens `link` in `browser`, names itself, and the host pastes its reply: it is in the room. */
async function joinRoom(host: Page, where: string, browser: Browser, link: string, name: string | null, shots = false): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await ctx.newPage();
  await guest.goto(link);
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(guest.locator('.join .replycode')).not.toHaveValue('', { timeout: 20_000 });
  if (name) {
    await guest.locator('.join .name').fill(name);
    await guest.locator('.join .name').dispatchEvent('change');
  }
  const reply = await guest.locator('.join .replycode').inputValue();
  expect(reply).toMatch(/^a[A-Za-z0-9_-]+$/);
  if (shots) await guest.screenshot({ path: shot('online-guest-reply') });
  await host.locator(`${where} .invitecard .reply`).last().fill(reply);
  await host.locator(`${where} .invitecard .connect`).last().click();
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).not.toBe('joining');
  return guest;
}

/** Both pages play their own seats until both show the results; the guest never leaves the host's log. */
async function playOut(host: Page, guest: Page, onStep: (i: number) => Promise<void> = async () => {}): Promise<void> {
  for (let i = 0; i < 6000; i++) {
    const [h, g] = await Promise.all([state(host), state(guest)]);
    if (h.scene === 'results' && g.scene === 'results') break;
    expect(g.online?.state).not.toBe('desync');
    await onStep(i);
    await Promise.all([play(host), play(guest)]);
  }
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect([h.scene, g.scene]).toEqual(['results', 'results']);
  expect(g.hash).toBe(h.hash); // ADR-0001: one log on both peers
}

/** The host's seat `id` as the room sees it. */
const seatOf = async (host: Page, id: string): Promise<RoomSeat | undefined> => (await state(host)).online?.seats?.find(s => s.id === id);

/** The whole match through the screens; the guest in `guestBrowser`. Screenshots only with `shots`. */
async function onlineMatch(browser: Browser, guestBrowser: Browser, shots: boolean): Promise<void> {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);

  // The host's room is its lobby: seat 0 the host, two AIs, the last seat free (GDD 6 rule 4b).
  await host.goto(build('scene=online-lobby&manual=1&ai=2&ice=none&seed=11&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(host.locator('.lobby .roombar')).toBeVisible();
  const link = await newInvite(host, '.lobby');
  if (shots) await host.screenshot({ path: shot('online-host-room') });

  // The guest comes into the room without a seat: the host's bar shows it.
  const guest = await joinRoom(host, '.lobby', guestBrowser, link, 'Bea', shots);
  const guestErrors = errorsOf(guest);
  await expect(host.locator('.roombar .present .guest')).toHaveText('Bea');
  expect((await state(guest)).online?.state).toBe('room');
  // The host's seat, left as "You" in the lobby, is "Host" to the guest.
  await expect(guest.locator('.join .seats')).toContainText('Host');

  // The guest takes the free seat itself, stands up, then the host seats it (both ways, rule 4b).
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await expect(host.locator('.seat .name[data-i="3"]')).toHaveValue('Bea');
  await expect(host.locator('.roombar .present .guest')).toHaveCount(0);
  await guest.locator('.join .stand').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('empty');
  await host.locator('.seat .assign[data-i="3"]').selectOption({ label: 'Bea' });
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await expect(guest.locator('.join .seat.mine')).toBeVisible();
  if (shots) {
    await guest.screenshot({ path: shot('online-guest-room') });
    await host.screenshot({ path: shot('online-host-lobby-seated') });
  }

  // The match: both play their own seat until the results.
  await host.locator('.lobby .start').click();
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  await playOut(host, guest, async i => { if (shots && i === 40) await guest.screenshot({ path: shot('online-guest-table') }); });
  expect((await state(guest)).online?.state).toBe('playing');
  if (shots) await guest.screenshot({ path: shot('online-guest-results') });

  // GDD 31 rule 16: the winner's win is counted; back in the lobby the room is still there, the guest in it.
  expect(Object.values((await state(host)).wins).reduce((a, b) => a + b, 0)).toBe(1);
  await host.locator('.results .tolobby').click();
  await expect(host.locator('.lobby .roombar')).toBeVisible();
  await expect(host.locator('.lobby .wins')).toHaveCount(1);
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).toBe('room');
  await expect(guest.locator('.join .seats')).toBeVisible();
  expect((await seatOf(host, 'p3'))?.guest).not.toBeNull();
  if (shots) await host.screenshot({ path: shot('online-lobby-wins') });
  // Leaving the room ends it: the guest is told, the wins are gone (GDD 31 rule 13).
  await host.locator('.lobby .back').click();
  await expect(host.locator('.online-entry')).toBeVisible();
  expect((await state(host)).wins).toEqual({});
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).toBe('closed');
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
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

// GDD 6 rule 4b: the host can always start, even alone; a guest in the room without a seat watches.
test('the host starts with nobody seated; a guest in the room watches the match', async ({ browser }) => {
  test.setTimeout(120_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  await host.goto(build('scene=online-lobby&manual=1&ai=1&ice=none&seed=3&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(host.locator('.lobby .start')).toBeEnabled();
  const guest = await joinRoom(host, '.lobby', browser, await newInvite(host, '.lobby'), null);
  await expect(host.locator('.roombar .present .guest')).toHaveText('Guest 1');
  await host.locator('.lobby .start').click();
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  expect((await state(guest)).online?.seat).toBeNull();
  for (let i = 0; i < 20; i++) await Promise.all([play(host), play(guest)]);
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect(g.hash).toBe(h.hash);
  await hostCtx.close();
  await guest.context().close();
});

// GDD 6 rule 8: a guest who leaves leaves its seat waiting; someone else in the room takes it.
test('a seat left mid-match is taken by a new guest who watched, and the match goes on', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&ice=none&seed=5&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const first = await joinRoom(host, '.lobby', browser, await newInvite(host, '.lobby'), null);
  await first.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await host.locator('.lobby .start').click();
  await expect.poll(async () => (await state(first)).scene, { timeout: 20_000 }).toBe('play');
  for (let i = 0; i < 30; i++) await Promise.all([play(host), play(first)]);

  // The guest's browser goes away: the host's room comes up over the match, the seat waiting.
  await first.context().close();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.away, { timeout: 30_000 }).toBe(true);
  await host.evaluate(() => window.game!.step(1, true));
  await expect(host.locator('.room .seat.away')).toBeVisible();
  // A guest who never typed a name has the room's name for it, never "You".
  await expect(host.locator('.room .seat.away .who')).toHaveText('Guest 1');
  await host.screenshot({ path: shot('online-host-guest-left') });

  // A new guest comes in mid-match: it watches, sees the waiting seat and takes it.
  const second = await joinRoom(host, '.room', browser, await newInvite(host, '.room'), 'Ciro');
  await expect.poll(async () => (await state(second)).scene, { timeout: 20_000 }).toBe('play');
  await expect(second.locator('.join .sit[data-seat="p3"]')).toBeVisible({ timeout: 20_000 });
  await second.screenshot({ path: shot('online-guest-watch-seat') });
  await second.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await state(second)).online?.seat, { timeout: 20_000 }).toBe('p3');
  expect((await seatOf(host, 'p3'))?.away).toBe(false);
  const [h0, g0] = await Promise.all([state(host), state(second)]);
  expect(g0.hash).toBe(h0.hash); // the replica starts where the host's match is
  await host.locator('.room .back').click(); // "Back to the match"

  await playOut(host, second);
  expect(hostErrors).toEqual([]);
  await hostCtx.close();
  await second.context().close();
});

// GDD 1 rule 18: a friend who comes in after the start plays, with a new pawn on the start tile
// from the next round and a "Late join" label in the rows and the ranking; the next match has none.
test('a guest who comes in mid-match takes a free seat, plays from the start tile with a Late join label', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=1&ice=none&seed=4&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await host.locator('.lobby .start').click();
  await expect.poll(async () => (await state(host)).scene).toBe('play');
  for (let i = 0; i < 20; i++) await play(host);

  // The host opens the room from the pause menu and invites a friend mid-match.
  await host.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
  await host.locator('.menu .openroom').click();
  await expect(host.locator('.room')).toBeVisible();
  const late = await joinRoom(host, '.room', browser, await newInvite(host, '.room'), 'Dora');
  const lateErrors = errorsOf(late);
  await expect.poll(async () => (await state(late)).scene, { timeout: 20_000 }).toBe('play');
  await expect(late.locator('.join .sit[data-seat="p2"]')).toBeVisible({ timeout: 20_000 });
  await late.locator('.join .sit[data-seat="p2"]').click();
  await expect.poll(async () => (await state(late)).online?.seat, { timeout: 20_000 }).toBe('p2');
  expect((await state(host)).match?.players?.find(p => p.id === 'p2')).toMatchObject({ pos: 0 });
  await host.locator('.room .back').click();
  // The host's screen shows Dora coming in once it reaches that point of the log.
  for (let i = 0; i < 200 && !(await host.locator('.player .late').count()); i++) await Promise.all([play(host), play(late)]);
  await host.evaluate(() => window.game!.step(1, true));
  await expect(host.locator('.player', { hasText: 'Dora' }).locator('.late')).toHaveText('Late join');
  await expect(late.locator('.player', { hasText: 'Dora' }).locator('.late')).toHaveText('Late join');
  await host.screenshot({ path: shot('late-join-host-rows') });

  await playOut(host, late);
  await expect(host.locator('.results li', { hasText: 'Dora' }).locator('.late')).toBeVisible();
  await host.screenshot({ path: shot('late-join-results') });
  // A new match: Dora plays from the start, without the label.
  await host.locator('.results .restart').click();
  await expect.poll(async () => (await state(late)).online?.seat, { timeout: 20_000 }).toBe('p2');
  await host.evaluate(() => window.game!.step(30, true));
  await expect(host.locator('.player', { hasText: 'Dora' })).toBeVisible();
  await expect(host.locator('.player .late')).toHaveCount(0);
  expect(hostErrors).toEqual([]);
  expect(lateErrors).toEqual([]);
  await hostCtx.close();
  await late.context().close();
});

test('a broken invite link says so and offers the way back', async ({ page }) => {
  await page.goto(build('manual=1&ice=none&lang=en') + '#join=aNotARealCode');
  await expect(page.locator('.join .bad')).toHaveText(/broken or incomplete/, { timeout: 20_000 });
  await page.locator('.join .back').click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('menu');
});
