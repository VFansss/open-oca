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

test('AC-17, AC-18: the challenges and their ghosts, with a name that tries to run code', async ({ page }) => {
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
