// The server's monitor in a browser (GDD 33 AC-17 and AC-18; ADR-0015 decisions 15 and 16): it
// shows every challenge with its ghosts, and a name that is code is read as text.
import { expect, test } from '@playwright/test';
import type { GhostNew } from '../../server/src/core/ghost-protocol';
import type { BunProcess } from '../../server/tests/adapters/bun-process';
import { startRelay } from './relay-server';

const TOKEN = 'monitor-check';
const EVIL = '<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>';
const guid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const questions = [[0, 1, 2, 3], [3, 0, 1, 2], [2, 3, 0, 1], [1, 2, 3, 0], [0, 1, 2, 3]].map((order, i) => ({ id: `history-${i + 1}`, order }));

let server: BunProcess;
// The names' limit is raised so that the whole attack gets in: on a real server 20 characters do.
test.beforeAll(async () => { server = await startRelay({ monitorToken: TOKEN, ghosts: { name_max: 200 } }); });
test.afterAll(() => server.close());

const post = (path: string, body: unknown): Promise<Response> => fetch(server.url + path, { method: 'POST', body: JSON.stringify(body) });

test('AC-17, AC-18: the challenges and their ghosts, with a name that tries to run code', { tag: '@ci' }, async ({ page }) => {
  const launch: GhostNew = {
    guid: guid(1), name: 'Anna', figure: 'goose', game: '1.4', setup: 'openoca@1.0.0:quiz:quiz-challenge:openoca:p1~0a1b2c3d',
    questions, check: '0123456789abcdef', moves: '01230', ms: [4200, 6100, 3300, 9800, 2500],
  };
  const { code } = await (await post('/ghosts', launch)).json() as { code: string };
  await post(`/ghosts/${code}/start`, { guid: guid(2), name: EVIL, figure: 'fox' });
  await post(`/ghosts/${code}/finish`, { guid: guid(2), moves: '0-030', ms: [10, 20, 30, 40, 50] });
  await post(`/ghosts/${code}/start`, { guid: guid(3), name: 'Lia', figure: 'fox' });
  await post('/ghosts', { ...launch, name: EVIL });
  await fetch(`${server.url}/rooms`, { method: 'POST' });

  const refused: string[] = [];
  page.on('console', m => { if (m.text().includes('Content Security Policy')) refused.push(m.text()); });
  await page.goto(`${server.url}/monitor`);
  await page.getByPlaceholder('Monitor token').fill(TOKEN);
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByText('challenges alive')).toBeVisible();
  await expect(page.getByPlaceholder('Monitor token')).toBeHidden();

  await page.getByRole('button', { name: 'Challenges' }).click();
  await expect(page.getByRole('cell', { name: EVIL })).toBeVisible();
  await page.screenshot({ path: 'test-results/monitor-challenges.png', fullPage: true });
  await page.getByRole('button', { name: 'Rooms' }).click();
  await expect(page.getByRole('columnheader', { name: 'Last report (UTC)' }).or(page.getByText('No room is open.'))).toBeVisible();
  await page.getByRole('button', { name: 'Challenges' }).click();
  await page.getByRole('cell', { name: code }).click();
  const row = (name: string) => page.getByRole('row').filter({ hasText: name }).first();
  await expect(row('Anna')).toContainText('5 of 5');
  await expect(row('Anna')).toContainText('25.9 s');
  await expect(row('<img')).toContainText('3 of 5');
  await expect(row('<img')).toContainText('no answer');
  await expect(row('Lia')).toContainText('not finished');
  await page.screenshot({ path: 'test-results/monitor-challenge.png', fullPage: true });
  expect(await page.content()).not.toContain(guid(2));
  expect(await page.locator('#view img, #view script').count()).toBe(0);
  expect(refused).toEqual([]); // nothing the page does of its own is against its policy

  // Even if a name were written in the page as it is, the browser would run none of it.
  await page.evaluate(html => { document.getElementById('view')!.innerHTML = html; }, EVIL);
  await expect.poll(() => refused.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();

  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page.getByText('challenges created')).toBeVisible();
  // Without the token, nothing.
  expect((await fetch(`${server.url}/monitor/api/ghosts`)).status).toBe(401);
});

test('AC-19: a ghost, a challenge and a room are taken away with a second press, on a phone', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const { code } = await (await post('/ghosts', {
    guid: guid(11), name: 'Marta', figure: 'goose', game: '1.5', setup: 'openoca@1.0.0:quiz:quiz-challenge:openoca:p1~0a1b2c3d',
    questions, check: '0123456789abcdef', moves: '01230', ms: [4200, 6100, 3300, 9800, 2500],
  })).json() as { code: string };
  await post(`/ghosts/${code}/start`, { guid: guid(12), name: 'Rude', figure: 'fox' });
  await post(`/ghosts/${code}/start`, { guid: guid(13), name: 'Ugo', figure: 'fox' });
  const room = await (await fetch(`${server.url}/rooms`, { method: 'POST' })).json() as { code: string; hostKey: string };
  const host = new WebSocket(`${server.url.replace(/^http/, 'ws')}/rooms/${room.code}?key=${room.hostKey}&v=1`);
  await new Promise(resolve => host.addEventListener('message', resolve, { once: true }));

  await page.goto(`${server.url}/monitor`);
  await page.getByPlaceholder('Monitor token').fill(TOKEN);
  await page.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Challenges' }).click();
  await page.getByRole('cell', { name: code }).click();
  const row = (name: string) => page.locator('#view tr').filter({ hasText: name });
  await expect(row('Marta').locator('.del')).toHaveCount(0); // the launcher's goes with the challenge

  // The first press only asks, and asking for another thing forgets it.
  const rude = row('Rude').locator('.del'), whole = page.getByRole('button', { name: 'Delete the challenge' });
  await rude.click();
  await expect(rude).toHaveText('Delete this ghost?');
  await expect(rude).toBeInViewport({ ratio: 1 }); // with the name beside it, without scrolling the table
  await expect(row('Rude').getByText('Rude')).toBeInViewport({ ratio: 0.95 });
  await page.screenshot({ path: 'production/qa/evidence/monitor-delete-phone-2026-12-26.png' });
  await whole.click();
  await expect(rude).toHaveText('Delete');
  await rude.click();
  await rude.click();
  await expect(row('Rude')).toHaveCount(0);
  await expect(row('Ugo')).toHaveCount(1);
  expect(await (await fetch(`${server.url}/ghosts/${code}`)).text()).not.toContain('Rude');

  await whole.click();
  await page.locator('#view .bar .del.sure').click();
  await expect(page.getByText('Newest first; choose one to see its ghosts.')).toBeVisible();
  await expect(row(code)).toHaveCount(0);
  expect((await fetch(`${server.url}/ghosts/${code}`)).status).toBe(404);

  await page.getByRole('button', { name: 'Rooms' }).click();
  const close = row(room.code).locator('.del');
  await close.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'production/qa/evidence/monitor-rooms-phone-2026-12-26.png' });
  const told = new Promise<string>(resolve => host.addEventListener('message', e => resolve(String(e.data)), { once: true }));
  await close.click();
  await expect(close).toHaveText('Close it for everyone?');
  await expect(close).toBeInViewport({ ratio: 1 });
  await close.click();
  expect(JSON.parse(await told)).toEqual({ r: 'closed', reason: 'removed' });
  await expect(row(room.code)).toHaveCount(0);
  await page.context().close();
});
