// Playwright: a match over the network (GDD 6, ADR-0009, ADR-0013) between two browser
// contexts, through the real screens: the host's lobby is the room, with its code and link; the
// guest opens the link, gives a name and goes in; it takes a seat (or the host gives it one),
// and both play to the results on one chain hash.
// The room server is server/'s Bun adapter in its own process (relay-server.ts), on a free port
// of this machine, so the check runs offline; the pages reach it through `?relay=`.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { firefox } from 'playwright-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BunProcess } from '../../server/tests/adapters/bun-process';
import { NARROW_PHONE, stickingOut } from '../shared/overflow';
import { stickPackZip } from '../shared/stick-figure';
import { startRelay } from './relay-server';

let server: BunProcess;
test.beforeAll(async () => { server = await startRelay(); });
test.afterAll(async () => { await server.close(); });

/** The page with `query`, its room server this file's. */
const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}&relay=${encodeURIComponent(server.url)}`;
const DAY = '2026-12-13';
const shot = (name: string): string => `production/qa/evidence/${name}-${DAY}.png`;

interface RoomSeat { id: string; name: string; kind: string; guest: string | null; away: boolean; wins: number; playing: boolean; standIn: boolean }
interface Online { role: string; state?: string; seat?: string | null; seats?: RoomSeat[]; present?: { id: string; name: string }[] }
interface State { scene: string; hash: string | null; shown: number | null; logLength: number; actor: string | null; controller: string | null; theme: string; music: { title: string } | null; online: Online | null; match: { phase: string; players?: { id: string; pos: number }[] } | null; wins: Record<string, number>; pawns: string[] | null }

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

/** The room's link, once the server has opened the room (GDD 6 rules 3 and 4). */
async function roomLink(host: Page, where: string): Promise<string> {
  const link = host.locator(`${where} .roombar .link`);
  await expect(link).toHaveValue(/#room=[2-9A-Z]{6}$/, { timeout: 20_000 });
  await expect(host.locator(`${where} .roombar .code`)).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  return link.inputValue();
}

/** A guest opens `link` in `browser`, names itself and goes in: it is in the room. */
async function joinRoom(browser: Browser, link: string, name: string | null, shots = false): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await ctx.newPage();
  await guest.goto(link);
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(guest.locator('.join .go')).toBeVisible({ timeout: 20_000 });
  if (name) await guest.locator('.join .name').fill(name);
  if (shots) await guest.screenshot({ path: shot('online-guest-ask') });
  await guest.locator('.join .go').click();
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).not.toBe('joining');
  return guest;
}

/** A guest types the room's code on "Play online", lower case and without its dash (GDD 6 rule 3b). */
async function joinByCode(host: Page, browser: Browser): Promise<Page> {
  await roomLink(host, '.lobby');
  const code = (await host.locator('.lobby .roombar .code').textContent())!.replace('-', '').toLowerCase();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await ctx.newPage();
  await guest.goto(build('manual=1&lang=en'));
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await guest.locator('.mainmenu .toonline').click();
  await guest.locator('.online-entry .invite').fill(code);
  await guest.locator('.online-entry .join-room').click();
  await guest.locator('.join .go').click();
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).toBe('room');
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

/**
 * The host's "Play" (or "New match" on the results): online the start countdown comes first, on
 * the host's steps (GDD 6 rule 5b; the pages here are stepped by hand), then the match.
 */
async function hostStarts(host: Page, button = '.lobby .start'): Promise<void> {
  await host.locator(button).click();
  await expect(host.locator('.countdown')).toBeVisible();
  await host.evaluate(() => window.game!.step(60 * 8, false));
  await expect(host.locator('.countdown')).toBeHidden();
}

/** The host's seat `id` as the room sees it. */
const seatOf = async (host: Page, id: string): Promise<RoomSeat | undefined> => (await state(host)).online?.seats?.find(s => s.id === id);

/** The whole match through the screens; the guest in `guestBrowser`. Screenshots only with `shots`. */
async function onlineMatch(browser: Browser, guestBrowser: Browser, shots: boolean): Promise<void> {
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);

  // The host's room is its lobby: seat 0 the host, two AIs, the last seat free (GDD 6 rule 4b).
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=11&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(host.locator('.lobby .roombar')).toBeVisible();
  const link = await roomLink(host, '.lobby');
  if (shots) await host.screenshot({ path: shot('online-host-room') });

  // The guest comes into the room without a seat: the host's bar shows it.
  const guest = await joinRoom(guestBrowser, link, 'Bea', shots);
  const guestErrors = errorsOf(guest);
  await expect(host.locator('.presentrow .present .guest b')).toHaveText('Bea');
  expect((await state(guest)).online?.state).toBe('room');
  // The host's seat, left as "You" in the lobby, is "Host" to the guest.
  await expect(guest.locator('.join .seats')).toContainText('Host');

  // The guest takes the free seat itself, stands up, then the host seats it (both ways, rule 4b).
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await expect(host.locator('.seat .name[data-i="3"]')).toHaveValue('Bea');
  await expect(host.locator('.presentrow .present .guest')).toHaveCount(0);
  await guest.locator('.join .stand').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('empty');
  await host.locator('.addrow .assign[data-i="3"]').selectOption({ label: 'Bea' });
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await expect(guest.locator('.join .seat.mine')).toBeVisible();
  if (shots) {
    await guest.screenshot({ path: shot('online-guest-room') });
    await host.screenshot({ path: shot('online-host-lobby-seated') });
  }

  // The match: both play their own seat until the results.
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  // Online everyone plays at normal speed: no turbo, on either side (GDD 6 rule 3b).
  await expect(host.locator('.side .turbo')).toBeHidden();
  await expect(guest.locator('.side .turbo')).toBeHidden();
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

test('a host and a guest on two browsers play a match from the room link and end on the same hash', { tag: '@ci' }, async ({ browser }) => {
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

// The playtest of 2026-12-14: a guest sees the host's Mode and Ruleset as they change (BUG-010),
// everyone gets the start countdown with the match explained (GDD 6 rule 5b), and a guest back in
// the room before the host waits for it, with no seat to press (BUG-009).
test('a guest sees the host choice live, the start countdown explains the match, and a guest back first waits for the host', async ({ browser }) => {
  test.setTimeout(240_000);
  const evidence = (name: string): string => `production/qa/evidence/${name}-2026-12-14.png`;
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=6&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const guest = await joinByCode(host, browser);
  const guestErrors = errorsOf(guest);
  await expect(guest.locator('.join .explain .mode b')).toHaveText('Classic');
  // The ways in side by side: Public, the room's code, the direct link (playtest of 2026-12-15).
  const slots = await Promise.all(['.publicslot', '.codeslot', '.linkslot'].map(async x => (await host.locator(`.lobby .roombar ${x}`).boundingBox())!));
  expect(slots[1].x).toBeGreaterThan(slots[0].x + slots[0].width);
  expect(slots[2].x).toBeGreaterThan(slots[1].x + slots[1].width);
  expect(Math.abs(slots[2].y - slots[0].y)).toBeLessThan(2);
  await expect(host.locator('.lobby .roombar .public')).toBeVisible();
  await expect(host.locator('.lobby .roombar .copycode svg').first()).toBeVisible();
  // "In the room" over the list of players.
  await expect(host.locator('.lobby .players-col .presentrow .present')).toContainText('Guest 1');
  const present = (await host.locator('.lobby .players-col .presentrow').boundingBox())!;
  const seatList = (await host.locator('.lobby .players-col .seats').boundingBox())!;
  expect(present.y + present.height).toBeLessThanOrEqual(seatList.y + 1);
  // The menu's corner in the room, for the host and the guest: music, sun/moon, full screen.
  for (const [page, panel] of [[host, '.lobby > .topbar'], [guest, '.panel.join > .topbar']] as const) {
    for (const b of ['.musicbtn', '.uitoggle', '.fsbtn.corner']) await expect(page.locator(`${panel} > ${b}`)).toBeVisible();
  }
  // Back is where the lobby has it, at the top left beside the title (GDD 31 rule 1).
  const guestBack = (await guest.locator('.panel.join > .topbar > .back').boundingBox())!, guestTitle = (await guest.locator('.panel.join h1').boundingBox())!;
  expect(guestBack.x + guestBack.width).toBeLessThanOrEqual(guestTitle.x);
  expect(Math.abs(guestBack.y + guestBack.height / 2 - guestTitle.y - guestTitle.height / 2)).toBeLessThan(4);
  const before = await guest.locator('.hud').getAttribute('data-ui');
  await guest.locator('.panel.join > .topbar > .uitoggle').click();
  await expect(guest.locator('.hud')).not.toHaveAttribute('data-ui', before!);
  await guest.locator('.panel.join > .topbar > .uitoggle').click();
  await expect(guest.locator('.hud')).toHaveAttribute('data-ui', before!);
  await host.locator('.lobby .musicbtn').click();
  await expect(host.locator('.lobby .musicpop')).toBeVisible();
  await host.locator('.lobby .musicbtn').click();
  await host.screenshot({ path: 'production/qa/evidence/online-host-share-slots-2026-12-15.png' });

  // The host picks another Mode and Ruleset: the guest's room shows them with their descriptions.
  await host.locator('.lobby .change').click();
  await host.locator('.picker .pick-mode', { hasText: 'Sprint' }).click();
  await host.locator('.picker .pick-ruleset', { hasText: 'Night run' }).click();
  await host.locator('.picker .next').click();
  await expect(guest.locator('.join .explain .mode b')).toHaveText('Sprint');
  await expect(guest.locator('.join .explain .ruleset b')).toHaveText('Night run');
  await expect(guest.locator('.join .explain .ruleset p')).toContainText('17:00');
  await guest.screenshot({ path: evidence('online-guest-room-setup') });

  // "Play": a countdown on both screens, the match explained beside it; nothing under it moves.
  await host.locator('.lobby .start').click();
  await expect(host.locator('.countdown .num')).toHaveText('5');
  await expect.poll(async () => { await guest.evaluate(() => window.game!.step(1, true)); return guest.locator('.countdown').isVisible(); }, { timeout: 10_000 }).toBe(true);
  await expect(guest.locator('.countdown .explain .ruleset b')).toHaveText('Night run');
  await expect(guest.locator('.countdown .hint')).toContainText('press I');
  await host.evaluate(() => window.game!.step(60 * 3, true));
  await expect(host.locator('.countdown .num')).toHaveText('2');
  await expect(guest.locator('.countdown .rules .howto section').first()).toContainText('The race');
  await host.screenshot({ path: evidence('online-start-countdown-host') });
  await guest.evaluate(() => window.game!.step(60 * 2, true));
  await guest.screenshot({ path: evidence('online-start-countdown-guest') });
  expect((await state(host)).scene).toBe('lobby');
  await host.evaluate(() => window.game!.step(60 * 5, false));
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  await expect(guest.locator('.countdown')).toBeHidden();

  // During the match I opens the match explained, with how long it has lasted.
  await guest.locator('.join.overmatch .back').click(); // the room offers the free seats to one who watches
  await guest.evaluate(() => { const g = window.game!; g.step(60 * 5, false); g.press('KeyI'); g.step(1, true); });
  await expect(guest.locator('.matchinfo .explain .ruleset b')).toHaveText('Night run');
  await expect(guest.locator('.matchinfo .elapsed')).toHaveText('0:05');
  await guest.screenshot({ path: evidence('online-match-info') });
  await guest.evaluate(() => { const g = window.game!; g.press('KeyI'); g.step(1, true); });
  await expect(guest.locator('.matchinfo')).toBeHidden();

  // The guest is back in the room first: it waits for the host, with no seat to take.
  await playOut(host, guest);
  await guest.locator('.results .tolobby').click();
  await expect(guest.locator('.join .waithost')).toBeVisible();
  await expect(guest.locator('.join .sit')).toHaveCount(0);
  await guest.screenshot({ path: evidence('online-guest-waits-host') });
  await host.locator('.results .tolobby').click();
  await expect(guest.locator('.join .waithost')).toHaveCount(0, { timeout: 10_000 });
  await expect(guest.locator('.join .sit').first()).toBeVisible();
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
});

// GDD 6 rule 4b: the host can always start, even alone; a guest in the room without a seat watches.
test('the host starts with nobody seated; a guest in the room watches the match', async ({ browser }) => {
  test.setTimeout(120_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  await host.goto(build('scene=online-lobby&manual=1&ai=1&seed=3&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect(host.locator('.lobby .start')).toBeEnabled();
  const guest = await joinByCode(host, browser);
  await expect(host.locator('.presentrow .present .guest b')).toHaveText('Guest 1');
  // The host's theme is the match's: on the guest's screen its look and its music (GDD 23 rule 3).
  await host.locator('.lobby .theme').selectOption('cyberpunk');
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  expect((await state(guest)).online?.seat).toBeNull();
  // The guest opens the room from its pause menu too: the code and link to pass on, what is played.
  await guest.keyboard.press('Escape');
  await guest.evaluate(() => window.game!.step(1, true));
  await guest.locator('.menu .openroom').click();
  await expect(guest.locator('.join.overmatch .roombar .code')).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  await expect(guest.locator('.join.overmatch .roombar .link')).toHaveValue(/#room=/);
  await expect(guest.locator('.join .explain .mode b')).toHaveText('Classic');
  await expect(guest.locator('.pausebtn')).toBeHidden();
  await guest.screenshot({ path: shot('online-guest-room-over-match') });
  await guest.locator('.join .back').click();
  await expect(guest.locator('.join')).toHaveCount(0);
  await guest.locator('.topinfo .infobtn').click();
  await expect(guest.locator('.matchinfo')).toContainText('Room');
  await expect(guest.locator('.matchinfo')).not.toContainText('Speed');
  await guest.locator('.matchinfo .close').click();
  for (let i = 0; i < 20; i++) await Promise.all([play(host), play(guest)]);
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect(g.hash).toBe(h.hash);
  expect([g.theme, g.music?.title]).toEqual(['cyberpunk', h.music?.title]);
  await hostCtx.close();
  await guest.context().close();
});

// GDD 6 rule 8: a guest who leaves leaves its seat waiting; someone else in the room takes it.
test('a seat left mid-match is taken by a new guest who watched, and the match goes on', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=5&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const first = await joinRoom(browser, await roomLink(host, '.lobby'), null);
  await first.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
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
  const second = await joinRoom(browser, await roomLink(host, '.room'), 'Ciro');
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

// GDD 6 rule 3c (requests of 2026-12-13): a room is private unless its host ticks "Public".
// "Play online" reads the list at once (one call: the server's status and how many play);
// "Public rooms" shows that read while fresh, and reads again only on "Refresh", which it says.
test('a public room is in the list "Play online" read at once; the list reads again only on Refresh; a tap goes in', async ({ browser }) => {
  test.setTimeout(120_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=5&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await roomLink(host, '.lobby');
  const box = host.locator('.lobby .roombar .public');
  await expect(box).not.toBeChecked(); // private unless the host says otherwise
  await box.check();
  await host.evaluate(() => window.game!.step(1, true));
  await host.screenshot({ path: shot('online-host-public') });

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await ctx.newPage();
  const guestErrors = errorsOf(guest);
  let reads = 0;
  guest.on('request', r => { if (new URL(r.url()).pathname === '/lobbies') reads++; });
  await guest.goto(build('manual=1&lang=en'));
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  // The server takes the listing at most every list_min_seconds: give it time before the first read.
  await guest.waitForTimeout(2500);
  await guest.locator('.mainmenu .toonline').click();
  const status = guest.locator('.online-entry .netstatus');
  await expect(status).toHaveText(/^Online services are up · \d+ playing in \d+ rooms?$/);
  await expect(status).toHaveClass(/\bup\b/);
  await expect(guest.locator('.online-entry .open-lobbies')).toHaveText(/See the public rooms \(\d+\)/);
  expect(reads).toBe(1);
  await guest.screenshot({ path: shot('online-entry-status') });

  // "Public rooms" right after: the read already made, no new call.
  await guest.locator('.online-entry .open-lobbies').click();
  const list = guest.locator('.publicrooms');
  await expect(list.locator('.manual')).toContainText('This list does not refresh by itself');
  await expect(list.locator('.readat')).toHaveText(/^Read at /);
  const room = list.locator('.pubroom', { hasText: 'Host' }).first();
  await expect(room).toContainText('Classic · With the director');
  await expect(room).toContainText('Waiting');
  expect(reads).toBe(1);
  await guest.screenshot({ path: shot('online-public-rooms') });
  await list.locator('.refresh').click();
  await expect.poll(() => reads).toBe(2);
  await expect(list.locator('.pubroom').first()).toBeVisible();

  // A tap goes in: the join screen of that room.
  await room.locator('.go').click();
  await guest.locator('.join .go').click();
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).toBe('room');
  await expect(host.locator('.presentrow .present .guest')).toHaveCount(1);

  // Private again: after a refresh the room is gone.
  await box.uncheck();
  await host.evaluate(() => window.game!.step(1, true));
  await host.waitForTimeout(2500);
  await host.evaluate(() => window.game!.step(1, true));
  const other = await ctx.newPage();
  await other.goto(build('manual=1&lang=en'));
  await expect.poll(() => other.evaluate(() => typeof window.game?.step)).toBe('function');
  await other.locator('.mainmenu .toonline').click();
  await other.locator('.online-entry .open-lobbies').click();
  await expect(other.locator('.publicrooms .refresh')).toBeEnabled();
  await expect(other.locator('.publicrooms .pubroom', { hasText: 'Host' })).toHaveCount(0);
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await ctx.close();
});

/** A seat's look as the room tells it (protocol 5). */
const looksOf = async (p: Page): Promise<unknown[]> => ((await state(p)).online?.seats ?? []).map(s => (s as RoomSeat & { look: unknown }).look);

test('a guest without the room pack loads it and goes back in by itself, chooses its look, and the public list shows only the rooms of its packs (protocol 5)', async ({ browser }) => {
  test.setTimeout(180_000);
  const zip = Buffer.from(stickPackZip(2));
  const day = '2026-12-20';
  // The host plays the stick pack, loaded from "Load a pack", in a public room.
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('manual=1&cheap=1&seed=5&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await host.locator('.mainmenu .toloadpack').click();
  await host.locator('.loadpackpanel .fromdisk input[type=file]').setInputFiles({ name: 'stick-figures.zip', mimeType: 'application/zip', buffer: zip });
  await expect(host.locator('.mainmenu')).toBeVisible();
  await host.locator('.mainmenu .toonline').click();
  await host.locator('.online-entry .myname').fill('Sticky');
  await host.locator('.online-entry .create-room').click();
  await host.locator('.picker .next').click();
  const link = await roomLink(host, '.lobby');
  await host.locator('.lobby .roombar .public').check();
  await host.evaluate(() => window.game!.step(1, true));

  // The guest has only the bundled pack: it leaves the room and says which pack to load.
  const guestCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guest = await guestCtx.newPage();
  const guestErrors = errorsOf(guest);
  await guest.goto(link);
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await guest.locator('.join .name').fill('Bea');
  await guest.locator('.join .go').click();
  const missing = guest.locator('.join .missingpack');
  await expect(missing).toHaveText('This room plays “Stick figures” 1.0.0: load it from “Load a pack” and come back in.', { timeout: 20_000 });
  await expect(host.locator('.presentrow .present .guest')).toHaveCount(0, { timeout: 10_000 });
  await guest.screenshot({ path: shot('online-pack-missing').replace(DAY, day) });

  // "Load a pack", the zip: straight back into the room, with the room's pack on screen.
  await guest.locator('.join .loadpack').click();
  await guest.locator('.loadpackpanel .fromdisk input[type=file]').setInputFiles({ name: 'stick-figures.zip', mimeType: 'application/zip', buffer: zip });
  await expect.poll(async () => (await state(guest)).online?.state, { timeout: 20_000 }).toBe('room');
  await expect(host.locator('.presentrow .present .guest b')).toHaveText('Bea');

  // Seated, the guest's own pawn opens the look panel; its colour reaches the host and back.
  await guest.locator('.join .sit').first().click();
  await expect(guest.locator('.join .seat.mine .look')).toBeVisible({ timeout: 10_000 });
  await expect(guest.locator('.join .lookhint')).toBeVisible();
  await expect(guest.locator('.join .seat:not(.mine) .look')).toHaveCount(0); // only its own seat
  await guest.locator('.join .seat.mine .look').click();
  const panel = guest.locator('.lookpanel');
  await expect(panel.locator('.fig[data-ref="pack:stick-1"], .fig[data-ref="pack:stick-2"]')).toHaveCount(2);
  const free = panel.locator('.swatch:not([disabled]):not(.on)').last();
  const k = Number(await free.getAttribute('data-k'));
  await free.click();
  await expect(guest.locator('.lookpanel .swatch.on')).toHaveAttribute('data-k', String(k)); // still open after the redraw
  await host.evaluate(() => window.game!.step(1, true));
  const mineId = (await state(guest)).online?.seat ?? (await state(guest)).online?.seats?.find(s => s.guest !== null)?.id;
  await expect.poll(async () => ((await state(host)).online?.seats?.find(s => s.id === mineId) as { look?: { color: number } } | undefined)?.look?.color, { timeout: 10_000 }).toBe(k);
  await expect.poll(async () => JSON.stringify(await looksOf(guest))).toBe(JSON.stringify(await looksOf(host)));
  await guest.screenshot({ path: shot('online-guest-look').replace(DAY, day) });
  await panel.locator('.lookdone').click();

  // The public rooms: a page without the stick pack does not list the room until "Only my packs" is off.
  await host.waitForTimeout(2500);
  await host.evaluate(() => window.game!.step(1, true));
  const otherCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const other = await otherCtx.newPage();
  const otherErrors = errorsOf(other);
  await other.goto(build('manual=1&lang=en'));
  await expect.poll(() => other.evaluate(() => typeof window.game?.step)).toBe('function');
  await other.locator('.mainmenu .toonline').click();
  await other.locator('.online-entry .open-lobbies').click();
  const list = other.locator('.publicrooms');
  await expect(list.locator('.minebox')).toBeChecked();
  await expect(list.locator('.refresh')).toBeEnabled();
  await expect(list.locator('.pubroom', { hasText: 'Sticky' })).toHaveCount(0);
  await list.locator('.minebox').uncheck();
  const room = list.locator('.pubroom', { hasText: 'Sticky' });
  await expect(room.locator('.pack')).toHaveText('Stick figures 1.0.0');
  await other.screenshot({ path: shot('online-public-all-packs').replace(DAY, day) });

  // A pack with the same id and version but other files is another pack: "differs".
  await other.locator('.publicrooms .back').click();
  await other.locator('.online-entry .back').click();
  await other.locator('.mainmenu .toloadpack').click();
  await other.locator('.loadpackpanel .fromdisk input[type=file]').setInputFiles({ name: 'stick-figures.zip', mimeType: 'application/zip', buffer: Buffer.from(stickPackZip(1)) });
  await expect(other.locator('.mainmenu')).toBeVisible();
  await other.locator('.mainmenu .toonline').click();
  await other.locator('.online-entry .invite').fill(link.split('#room=')[1]);
  await other.locator('.online-entry .join-room').click();
  await other.locator('.join .go').click();
  await expect(other.locator('.join .missingpack')).toHaveText("Your “Stick figures” 1.0.0 is not the same as this room's: ask the host for their file.", { timeout: 20_000 });

  // The match: the same hash and the same pawns on both screens.
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  const [hp, gp] = await Promise.all([state(host), state(guest)]);
  expect(gp.pawns).toEqual(hp.pawns);
  const figures = (x: State): unknown => (x as State & { figurePawns: unknown }).figurePawns;
  expect(figures(hp)).toBeTruthy();
  expect(figures(gp)).toEqual(figures(hp));
  await playOut(host, guest);

  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  expect(otherErrors).toEqual([]);
  await Promise.all([hostCtx.close(), guestCtx.close(), otherCtx.close()]);
});

test('"Play online" says when the online services do not answer, and the list says why', async ({ page }) => {
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&lang=en&relay=${encodeURIComponent('http://127.0.0.1:9')}`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await page.locator('.mainmenu .toonline').click();
  await expect(page.locator('.online-entry .netstatus')).toHaveText('The online services do not answer right now.');
  await expect(page.locator('.online-entry .netstatus')).toHaveClass(/\bdown\b/);
  await page.screenshot({ path: shot('online-entry-down') });
  await page.locator('.online-entry .open-lobbies').click();
  await expect(page.locator('.publicrooms .bad')).toBeVisible();
  await expect(page.locator('.publicrooms .refresh')).toBeEnabled();
});

// GDD 6 rule 8d (request of 2026-12-13): a guest who drops out does not hold the match up. The
// host lets the AI play the seat; the same browser coming back sits on it again at once; the host
// can also remove a seat for good, its turns skipped, its guest watching.
test('the AI plays a seat whose guest left, the guest comes back to it from the same browser, and the host can remove it', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=5&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  const first = await joinRoom(browser, link, 'Bea');
  const beaCtx = first.context();
  await first.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(first)).scene, { timeout: 20_000 }).toBe('play');
  for (let i = 0; i < 20; i++) await Promise.all([play(host), play(first)]);

  // Bea's page closes; her browser (and its comeback token) stays.
  await first.close();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.away, { timeout: 30_000 }).toBe(true);
  await host.evaluate(() => window.game!.step(1, true));
  const row = host.locator('.room .seat.away');
  await expect(row.locator('.standin')).toHaveText('Let the AI play');
  await row.locator('.standin').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.standIn).toBe(true);
  await expect(host.locator('.room .seat.standin .status')).toHaveText('Away: the AI plays');
  await host.screenshot({ path: shot('online-host-standin') });
  await host.locator('.room .back').click();
  // The host alone: the match goes past Bea's turns without anyone pressing for her.
  const actors: (string | null)[] = [];
  for (let i = 0; i < 400 && actors.filter(a => a === 'p3').length < 2; i++) {
    await play(host);
    const a = (await state(host)).actor;
    if (a !== actors[actors.length - 1]) actors.push(a);
  }
  expect(actors.filter(a => a === 'p3').length).toBeGreaterThanOrEqual(2);

  // Bea opens the link again in the same browser: she is on her seat at once, no "Sit here".
  const back = await beaCtx.newPage();
  const backErrors = errorsOf(back);
  await back.goto(link);
  await expect(back.locator('.join .go')).toBeVisible({ timeout: 20_000 });
  await back.locator('.join .go').click();
  await expect.poll(async () => (await state(back)).online?.seat, { timeout: 20_000 }).toBe('p3');
  await expect.poll(async () => (await seatOf(host, 'p3'))?.away).toBe(false);
  expect((await seatOf(host, 'p3'))?.standIn).toBe(false);
  expect((await state(back)).hash).toBe((await state(host)).hash);

  // The host removes her seat: twice, as removing is for good. She watches; her turns are skipped.
  await host.keyboard.press('Escape');
  await host.evaluate(() => window.game!.step(1, true));
  await host.locator('.menu .openroom').click();
  expect((await state(host)).pawns).toContain('p3');
  await expect(host.locator('.players .player', { hasText: 'Bea' })).toHaveCount(1);
  const kick = host.locator('.room .kick[data-seat="p3"]');
  await kick.click();
  await expect(kick).toHaveText('Remove for good?');
  await kick.click();
  await expect.poll(async () => (await state(back)).online?.seat, { timeout: 20_000 }).toBeNull();
  expect((await state(host)).online?.seats?.find(s => s.id === 'p3')).toMatchObject({ kind: 'empty', playing: false });
  await host.locator('.room .back').click();
  // Once the screens show the kick, her pawn and her row are gone on both (GDD 2 rule 9).
  for (let i = 0; i < 200 && ((await state(host)).pawns?.includes('p3') || (await state(back)).pawns?.includes('p3')); i++) await Promise.all([play(host), play(back)]);
  for (const page of [host, back]) {
    expect((await state(page)).pawns).not.toContain('p3');
    await expect(page.locator('.players .player', { hasText: 'Bea' })).toHaveCount(0);
  }
  await playOut(host, back);
  expect(hostErrors).toEqual([]);
  expect(backErrors).toEqual([]);
  await hostCtx.close();
  await beaCtx.close();
});

// GDD 28 rule 11: the host, on a phone in Italian, bans a guest of the room and one who plays; neither comes back in.
test('the host bans a guest from the room and one from the match; the link does not let them back in', async ({ browser }) => {
  test.setTimeout(180_000);
  const hostCtx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, locale: 'it-IT' });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=4&lang=it'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  const bea = await joinRoom(browser, link, 'Bea'), carlo = await joinRoom(browser, link, 'Carlo');
  /** The page opens the link again, from the same browser, and reads why it cannot go in. */
  const refused = async (p: Page): Promise<void> => {
    await p.goto('about:blank');
    await p.goto(link);
    await p.locator('.join .go').click();
    await expect(p.locator('.join .bad')).toHaveText('The host banned you from this room.', { timeout: 20_000 });
  };

  // In the lobby: the first press asks, the second bans.
  const chip = host.locator('.presentrow .guest', { hasText: 'Carlo' });
  await expect(chip).toBeVisible();
  await chip.locator('.banguest').click();
  await expect(chip.locator('.banguest')).toHaveText('Bandire Carlo?');
  await chip.scrollIntoViewIfNeeded();
  await host.screenshot({ path: 'production/qa/evidence/ban-lobby-phone-2026-12-26.png' });
  await chip.locator('.banguest').click();
  await expect(chip).toHaveCount(0);
  await expect(carlo.locator('.join .bad')).toHaveText('The host banned you from this room.', { timeout: 20_000 });
  await refused(carlo);

  // In the match: "Remove" offers the ban beside it.
  await bea.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(bea)).scene, { timeout: 20_000 }).toBe('play');
  await host.evaluate(() => { window.game!.step(30, true); window.game!.press('Escape'); window.game!.step(1, true); });
  await host.locator('.menu .openroom').click();
  await host.locator('.room .kick[data-seat="p3"]').click();
  const banSeat = host.locator('.room .ban');
  await banSeat.scrollIntoViewIfNeeded();
  await expect(banSeat).toHaveText('Bandisci dalla stanza');
  const box = (await banSeat.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  // The room covers the players' YOU and NOW too (BUG-017).
  expect(await host.evaluate(() => {
    const mark = document.querySelector<HTMLElement>('.mark.now')!;
    mark.style.pointerEvents = 'auto'; // the tag lets clicks through: hit-testing needs it to count
    const r = mark.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    mark.style.pointerEvents = '';
    return { drawn: r.width > 0, covered: top?.closest('.screen') !== null };
  })).toEqual({ drawn: true, covered: true });
  await host.screenshot({ path: 'production/qa/evidence/ban-match-phone-2026-12-26.png' });
  await banSeat.click();
  expect(await seatOf(host, 'p3')).toMatchObject({ kind: 'empty', playing: false });
  await expect(bea.locator('.join .bad')).toHaveText('The host banned you from this room.', { timeout: 20_000 });
  await refused(bea);
  expect((await state(host)).match?.phase).not.toBe('over');
  expect(hostErrors).toEqual([]);
  for (const p of [host, bea, carlo]) await p.context().close();
});

// GDD 1 rule 18: a friend who comes in after the start plays, with a new pawn on the start tile
// from the next round and a "Late join" label in the rows and the ranking; the next match has none.
test('a guest who comes in mid-match takes a free seat, plays from the start tile with a Late join label', async ({ browser }) => {
  test.setTimeout(240_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=1&seed=4&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await hostStarts(host);
  await expect.poll(async () => (await state(host)).scene).toBe('play');
  for (let i = 0; i < 120; i++) await play(host);

  // The host opens the room from the pause menu; a friend comes in mid-match with its link.
  await host.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
  await host.locator('.menu .openroom').click();
  await expect(host.locator('.room')).toBeVisible();
  // Over the match the room shows what is played, and no pause button or clock behind it.
  await expect(host.locator('.room .chosenrow')).toContainText('Classic');
  await expect(host.locator('.pausebtn')).toBeHidden();
  const late = await joinRoom(browser, await roomLink(host, '.room'), 'Dora');
  const lateErrors = errorsOf(late);
  await expect.poll(async () => (await state(late)).scene, { timeout: 20_000 }).toBe('play');
  // Coming in mid-match: the screen is where the match is at once, not a replay of it.
  await late.evaluate(() => window.game!.step(2, true));
  const caught = await state(late);
  expect(caught.logLength).toBeGreaterThan(30);
  expect(caught.logLength - caught.shown!).toBeLessThan(15);
  // Dora watches: one spectator, under the players on both screens.
  await host.evaluate(() => window.game!.step(1, true));
  await expect(host.locator('.side .watchers')).toHaveText('Spectators: 1');
  await expect(late.locator('.side .watchers')).toHaveText('Spectators: 1');
  await expect(late.locator('.join .sit[data-seat="p2"]')).toBeVisible({ timeout: 20_000 });
  await late.locator('.join .sit[data-seat="p2"]').click();
  await expect.poll(async () => (await state(late)).online?.seat, { timeout: 20_000 }).toBe('p2');
  expect((await state(host)).match?.players?.find(p => p.id === 'p2')).toMatchObject({ pos: 0 });
  await host.locator('.room .back').click();
  await host.evaluate(() => window.game!.step(1, true));
  await expect(host.locator('.side .watchers')).toBeHidden();
  // The host's screen shows Dora coming in once it reaches that point of the log.
  for (let i = 0; i < 200 && !(await host.locator('.player .late').count()); i++) await Promise.all([play(host), play(late)]);
  await host.evaluate(() => window.game!.step(1, true));
  await expect(host.locator('.player', { hasText: 'Dora' }).locator('.late')).toHaveText('Late join');
  await expect(late.locator('.player', { hasText: 'Dora' }).locator('.late')).toHaveText('Late join');
  await host.screenshot({ path: shot('late-join-host-rows') });

  // GDD 6 rule 8c: Dora stops answering. Her card waits on the host's screen with nothing to
  // press; after stall_seconds the host gets "Go on for them", and the match goes on.
  for (let i = 0; i < 300; i++) {
    const h = await state(host);
    if (h.actor === 'p2' && h.controller === 'caughtUp') break;
    await Promise.all([play(host), play(late)]);
  }
  expect((await state(host)).actor).toBe('p2');
  await expect(host.locator('.nudge')).toBeHidden();
  await host.evaluate(() => window.game!.step(60 * 11, true));
  await expect(host.locator('.nudge')).toBeVisible();
  await expect(host.locator('.nudge')).toContainText('Dora');
  await host.screenshot({ path: shot('online-host-nudge') });
  const before = (await state(host)).logLength;
  await host.locator('.nudge .nudgego').click();
  await expect(host.locator('.nudge')).toBeHidden();
  expect((await state(host)).logLength).toBeGreaterThan(before);

  await playOut(host, late);
  await expect(host.locator('.results ol:not(.loglines) > li', { hasText: 'Dora' }).locator('.late')).toBeVisible();
  await host.screenshot({ path: shot('late-join-results') });
  // A new match: Dora plays from the start, without the label.
  await hostStarts(host, '.results .restart');
  await expect.poll(async () => (await state(late)).online?.seat, { timeout: 20_000 }).toBe('p2');
  await host.evaluate(() => window.game!.step(30, true));
  await expect(host.locator('.player', { hasText: 'Dora' })).toBeVisible();
  await expect(host.locator('.player .late')).toHaveCount(0);
  expect(hostErrors).toEqual([]);
  expect(lateErrors).toEqual([]);
  await hostCtx.close();
  await late.context().close();
});

// GDD 6 rules 4 and 8: on a phone the room over the match fits the screen, from its title to
// "Back to the match"; the pause menu's room button looks like its neighbours; "Copy" copies.
test('on a phone the room over the match fits the screen, the copy buttons copy and the link shares', async ({ browser }) => {
  test.setTimeout(90_000);
  // The clipboard as a browser that lets the page copy (the fallback over plain http is a unit test).
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
  // A phone's share sheet, recorded: what the page hands it.
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: (data: ShareData) => { (window as unknown as { shared: ShareData }).shared = data; return Promise.resolve(); } });
  });
  const host = await ctx.newPage();
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=4&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  // The link is copied, not shown: a note at the top says what was copied (playtest of 2026-12-14).
  await expect(host.locator('.lobby .roombar .link')).toBeHidden();
  // On a phone the title clears the corner's three buttons.
  const title = (await host.locator('.lobby h1').boundingBox())!;
  const corner = await host.locator('.lobby .musicbtn, .lobby .uitoggle, .lobby .fsbtn.corner').all();
  expect(corner.length).toBeGreaterThanOrEqual(2);
  for (const b of corner) {
    const box = (await b.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(title.y + 1);
  }
  // On a phone the three ways in are pills on one row, all in view, each in a single line
  // (playtest of 2026-12-15), with no explanations.
  const row = (await host.locator('.lobby .roombar .shareslots').boundingBox())!;
  const pills = await Promise.all(['.publicslot', '.codeslot', '.linkslot'].map(async x => (await host.locator(`.lobby .roombar ${x}`).boundingBox())!));
  for (const p of pills) {
    expect(p.height).toBeLessThan(46);
    expect(Math.abs((p.y + p.height / 2) - (pills[0].y + pills[0].height / 2))).toBeLessThan(2);
    expect(p.x + p.width).toBeLessThanOrEqual(row.x + row.width + 1);
  }
  expect(pills[1].x).toBeGreaterThan(pills[0].x + pills[0].width);
  expect(pills[2].x).toBeGreaterThan(pills[1].x + pills[1].width);
  expect(await host.locator('.lobby .roombar .shareslots').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
  await expect(host.locator('.lobby .roombar .slot .hint').first()).toBeHidden();
  await host.screenshot({ path: 'production/qa/evidence/online-share-slots-phone-2026-12-15.png' });
  await host.locator('.lobby .roombar .copy').click();
  await expect(host.locator('.lobby .roombar .copy')).toHaveClass(/done/);
  await expect(host.locator('.copiednote')).toHaveText(`Link copied: ${link}`);
  expect((await host.locator('.copiednote').boundingBox())!.y).toBeLessThan(40);
  await host.screenshot({ path: 'production/qa/evidence/online-link-copied-phone-2026-12-14.png' });
  expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await host.locator('.lobby .roombar .copycode').click();
  const code = await host.evaluate(() => navigator.clipboard.readText());
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  await expect(host.locator('.copiednote')).toHaveText(`Room code copied: ${code}`);
  // Share hands the link to the phone's share sheet, with a line that names the room.
  await host.locator('.lobby .roombar .share').click();
  expect(await host.evaluate(() => (window as unknown as { shared: ShareData }).shared)).toEqual({ title: 'Open Oca', text: `Come and play Open Oca with me! Room ${code}`, url: link });
  await hostStarts(host);
  await expect.poll(async () => (await state(host)).scene).toBe('play');
  await host.evaluate(() => { window.game!.step(30, true); window.game!.press('Escape'); window.game!.step(1, true); });
  const look = (sel: string) => host.locator(sel).evaluate(e => { const c = getComputedStyle(e); return [c.borderTopWidth, c.borderRadius, c.fontSize]; });
  expect(await look('.menu .openroom')).toEqual(await look('.menu .options'));
  await host.screenshot({ path: shot('online-pause-phone') });
  await host.locator('.menu .openroom').click();
  await expect(host.locator('.room')).toBeVisible();
  // The panel scrolls inside the screen: its title and "Back to the match" stay at the top while it scrolls.
  const panel = await host.locator('.room').boundingBox();
  expect(panel!.y).toBeGreaterThanOrEqual(0);
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(664);
  for (const top of [0, 9999]) {
    await host.locator('.room').evaluate((e, y) => { e.scrollTop = y; }, top);
    await expect(host.locator('.room .back')).toBeInViewport({ ratio: 1 });
    expect((await host.locator('.room .back').boundingBox())!.y).toBeLessThan(panel!.y + 40);
  }
  await expect(host.locator('.room .back')).toHaveAccessibleName('Back to the match');
  await host.screenshot({ path: shot('online-room-phone') });
  await ctx.close();
});

// BUG-018: on a phone 307 px wide the boxes of "Play online" left their panel.
test('on a narrow phone in Italian every online screen holds what is in it, side to side (GDD 24 rule 2)', async ({ browser }) => {
  test.setTimeout(120_000);
  const phone = { viewport: { width: NARROW_PHONE, height: 640 }, isMobile: true, hasTouch: true, locale: 'it-IT' };
  const hostCtx = await browser.newContext(phone), guestCtx = await browser.newContext(phone);
  const host = await hostCtx.newPage(), guest = await guestCtx.newPage();
  const errors = [errorsOf(host), errorsOf(guest)];
  const wide: string[] = [];
  const look = async (p: Page, where: string): Promise<void> => { wide.push(...await stickingOut(p, where)); };

  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=5'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await roomLink(host, '.lobby');
  await host.locator('.lobby .roombar .public').check();
  await look(host, 'host lobby');
  // The link's pill goes on a second row: it is in view, not past the edge of a row that scrolls.
  expect(await host.locator('.lobby .roombar .shareslots').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);

  await guest.goto(build('manual=1'));
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await guest.waitForTimeout(2500); // the server takes the listing at most every list_min_seconds
  await guest.locator('.mainmenu .toonline').click();
  await guest.locator('.online-entry .myname').fill('Massimiliano WWW');
  await expect(guest.locator('.online-entry .netstatus')).toHaveClass(/\bup\b/);
  await expect(guest.locator('html')).toHaveAttribute('lang', 'it');
  await look(guest, 'play online');
  await guest.evaluate(() => window.game!.step(1, true));
  await guest.screenshot({ path: 'production/qa/evidence/online-entry-narrow-phone-2026-12-26.png' });
  await guest.locator('.online-entry .open-lobbies').click();
  await expect(guest.locator('.publicrooms .pubroom')).toHaveCount(1);
  await look(guest, 'public rooms');
  await guest.locator('.publicrooms .go').click();
  await expect(guest.locator('.join')).toBeVisible();
  await look(guest, 'join');
  if (await guest.locator('.join .go').isVisible()) await guest.locator('.join .go').click();
  await expect(guest.locator('.join .sit[data-seat="p3"]')).toBeVisible({ timeout: 20_000 });
  await look(guest, 'room, standing');
  await expect(host.locator('.presentrow .present .guest')).toHaveCount(1);
  await look(host, 'host lobby with a guest');
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await look(guest, 'room, seated');
  // The way back stays at the top left while the room scrolls, as in the lobby (GDD 31 AC-33).
  for (const top of [9999, 0]) {
    await guest.locator('.join').evaluate((e, y) => { e.scrollTop = y; }, top);
    await expect(guest.locator('.join .back')).toBeInViewport({ ratio: 1 });
  }
  await expect(guest.locator('.join .back')).toHaveAccessibleName('Indietro');
  for (const [size, viewport] of [['narrow-phone', phone.viewport], ['handheld', { width: 854, height: 480 }], ['desktop', { width: 1440, height: 900 }]] as const) {
    await guest.setViewportSize(viewport);
    for (const look of ['day', 'night']) {
      await guest.evaluate(() => window.game!.step(2, true));
      await guest.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => null)))); // day to night fades
      await guest.screenshot({ path: `production/qa/evidence/online-guest-back-${size}-${look}-2026-12-28.png` });
      await guest.locator('.join .uitoggle').click();
    }
  }
  await guest.setViewportSize(phone.viewport);
  await look(host, 'host lobby, guest seated');

  await host.locator('.lobby .start').click();
  await expect(host.locator('.countdown')).toBeVisible();
  await look(host, 'countdown');
  await host.evaluate(() => window.game!.step(60 * 8, false));
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  for (const [p, who] of [[host, 'host'], [guest, 'guest']] as const) {
    await p.evaluate(() => { window.game!.step(30, true); window.game!.press('Escape'); window.game!.step(1, true); });
    await expect(p.locator('.menu .openroom')).toBeVisible();
    await look(p, `${who} pause`);
    await p.locator('.menu .openroom').click();
    await expect(p.locator(who === 'host' ? '.room' : '.join')).toBeVisible();
    await look(p, `${who} room over the match`);
    if (who === 'host') await p.locator('.room .kick').scrollIntoViewIfNeeded();
    if (who === 'host') await p.screenshot({ path: 'production/qa/evidence/online-room-narrow-phone-2026-12-26.png' });
  }
  expect(wide).toEqual([]);
  expect(errors).toEqual([[], []]);
  await hostCtx.close();
  await guestCtx.close();
});

// GDD 6 rule 12: what keeps a player out of a room, said plainly, with the way back.
test('an old invite link, a room that does not exist and an unreachable server each say why', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(build('manual=1&lang=en') + '#join=aNotARealCode');
  await expect(page.locator('.join .bad')).toHaveText(/old kind/, { timeout: 20_000 });
  await page.locator('.join .back').click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('menu');

  // A code typed on "Play online" for a room nobody opened.
  await page.locator('.mainmenu .toonline').click();
  await page.locator('.online-entry .invite').fill('k7q-2mf');
  await page.locator('.online-entry .join-room').click();
  await page.locator('.join .go').click();
  await expect(page.locator('.join .bad')).toHaveText(/no open room with this code/, { timeout: 20_000 });
  await page.locator('.join .back').click();

  // Not a code at all: the entry screen says so and stays.
  await page.locator('.mainmenu .toonline').click();
  await page.locator('.online-entry .invite').fill('hello');
  await page.locator('.online-entry .join-room').click();
  await expect(page.locator('.online-entry .badcode')).toBeVisible();

  // A host whose server does not answer: the bar says so, with "Try again".
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?scene=online-lobby&manual=1&ai=1&lang=en&relay=${encodeURIComponent('http://127.0.0.1:9')}`);
  await expect(page.locator('.lobby .roombar .bad')).toHaveText(/cannot be reached/, { timeout: 20_000 });
  await expect(page.locator('.lobby .roombar .retry')).toBeVisible();
  await page.screenshot({ path: shot('online-host-unreachable') });
});

// The quiz online (design/gdd/quiz-mode.md, GDD 34 rule 14, AC-04): host and guest draw the same
// questions with their answers in the same order; the guest sees the countdown, but only the host
// sends the timeout of a question its guest lets run out; both end on one chain hash.
test('the wise goose online: the same questions on both screens, the guest\'s countdown, the host\'s timeout', async ({ browser }) => {
  test.setTimeout(600_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=11&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  await host.locator('.lobby .change').click();
  await host.locator('.picker .pick-mode', { hasText: 'The wise goose' }).click();
  await host.locator('.picker .next').click();
  await expect(host.locator('.lobby .chosenrow')).toContainText('The wise goose');

  const guest = await joinRoom(browser, link, 'Bea');
  const guestErrors = errorsOf(guest);
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');

  // The host answers its questions with the first answer shown; the guest never answers one.
  const guestPlays = (p: Page): Promise<void> => p.evaluate(() => {
    const g = window.game!;
    if ((g.state as { scene: string }).scene === 'results') return;
    if (!document.querySelector('.card.question:not(.hidden)')) { g.press('Space'); g.press('Digit1'); g.press('Enter'); }
    g.step(20, false);
  });
  let countdownSeen = false;
  for (let i = 0; i < 12_000; i++) {
    const [h, g] = await Promise.all([state(host), state(guest)]);
    if (h.scene === 'results' && g.scene === 'results') break;
    expect(g.online?.state).not.toBe('desync');
    if (!countdownSeen && await guest.locator('.card.question:not(.hidden) .opts button:not([disabled])').count() > 0) {
      // The guest's own question: its answers to press and its countdown running.
      await expect(guest.locator('.card.question .bar.timer')).toBeVisible();
      await expect(guest.locator('.card.question .secs')).toHaveText(/^\d+$/);
      await guest.screenshot({ path: 'production/qa/evidence/quiz-online-guest-question-2026-12-20.png' });
      countdownSeen = true;
    }
    await Promise.all([play(host), guestPlays(guest)]);
  }
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect([h.scene, g.scene]).toEqual(['results', 'results']);
  expect(g.hash).toBe(h.hash); // ADR-0001: one log on both peers
  expect(countdownSeen).toBe(true);

  type Ev = { type: string; playerId?: string; questionId?: string; order?: number[]; index?: number | null; action?: { type: string } };
  const events = (p: Page): Promise<Ev[]> => p.evaluate(() => window.game!.events as Ev[]);
  const [he, ge] = await Promise.all([events(host), events(guest)]);
  const drawn = (list: Ev[]) => list.filter(e => e.type === 'questionDrawn').map(e => `${e.questionId}:${e.order!.join('')}`);
  expect(drawn(ge)).toEqual(drawn(he));
  expect(drawn(he).length).toBeGreaterThan(10);
  // Every answer of the guest's seat is a timeout, sent by the host's clock (rule 14).
  const guestAnswers = he.filter(e => e.type === 'answered' && e.playerId === 'p3');
  expect(guestAnswers.length).toBeGreaterThan(0);
  expect(guestAnswers.every(e => e.index === null)).toBe(true);
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
});

// The pause for everyone (design/gdd/room-roles.md, GDD 28): who hosts stops the match in the
// middle of a question, on every screen; a friend comes in meanwhile; the match goes on from the
// same second, and every screen ends on one hash.
interface Held { roomHold: { state: string; count: number | null } | null; paused: boolean }
const held = async (p: Page): Promise<Held['roomHold']> => (await state(p) as State & Held).roomHold;
const steps = (p: Page, n: number): Promise<void> => p.evaluate(k => window.game!.step(k, true), n);
const key = (p: Page, code: string): Promise<void> => p.evaluate(c => { window.game!.press(c); window.game!.step(1, true); }, code);
const PAUSE_SHOT = (name: string): string => `production/qa/evidence/online-pause-${name}-2026-12-26.png`;

/** The host opens its menu and pauses the match for everyone; `guests` have heard of it. */
async function pauseAll(host: Page, guests: Page[]): Promise<void> {
  await host.locator('.menu .pauseall').click();
  await steps(host, 1);
  for (const g of guests) {
    await expect.poll(async () => (await state(g)).match?.phase, { timeout: 10_000 }).toBe('paused');
    await steps(g, 1);
  }
}

test('the host pauses a quiz for everyone in the middle of a question, a friend comes in, and it goes on from the same second (GDD 28)', async ({ browser }) => {
  test.setTimeout(600_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  let sent = 0;
  host.on('websocket', ws => ws.on('framesent', () => { sent++; }));
  await host.goto(build('scene=online-lobby&manual=1&ai=1&seed=11&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  await host.locator('.lobby .change').click();
  await host.locator('.picker .pick-mode', { hasText: 'The wise goose' }).click();
  await host.locator('.picker .next').click();
  const guest = await joinRoom(browser, link, 'Bea');
  const guestErrors = errorsOf(guest);
  await guest.locator('.join .sit[data-seat="p2"]').click();
  await expect.poll(async () => (await seatOf(host, 'p2'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');

  // The guest's question is open, its countdown under way.
  const question = guest.locator('.card.question:not(.hidden) .opts button:not([disabled])');
  for (let i = 0; i < 600 && await question.count() === 0; i++) await Promise.all([play(host), play(guest)]);
  await expect(question.first()).toBeVisible();
  await steps(guest, 60);
  const secs = await guest.locator('.card.question .secs').textContent();
  expect(Number(secs)).toBeGreaterThan(1);

  // AC-02: only who hosts is offered the pause.
  await key(guest, 'Escape');
  await expect(guest.locator('.menu h2')).toHaveText('Pause');
  await expect(guest.locator('.menu .pauseall')).toBeHidden();
  await key(host, 'Escape');
  await expect(host.locator('.menu .pauseall')).toBeVisible();
  await host.screenshot({ path: PAUSE_SHOT('menu-host') });

  // AC-01, AC-03: both read it, nothing moves for a minute, the question is off the screen.
  await pauseAll(host, [guest]);
  for (const p of [host, guest]) {
    await expect(p.locator('.menu h2')).toHaveText('Match paused');
    await expect(p.locator('.menu .pauseall')).toBeHidden();
    await expect(p.locator('.card.question')).toBeHidden();
  }
  await expect(host.locator('.menu .resume')).toHaveText('Resume for everyone');
  await expect(host.locator('.menu .resume')).toBeFocused();
  await expect(guest.locator('.menu .resume')).toBeHidden();
  await expect(guest.locator('.menu .options')).toBeFocused();
  const still = async (p: Page): Promise<string> => { const s = await state(p) as State & { seconds: number }; return JSON.stringify([s.shown, s.logLength, s.hash, s.seconds]); };
  const before = [await still(host), await still(guest)];
  await Promise.all([steps(host, 3600), steps(guest, 3600)]);
  expect([await still(host), await still(guest)]).toEqual(before);
  await host.screenshot({ path: PAUSE_SHOT('host') });
  await guest.screenshot({ path: PAUSE_SHOT('guest') });
  // The guest's keys do nothing, but its options open, and Esc comes back to the pause.
  await key(guest, 'Escape');
  await expect(guest.locator('.menu h2')).toHaveText('Match paused');
  await guest.locator('.menu .options').click();
  await expect(guest.locator('.menu')).toBeHidden();
  await key(guest, 'Escape');
  await expect(guest.locator('.menu h2')).toHaveText('Match paused');

  // AC-06: a friend comes in: the room to sit down, and the pause under it.
  const late = await joinRoom(browser, link, 'Carlo');
  await expect.poll(async () => (await state(late)).scene, { timeout: 20_000 }).toBe('play');
  await steps(late, 90);
  expect(await held(late)).toEqual({ state: 'held', count: null });
  await late.locator('.join .back').click();
  await expect(late.locator('.menu h2')).toHaveText('Match paused');
  await late.screenshot({ path: PAUSE_SHOT('newcomer') });
  expect((await state(late)).hash).toBe((await state(host)).hash);

  // AC-08: the room is heard of while everyone waits (every 10 minutes; the server closes a silent one after 30).
  await steps(host, 1);
  const heard = sent;
  await host.evaluate(() => window.game!.step(60 * 60 * 10 + 60, false));
  await expect.poll(() => sent).toBeGreaterThan(heard);

  // AC-04, AC-05: three, two, one; paused again halfway; then for good.
  const all = [host, guest, late];
  const goesOn = async (): Promise<void> => {
    await host.locator('.menu .resume').click();
    for (const p of [guest, late]) await expect.poll(async () => (await state(p)).match?.phase, { timeout: 10_000 }).not.toBe('paused');
    for (const p of all) await steps(p, 1);
  };
  await goesOn();
  for (const p of all) {
    await expect(p.locator('.resuming .num')).toHaveText('3');
    await expect(p.locator('.menu')).toBeHidden();
    await expect(p.locator('.card.question')).toBeHidden();
  }
  await expect(guest.locator('.resuming .pauseall')).toBeHidden();
  await host.screenshot({ path: PAUSE_SHOT('resume') });
  for (const p of all) await steps(p, 60);
  await expect(guest.locator('.resuming .num')).toHaveText('2');
  await host.locator('.resuming .pauseall').click();
  await steps(host, 1);
  for (const p of [guest, late]) { await expect.poll(async () => (await state(p)).match?.phase, { timeout: 10_000 }).toBe('paused'); await steps(p, 1); }
  for (const p of all) {
    await expect(p.locator('.resuming')).toBeHidden();
    await expect(p.locator('.menu h2')).toHaveText('Match paused');
  }
  await goesOn();
  for (const p of all) await steps(p, 60 * 3);
  for (const p of all) expect(await held(p)).toEqual({ state: 'running', count: null });
  await expect(host.locator('.menu')).toBeHidden();
  // Rule 8: the guest's own menu, open when the pause came, is there again; the question has its second.
  await expect(guest.locator('.menu h2')).toHaveText('Pause');
  await key(guest, 'Escape');
  await expect(guest.locator('.menu')).toBeHidden();
  await expect(guest.locator('.card.question .secs')).toHaveText(secs!);
  await guest.screenshot({ path: PAUSE_SHOT('question-back') });

  await playOut(host, guest);
  await expect.poll(async () => (await state(late)).hash, { timeout: 20_000 }).toBe((await state(host)).hash);
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
  await late.context().close();
});

// GDD 28 AC-10: two phones in portrait, in Italian. A guest who drops out meanwhile opens the room to the host (edge case).
test('on two phones in Italian the pause for everyone fits the screen, and a guest who drops out opens the room over it', async ({ browser }) => {
  test.setTimeout(180_000);
  const phone = async (width: number, height: number): Promise<Page> =>
    (await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'it-IT' })).newPage();
  const host = await phone(390, 664), guest = await phone(360, 640);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=4&lang=it'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  await guest.goto(await roomLink(host, '.lobby'));
  await expect.poll(() => guest.evaluate(() => typeof window.game?.step)).toBe('function');
  await guest.locator('.join .name').fill('Bea');
  await guest.locator('.join .go').click();
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');
  for (let i = 0; i < 40; i++) await Promise.all([play(host), play(guest)]);

  /** Everything shown inside `panel` is inside the screen, side to side, and the panel scrolls nowhere. */
  const fits = async (p: Page, panel: string): Promise<void> => {
    const out = await p.locator(panel).evaluate(e => [e, ...e.querySelectorAll('*')].map(x => ({ x: `${x.tagName}.${x.className}`, b: x.getBoundingClientRect() }))
      .filter(({ b }) => b.width > 0 && (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight))
      .map(({ x, b }) => `${x} ${[b.left, b.top, b.right, b.bottom].map(Math.round).join(' ')} of ${innerWidth}x${innerHeight}`));
    expect(out).toEqual([]);
  };
  /** The menu's title keeps clear of the corner's buttons, which are not its neighbours on the page. */
  const titleClear = async (p: Page): Promise<void> => {
    const hit = await p.locator('.menu .panel').evaluate(e => {
      const words = document.createRange();
      words.selectNodeContents(e.querySelector('h2')!);
      const t = words.getBoundingClientRect();
      return [...e.querySelectorAll('.musicbtn, .uitoggle, .fsbtn')].map(b => b.getBoundingClientRect())
        .filter(b => b.width > 0 && b.left < t.right && b.right > t.left && b.top + 4 < t.bottom && b.bottom - 4 > t.top).length;
    });
    expect(hit).toBe(0);
  };
  await key(host, 'Escape');
  await expect(host.locator('.menu .pauseall')).toHaveText('Pausa per tutti');
  await fits(host, '.menu .panel');
  await host.screenshot({ path: PAUSE_SHOT('phone-menu-390') });
  await pauseAll(host, [guest]);
  for (const p of [host, guest]) { await expect(p.locator('.menu h2')).toHaveText('Partita in pausa'); await fits(p, '.menu .panel'); await titleClear(p); }
  await host.screenshot({ path: PAUSE_SHOT('phone-host-390') });
  await guest.screenshot({ path: PAUSE_SHOT('phone-guest-360') });
  // The largest text (GDD 24), chosen from the pause: the title goes under the buttons.
  await guest.locator('.menu .options').click();
  await guest.locator('select[data-kind="text_scale"]').selectOption('1.5');
  await key(guest, 'Escape');
  await expect(guest.locator('.menu h2')).toHaveText('Partita in pausa');
  await titleClear(guest);
  await guest.screenshot({ path: PAUSE_SHOT('phone-guest-large-360') });
  await host.locator('.menu .resume').click();
  await steps(host, 1);
  await expect.poll(async () => (await state(guest)).match?.phase, { timeout: 10_000 }).not.toBe('paused');
  await steps(guest, 1);
  for (const p of [host, guest]) await fits(p, '.resuming .panel');
  await host.screenshot({ path: PAUSE_SHOT('phone-resume-390') });

  // Paused again, the guest's phone goes: the room opens over the pause, "back" leads to the pause.
  await host.locator('.resuming .pauseall').click();
  await steps(host, 1);
  await guest.context().close();
  await expect(host.locator('.room')).toBeVisible({ timeout: 30_000 });
  await expect(host.locator('.menu')).toBeHidden();
  await host.locator('.room .back').click();
  await expect(host.locator('.menu h2')).toHaveText('Partita in pausa');
  await host.context().close();
});

test('everyone against the fox online: a guest gives a push to a teammate, both screens end on one hash and the same tiles (GDD 35 AC-13)', async ({ browser }) => {
  test.setTimeout(600_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&ai=2&seed=4&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  await host.locator('.lobby .change').click();
  await host.locator('.picker .pick-mode', { hasText: 'Everyone against the fox' }).click();
  await host.locator('.picker .pick-ruleset', { hasText: 'Goose for all' }).click();
  await host.locator('.picker .next').click();
  await expect(host.locator('.lobby .chosenrow')).toContainText('Everyone against the fox');

  const guest = await joinRoom(browser, link, 'Bea');
  const guestErrors = errorsOf(guest);
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');

  // The guest's first help card with a teammate to push: option 2, then the first player offered.
  let pushed = false;
  const guestPlays = (p: Page, push: boolean): Promise<boolean> => p.evaluate(want => {
    const g = window.game!;
    if ((g.state as { scene: string }).scene === 'results') return false;
    const second = document.querySelectorAll<HTMLButtonElement>('.card:not(.hidden) .opts button.opt')[1];
    if (want && second && !second.disabled && !document.querySelector('.card:not(.hidden) .pickfor')) {
      g.press('Digit2'); g.step(1, false); g.press('Digit1'); g.step(1, false);
      return true;
    }
    g.press('Space'); g.press('Digit1'); g.press('Enter');
    g.step(20, false);
    return false;
  }, push);
  for (let i = 0; i < 12_000; i++) {
    const [h, g] = await Promise.all([state(host), state(guest)]);
    if (h.scene === 'results' && g.scene === 'results') break;
    expect(g.online?.state).not.toBe('desync');
    const [, did] = await Promise.all([play(host), guestPlays(guest, !pushed)]);
    if (did) { pushed = true; await guest.screenshot({ path: 'production/qa/evidence/coop-online-guest-push-2026-12-22.png' }); }
  }
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect([h.scene, g.scene]).toEqual(['results', 'results']);
  expect(g.hash).toBe(h.hash); // ADR-0001: one log on both peers
  expect(pushed).toBe(true);

  type Ev = { type: string; playerId?: string; target?: string; tile?: number; state?: string };
  const events = (p: Page): Promise<Ev[]> => p.evaluate(() => window.game!.events as Ev[]);
  const [he, ge] = await Promise.all([events(host), events(guest)]);
  // The guest's pick reached the host with its target, and both logs hold the same tiles' story.
  expect(he.some(e => e.type === 'chose' && e.playerId === 'p3' && e.target !== undefined)).toBe(true);
  const tiles = (list: Ev[]) => list.filter(e => e.type === 'tileState').map(e => `${e.tile}:${e.state}`);
  expect(tiles(ge)).toEqual(tiles(he));
  expect(tiles(he).length).toBeGreaterThan(0);
  await guest.screenshot({ path: 'production/qa/evidence/coop-online-guest-results-2026-12-22.png' });
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
});

test("the fox's den online: the guest plays its cards, their dice roll by themselves, both screens end on one hash and the same fox (GDD 36 rule 14)", async ({ browser }) => {
  test.setTimeout(420_000);
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const hostErrors = errorsOf(host);
  await host.goto(build('scene=online-lobby&manual=1&cheap=1&ai=2&seed=4&lang=en'));
  await expect.poll(() => host.evaluate(() => typeof window.game?.step)).toBe('function');
  const link = await roomLink(host, '.lobby');
  await host.locator('.lobby .change').click();
  await host.locator('.picker .pick-mode', { hasText: "The fox's den" }).click();
  await host.locator('.picker .pick-ruleset', { hasText: 'Open hand' }).click();
  await host.locator('.picker .next').click();
  await expect(host.locator('.lobby .chosenrow')).toContainText("The fox's den");

  const guest = await joinRoom(browser, link, 'Bea');
  const guestErrors = errorsOf(guest);
  await guest.locator('.join .sit[data-seat="p3"]').click();
  await expect.poll(async () => (await seatOf(host, 'p3'))?.kind, { timeout: 10_000 }).toBe('guest');
  await hostStarts(host);
  await expect.poll(async () => (await state(guest)).scene, { timeout: 20_000 }).toBe('play');

  // Each player plays the last card that can be played, two presses, and nothing else: no roll is ever
  // pressed. With `look` it stops at the open hand instead, for the picture.
  type Hand = { up: number | null; cards: { option: number; resting: boolean }[] };
  const cards = (p: Page, look = false): Promise<boolean> => p.evaluate(stop => {
    const g = window.game!;
    for (let n = 0; n < 20; n++) {
      const h = (g.state as unknown as { hand: Hand | null }).hand;
      if (h && stop) { g.step(1); return true; }
      if (h && n % 4 === 0) g.press(`Digit${h.cards.filter(c => !c.resting).at(-1)!.option + 1}`);
      g.step(1, false);
    }
    return false;
  }, look);
  let seen = false;
  for (let i = 0; i < 12_000; i++) {
    const [h, g] = await Promise.all([state(host), state(guest)]);
    if (h.scene === 'results' && g.scene === 'results') break;
    expect(g.online?.state).not.toBe('desync');
    const [, open] = await Promise.all([cards(host), cards(guest, !seen)]);
    if (open) { seen = true; await guest.waitForTimeout(700); await guest.screenshot({ path: 'production/qa/evidence/den-online-guest-2026-12-25.png' }); }
  }
  const [h, g] = await Promise.all([state(host), state(guest)]);
  expect([h.scene, g.scene]).toEqual(['results', 'results']);
  expect(g.hash).toBe(h.hash); // ADR-0001: one log on both peers
  expect(seen).toBe(true);
  type Ev = { type: string; playerId?: string };
  const [he, fox] = await Promise.all([host.evaluate(() => window.game!.events as Ev[]), Promise.all([host, guest].map(p => p.evaluate(() => (window.game!.state as unknown as { enemyLife: number }).enemyLife)))]);
  expect(fox[0]).toBe(fox[1]);
  // One roll for each card of the guest: the automatic one reached the host once.
  const mine = (type: string): number => he.filter(e => e.type === type && e.playerId === 'p3').length;
  expect(mine('chose')).toBeGreaterThan(0);
  expect(mine('rolled')).toBe(mine('chose'));
  expect(mine('strike')).toBe(mine('chose'));
  expect(hostErrors).toEqual([]);
  expect(guestErrors).toEqual([]);
  await hostCtx.close();
  await guest.context().close();
});
