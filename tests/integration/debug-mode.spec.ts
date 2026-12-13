// Playwright: the hidden debug mode (GDD 22 rule 5d, GDD 6 rule 12). The game version in the
// main menu tapped seven times in a row turns it on and reloads the page; the online screens
// then show each connection's diary with "Copy log". Seven taps again turn it off.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const shot = (name: string): string => `production/qa/evidence/${name}-2026-12-13.png`;
const ready = (p: Page): Promise<void> => expect.poll(() => p.evaluate(() => typeof window.game?.step)).toBe('function');

/** Taps the version seven times and waits for the page to come back. */
async function tapVersion(p: Page): Promise<void> {
  const reloaded = p.waitForEvent('load');
  for (let i = 0; i < 7; i++) await p.locator('.mainmenu .version').click();
  await reloaded;
  await ready(p);
}

test('seven taps on the version turn the debug mode on, and the online screens show the network diary', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await ctx.newPage();
  await host.goto(build('manual=1&cheap=1&lang=en'));
  await ready(host);
  await expect(host.locator('.mainmenu .debugon')).toHaveCount(0);

  // Six taps do nothing: no reload, no mark.
  for (let i = 0; i < 6; i++) await host.locator('.mainmenu .version').click();
  await expect(host.locator('.mainmenu .debugon')).toHaveCount(0);
  await host.waitForTimeout(3500); // past the window: the six taps are forgotten
  await tapVersion(host);
  await expect(host.locator('.mainmenu .debugon')).toHaveText('Debug');
  await host.screenshot({ path: shot('debug-menu') });

  // The host's invite shows its diary: the addresses this side offered.
  await host.goto(build('scene=online-lobby&manual=1&ai=1&ice=none&lang=en'));
  await ready(host);
  await host.locator('.lobby .invitebtn').click();
  const link = host.locator('.lobby .invitecard .link').last();
  await expect(link).toHaveValue(/#join=a/, { timeout: 20_000 });
  const hostLog = host.locator('.lobby .invitecard .netlog .logtext');
  await expect(hostLog).toHaveValue(/ice servers none[\s\S]*local addresses: hidden \d+, local \d+, public 0, relay 0/);
  await expect(host.locator('.lobby .invitecard .netlog .copylog')).toHaveText('Copy log');

  // The guest (same browser profile, so debug on too) sees both sides' addresses.
  const guest = await ctx.newPage();
  await guest.goto(await link.inputValue());
  await ready(guest);
  await expect(guest.locator('.join .replycode')).not.toHaveValue('', { timeout: 20_000 });
  await expect(guest.locator('.join .netlog .logtext')).toHaveValue(/remote addresses:[\s\S]*local addresses:/);
  await host.locator('.lobby .invitecard .reply').last().fill(await guest.locator('.join .replycode').inputValue());
  await host.locator('.lobby .invitecard .connect').last().click();
  await expect(guest.locator('.join .netlog .logtext')).toHaveValue(/channel: open/, { timeout: 20_000 });
  await guest.screenshot({ path: shot('debug-guest-netlog') });
  await guest.close();

  // Seven taps again: off.
  await host.goto(build('manual=1&cheap=1&lang=en'));
  await ready(host);
  await tapVersion(host);
  await expect(host.locator('.mainmenu .debugon')).toHaveCount(0);
  await ctx.close();
});

test('without the debug mode the invite shows no diary', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await ctx.newPage();
  await host.goto(build('scene=online-lobby&manual=1&ai=1&ice=none&lang=en'));
  await ready(host);
  await host.locator('.lobby .invitebtn').click();
  await expect(host.locator('.lobby .invitecard .link')).toHaveValue(/#join=a/, { timeout: 20_000 });
  await expect(host.locator('.netlog')).toHaveCount(0);
  await ctx.close();
});
