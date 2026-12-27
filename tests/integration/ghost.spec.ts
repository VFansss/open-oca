// Playwright: the ghost challenge (GDD 33, ADR-0015) through its real screens, between browsers
// that never play at the same time: one launches it and gets a code, others open the link, play
// the same questions once and read the leaderboard.
// The room server is server/'s Bun adapter in its own process (relay-server.ts); the pages reach
// it through `?relay=`, which the shared link keeps. With `manual=1` a check's steps are the
// challenge's real time.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BunProcess } from '../../server/tests/adapters/bun-process';
import type { GhostRun, GhostView } from '../../server/src/core/ghost-protocol';
import { startRelay } from './relay-server';

// Each check has its own challenge and its own browsers: they run side by side, a server each.
test.describe.configure({ mode: 'parallel' });
test.use({ actionTimeout: 10_000 });

let server: BunProcess;
test.beforeAll(async () => { server = await startRelay(); });
test.afterAll(async () => { await server.close(); });

/** The page driven by the check's steps; with `code`, as if its link had been opened. The real link keeps none of a check's settings. */
const build = (more = '', code = ''): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&cheap=1${more}&relay=${encodeURIComponent(server.url)}${code ? `#ghost=${code}` : ''}`;
const DAY = '2026-12-26';
const shot = (p: Page, name: string): Promise<Buffer> => p.screenshot({ path: `production/qa/evidence/ghost-${name}-${DAY}.png` });

const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };

interface RaceState { code: string | null; n: number; right: number; total: number; ms: number; ghosts: number; order: { id: string; order: number[] }[] }
interface State { scene: string; paused: boolean; ruleset: string; theme: string; board: number | null; race: RaceState | null; ghostResult: { state: string; code: string | null; rows: number } | null }
const state = (p: Page): Promise<State> => p.evaluate(() => window.game!.state as unknown as State);

/** A page of its own browser: its own memory, so its own GUID. */
async function browserOf(browser: Browser, viewport = DESKTOP, locale = 'en-US'): Promise<{ ctx: BrowserContext; page: Page; errors: string[] }> {
  const ctx = await browser.newContext({ viewport, locale }), page = await ctx.newPage(), errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  // A refused or missing answer of the server is logged by the browser itself: that is no error of the page.
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}

async function goto(p: Page, url: string): Promise<void> {
  await p.goto(url);
  await expect.poll(() => p.evaluate(() => typeof window.game?.step)).toBe('function');
}

/** From the main menu to the lobby of the challenge. */
async function toChallengeLobby(p: Page, mode = 'The wise goose', ruleset = 'The challenge'): Promise<void> {
  await p.locator('.mainmenu .newlocal').click();
  await p.locator('.picker .pick-mode', { hasText: mode }).click();
  await p.locator('.picker .pick-ruleset', { hasText: ruleset }).click();
  await p.locator('.picker .next').click();
  await expect(p.locator('.lobby .kindtag.async')).toBeVisible();
}

/**
 * Plays the challenge on the page: a character a question, `r` right, `w` wrong, `-` out of time,
 * each answer after `wait` steps; stops with the questions after `plan` still to come, or at the end.
 */
const play = (p: Page, plan: string, wait = 6): Promise<void> => p.evaluate(({ plan, wait }) => {
  const g = window.game!, race = (): { n: number; order: { order: number[] }[] } | null => (g.state as unknown as { race: { n: number; order: { order: number[] }[] } | null }).race;
  let done = -1;
  for (let i = 0; i < 60_000 && g.scene === 'play'; i++) {
    if (document.querySelector('.card.question:not(.hidden):not(.revealed) .opts button:not([disabled])')) {
      const r = race()!;
      if (done < 0) done = r.n - 1;
      if (r.n > done) {
        const how = plan[0];
        if (how === undefined) break;
        plan = plan.slice(1);
        done = r.n;
        if (how !== '-') {
          g.step(wait, false);
          const right = r.order[r.n - 1].order.indexOf(0);
          g.press(`Digit${(how === 'r' ? right : (right + 1) % 4) + 1}`);
        }
      }
    }
    g.step(1, false);
  }
  g.step(1, true);
}, { plan, wait });

/** Launches a challenge from the lobby and plays it to the results; gives its link. */
async function launch(p: Page, name: string, plan: string): Promise<string> {
  await p.locator('.lobby .seat .name').fill(name);
  await p.locator('.lobby .start').click();
  await expect.poll(async () => (await state(p)).scene).toBe('play');
  await play(p, plan);
  await expect.poll(async () => (await state(p)).ghostResult?.state, { timeout: 15_000 }).toBe('done');
  const said = await p.locator('.gshare .copylink').getAttribute('data-toast');
  const link = /\S+#ghost=\S+$/.exec(said ?? '')?.[0];
  expect(link).toMatch(/#ghost=[2-9A-Z]{6}$/);
  return link!;
}

const codeOf = (link: string): string => /#ghost=(\w+)$/.exec(link)![1];

/** Nothing scrolls sideways: not the page, and no box of the screen. */
const sideways = (p: Page): Promise<string[]> => p.evaluate(() => [document.documentElement, ...document.querySelectorAll<HTMLElement>('.hud .panel, .hud .panel *')]
  .filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflowX !== 'visible' && getComputedStyle(e).display !== 'inline')
  .map(e => `${e.tagName}.${e.className}: ${e.scrollWidth} > ${e.clientWidth}`));

/** The page has no sideways scroll at 390 px nor at 360, and gets its screenshot at 390. */
async function phoneShot(p: Page, name: string): Promise<void> {
  await p.setViewportSize({ width: 360, height: 740 });
  expect(await sideways(p), `${name} at 360 px`).toEqual([]);
  await p.setViewportSize(PHONE);
  expect(await sideways(p), `${name} at 390 px`).toEqual([]);
  await p.evaluate(() => window.game!.step(1, true));
  await shot(p, name);
}

/** Another player, without a browser: starts the challenge and sends `moves`, or leaves it halfway with null. */
async function challenger(code: string, n: number, name: string, answers: { moves: string; ms: number[] } | null, figure = ''): Promise<GhostRun[]> {
  const post = async (path: string, body: object): Promise<Response> => fetch(`${server.url}/ghosts/${code}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const guid = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const started = await post('/start', { guid, name, figure });
  expect(started.status).toBe(200);
  const { runs } = (await started.json()) as { runs: GhostRun[] };
  if (!answers) return runs;
  await new Promise(r => setTimeout(r, answers.ms.reduce((a, b) => a + b, 0) + 50)); // the server believes no more time than has passed
  const finished = await post('/finish', { guid, ...answers });
  expect(finished.status).toBe(200);
  return runs;
}

test('one launches a challenge, another plays the same questions once and both are on the leaderboard (GDD 33 AC-01, AC-05, AC-10, AC-13, AC-17)', { tag: '@ci' }, async ({ browser }) => {
  test.setTimeout(120_000);
  const ada = await browserOf(browser);
  await goto(ada.page, build());
  await toChallengeLobby(ada.page);
  // AC-13: one seat, a player's, with no level, no kind and nobody to add.
  await expect(ada.page.locator('.lobby .seat')).toHaveCount(1);
  await expect(ada.page.locator('.lobby .seat .kind, .lobby .seat .level, .lobby .addseat')).toHaveCount(0);
  // Without a name there is nothing to show the others: the lobby asks for it.
  await ada.page.locator('.lobby .start').click();
  await expect(ada.page.locator('.lobby .noname')).toBeVisible();
  expect((await state(ada.page)).scene).toBe('lobby');
  await shot(ada.page, 'lobby');

  const link = await launch(ada.page, 'Ada', 'rrrrrrrrrrww');
  // AC-01: as many tiles as questions, and the end after the last one, with no die.
  expect((await state(ada.page)).board).toBe(12);
  const log = await ada.page.evaluate(() => (window.game!.events as { type: string }[]).filter(e => e.type === 'questionDrawn' || e.type === 'answered').length);
  expect(log).toBe(24);
  await expect(ada.page.locator('.ghostresults h1')).toHaveText('10 of 12 right');
  await expect(ada.page.locator('.gshare .code')).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  await shot(ada.page, 'launched');
  // AC-10: Enter does not close them.
  await ada.page.evaluate(() => { const g = window.game!; g.press('Enter'); g.step(2, true); });
  expect((await state(ada.page)).scene).toBe('results');

  // Another browser, from the link: who, what, the leaderboard without the answers, the name, "Play".
  const bea = await browserOf(browser), NAME = '<img src=x>';
  await goto(bea.page, link);
  await expect(bea.page.locator('.ghost h1')).toHaveText('Ada challenges you');
  await goto(bea.page, build('', codeOf(link)));
  await expect(bea.page.locator('.ghost h1')).toHaveText('Ada challenges you');
  await expect(bea.page.locator('.gboard .grow')).toHaveCount(1);
  await expect(bea.page.locator('.gboard button.gline')).toHaveCount(0);
  await shot(bea.page, 'received');
  await bea.page.locator('.ghost .play').click();
  await expect(bea.page.locator('.ghost .noname')).toBeVisible();
  await bea.page.locator('.ghost .name').fill(NAME);
  await bea.page.locator('.ghost .play').click();
  await expect.poll(async () => (await state(bea.page)).scene).toBe('play');
  const race = (await state(bea.page)).race!;
  expect(race).toMatchObject({ code: codeOf(link), total: 12, ghosts: 1 });
  const asked = await fetch(`${server.url}/ghosts/${codeOf(link)}`).then(r => r.json() as Promise<GhostView>);
  expect(race.order).toEqual(asked.questions);
  await play(bea.page, 'rrr');
  await expect(bea.page.locator('.racechip')).toHaveAttribute('aria-label', /^Question 4 of 12, 3 right/);
  await shot(bea.page, 'question');
  await play(bea.page, 'rrrrrrrrr');
  await expect.poll(async () => (await state(bea.page)).ghostResult?.state, { timeout: 15_000 }).toBe('done');
  await expect(bea.page.locator('.gplace')).toHaveText('You are number 1 of 2');
  // AC-17: a name made of markup is read, not run.
  await expect(bea.page.locator('.gboard .grow.you .nm b')).toHaveText(NAME);
  await expect(bea.page.locator('.gboard img')).toHaveCount(0);
  // Having finished, the answers of everyone open on a tap.
  await bea.page.locator('.gboard button.gline', { hasText: 'Ada' }).click();
  await expect(bea.page.locator('.gboard .grow', { hasText: 'Ada' }).locator('.ganswers > li.no')).toHaveCount(2);
  await shot(bea.page, 'results');

  // AC-05: the link again: the leaderboard, and no second attempt, not even by asking the server.
  await bea.page.reload();
  await expect(bea.page.locator('.ghost .gturn')).toHaveText('You have played this challenge: one attempt each.');
  await expect(bea.page.locator('.ghost .play')).toHaveCount(0);
  await expect(bea.page.locator('.gboard .grow')).toHaveCount(2);
  const again = await bea.page.evaluate(async ({ url }) => {
    const guid = (JSON.parse(localStorage.getItem('open-oca.ghosts')!) as { guid: string }).guid;
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ guid, name: 'Bea', figure: '' }) });
    return r.json() as Promise<unknown>;
  }, { url: `${server.url}/ghosts/${codeOf(link)}/start` });
  expect(again).toEqual({ refused: 'already_played' });

  // Ada finds it in "Your challenges", with the new leaderboard.
  await goto(ada.page, build());
  await ada.page.locator('.mainmenu .uitoggle').click(); // from here in the dark interface
  await ada.page.locator('.mainmenu .myghostsbtn').click();
  await ada.page.locator('.gitem').click();
  await expect(ada.page.locator('.ghost h1')).toHaveText('Your challenge');
  await expect(ada.page.locator('.gboard .grow')).toHaveCount(2);
  await ada.page.locator('.gboard .grow.you button.gline').click();
  await ada.page.locator('.gboard').evaluate(e => { e.scrollTop = e.scrollHeight; });
  await shot(ada.page, 'mine-dark');
  expect([...ada.errors, ...bea.errors]).toEqual([]);
  await ada.ctx.close();
  await bea.ctx.close();
});

test('a challenge received counts down with its rules first, and the only attempt is used when the match starts (GDD 22 rule 5g, GDD 33 rule 8)', async ({ browser }) => {
  const ada = await browserOf(browser);
  await goto(ada.page, build());
  await toChallengeLobby(ada.page);
  const link = await launch(ada.page, 'Ada', 'rrrrrrrrrrrr');
  await ada.ctx.close();

  const { ctx, page, errors } = await browserOf(browser);
  const started: string[] = [];
  page.on('request', r => { if (/\/start$/.test(r.url())) started.push(r.url()); });
  await goto(page, build('&countdown=1', codeOf(link)));
  await page.locator('.ghost .name').fill('Bea');
  await page.locator('.ghost .play').click();
  await expect(page.locator('.countdown .num')).toHaveText('5');
  await expect(page.locator('.countdown .rules .howto section').first()).toBeVisible();
  await page.evaluate(() => window.game!.step(60 * 4));
  expect(started).toEqual([]);
  expect((await state(page)).scene).toBe('ghost');
  await page.evaluate(() => window.game!.step(70));
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  expect(started).toHaveLength(1);
  await expect(page.locator('.countdown')).toBeHidden();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('the clock of a question runs in the pause menu, leaving asks twice, and a page closed halfway is an attempt used (GDD 33 AC-04, AC-06)', async ({ browser }) => {
  test.setTimeout(120_000);
  const ada = await browserOf(browser);
  await goto(ada.page, build());
  await toChallengeLobby(ada.page);
  const link = await launch(ada.page, 'Ada', 'rrrrrrrrrrrr');

  const { page, ctx, errors } = await browserOf(browser);
  await goto(page, build('', codeOf(link)));
  await page.locator('.ghost .name').fill('Bea');
  await page.locator('.ghost .play').click();
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await play(page, 'rrrr');
  const before = (await state(page)).race!;
  expect(before).toMatchObject({ n: 5, right: 4 });

  // AC-04: three seconds in the pause menu are three seconds of the answer.
  await page.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(1); g.step(180); });
  expect((await state(page)).paused).toBe(true);
  expect((await state(page)).race!.ms - before.ms).toBeGreaterThanOrEqual(3000);
  // The first press of "Leave" says what is lost, the second leaves.
  await page.locator('.quit:visible').click();
  await expect(page.locator('.quitwarning')).toHaveText('If you leave now, your only attempt is gone.');
  expect((await state(page)).scene).toBe('play');
  await shot(page, 'pause');
  // The time runs out there too: the answer is wrong, and the next question comes after the pause.
  await page.evaluate(() => { const g = window.game!; g.step(60 * 40); g.press('Escape'); g.step(1); });
  await play(page, 'r');
  expect((await state(page)).race).toMatchObject({ right: 5 });
  const answered = await page.evaluate(() => (window.game!.events as { type: string; index?: number | null }[]).filter(e => e.type === 'answered').map(e => e.index ?? null));
  expect(answered[4]).toBeNull();

  // AC-06: the page closed and opened again: the browser asked first, and the attempt is used.
  const asked: string[] = [];
  page.on('dialog', d => { asked.push(d.type()); void d.accept(); });
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
  await expect(page.locator('.ghost .gturn')).toHaveText('You left this challenge halfway: the attempt is used.');
  await expect(page.locator('.ghost .play')).toHaveCount(0);
  await expect(page.locator('.gboard .grow').last()).toContainText('Bea');
  await expect(page.locator('.gboard .grow').last()).toContainText('Not finished');
  // The answers are for who has finished.
  await expect(page.locator('.gboard button.gline')).toHaveCount(0);
  expect([...ada.errors, ...errors]).toEqual([]);
  await ada.ctx.close();
  await ctx.close();
});

test('a result the server did not take is kept and goes by itself when it is back (GDD 33 AC-11)', async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, ctx, errors } = await browserOf(browser);
  await goto(page, build());
  await toChallengeLobby(page);
  await page.route(/\/ghosts/, r => r.abort());
  await page.locator('.lobby .seat .name').fill('Ada');
  await page.locator('.lobby .start').click();
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await play(page, 'rrrrrrwwwwww');
  await expect.poll(async () => (await state(page)).ghostResult?.state).toBe('unsent');
  await expect(page.locator('.ghostresults .gnote')).toHaveText(/^The server does not answer\. Your result is saved here/);
  await expect(page.locator('.gshare')).toHaveCount(0);
  await shot(page, 'unsent');
  // The page closed with the server still away: the result waits in "Your challenges".
  await page.reload();
  await page.locator('.mainmenu .myghostsbtn').click();
  await expect(page.locator('.gitem')).toContainText('To send');
  // The server is back: opening the page again is enough.
  await page.unroute(/\/ghosts/);
  await page.reload();
  await page.locator('.mainmenu .myghostsbtn').click();
  await expect(page.locator('.gitem')).toContainText('Place 1 of 1');
  await page.locator('.gitem').click();
  await expect(page.locator('.gboard .grow.you')).toContainText('6/12');
  expect(errors).toEqual([]);
  await ctx.close();
});

test('on a phone in Italian: six rows on the leaderboard, your row in sight and nothing scrolling sideways (GDD 33 AC-15)', async ({ browser }) => {
  test.setTimeout(120_000);
  const ada = await browserOf(browser, PHONE, 'it-IT');
  await goto(ada.page, build());
  await ada.page.locator('.mainmenu .newlocal').click();
  await ada.page.locator('.picker .pick-mode', { hasText: "L'oca sapiente" }).click();
  await ada.page.locator('.picker .pick-ruleset', { hasText: 'La sfida' }).click();
  await phoneShot(ada.page, 'phone-pick');
  await ada.page.locator('.picker .next').click();
  await phoneShot(ada.page, 'phone-lobby');
  const link = await launch(ada.page, 'Alessandra Maria', 'rrrrrrrwwwww'), code = codeOf(link);
  await phoneShot(ada.page, 'phone-launched');

  const ms = Array<number>(12).fill(20);
  await Promise.all([
    challenger(code, 1, 'Bruno', { moves: '0123'.repeat(3), ms }), challenger(code, 2, 'Carla', { moves: '3210'.repeat(3), ms }),
    challenger(code, 3, 'Dino', { moves: '-'.repeat(12), ms }), challenger(code, 4, 'Elisabetta', null),
  ]);

  const { page, ctx, errors } = await browserOf(browser, PHONE, 'it-IT');
  await goto(page, build('', code));
  await expect(page.locator('.ghost h1')).toHaveText('Alessandra Maria ti sfida');
  await expect(page.locator('.gboard .grow')).toHaveCount(5);
  await phoneShot(page, 'phone-received');
  await page.locator('.ghost .name').fill('Federico');
  await page.locator('.ghost .play').click();
  await expect.poll(async () => (await state(page)).scene).toBe('play');
  await play(page, 'rr');
  await phoneShot(page, 'phone-question');
  await play(page, 'wwwwwrrwww');
  await expect.poll(async () => (await state(page)).ghostResult?.state, { timeout: 15_000 }).toBe('done');
  await expect(page.locator('.gboard .grow')).toHaveCount(6);
  // Your row is in sight, whatever its place, inside the list's own box.
  const seen = await page.evaluate(() => {
    const list = document.querySelector('.gboard')!.getBoundingClientRect(), you = document.querySelector('.grow.you')!.getBoundingClientRect();
    return you.top >= list.top - 1 && you.bottom <= list.bottom + 1;
  });
  expect(seen).toBe(true);
  await phoneShot(page, 'phone-results');
  await page.locator('.gboard .grow.you button.gline').click();
  await phoneShot(page, 'phone-answers');
  await goto(page, build());
  await page.locator('.mainmenu .myghostsbtn').click();
  await phoneShot(page, 'phone-mine');
  expect([...ada.errors, ...errors]).toEqual([]);
  await ada.ctx.close();
  await ctx.close();
});

interface GhostLook { name: string; tile: number; right: number; hopping: boolean; mark: boolean | null }
interface Track { ms: number; ghosts: GhostLook[] }

/** Answers the question on the screen after `wait` steps; gives the ghosts while its card is up and once they have stopped after it, and whether any hopped. */
const answerAndWatch = (p: Page, wait: number): Promise<{ under: Track; after: Track; hopped: boolean; calls: number }> => p.evaluate(wait => {
  const g = window.game!, card = (): boolean => !!document.querySelector('.card:not(.hidden)');
  type S = { race: { n: number; ms: number; order: { order: number[] }[] }; ghosts: GhostLook[]; render: { calls: number } };
  const s = (): S => g.state as unknown as S, track = (): Track => ({ ms: s().race.ms, ghosts: s().ghosts });
  for (let i = 0; i < 3000 && !document.querySelector('.card.question:not(.hidden):not(.revealed) .opts button:not([disabled])'); i++) g.step(1, false);
  g.step(wait, false);
  const under = track(), r = s().race;
  g.press(`Digit${r.order[r.n - 1].order.indexOf(0) + 1}`);
  for (let i = 0; i < 3000 && card(); i++) g.step(1, false);
  let hopped = false;
  g.step(2, true);
  const calls = s().render.calls;
  for (let i = 0; i < 100 && !card(); i++) { hopped ||= s().ghosts.some(x => x.hopping); g.step(1, false); }
  return { under, after: track(), hopped, calls };
}, wait);

test('the ghosts run beside you on your answering time, seen once the card has gone, and never say what they answered (GDD 33 rule 9, AC-08)', async ({ browser }) => {
  test.setTimeout(120_000);
  const ada = await browserOf(browser);
  await goto(ada.page, build());
  await toChallengeLobby(ada.page);
  const code = codeOf(await launch(ada.page, 'Alessandra M', 'rrrwrrrwrrrr')), of = (each: number): { moves: string; ms: number[] } => ({ moves: '0123'.repeat(3), ms: Array<number>(12).fill(each) });
  await Promise.all([
    challenger(code, 1, 'Bruno', of(200), 'arch-1'), challenger(code, 2, 'Carla', of(350), 'arch-2'), challenger(code, 3, 'Dino', of(500), 'arch-3'),
    challenger(code, 4, 'Elisabetta', of(700), 'arch-4'), challenger(code, 5, 'Fabio', of(710), 'arch-5'),
  ]);
  const runs = await challenger(code, 6, 'Gina', null);
  expect(runs).toHaveLength(6);
  // GDD 33, G2.
  const g2 = (r: GhostRun, ms: number): Pick<GhostLook, 'tile' | 'right'> => {
    const answered = r.ms.filter((_, i) => r.ms.slice(0, i + 1).reduce((a, b) => a + b, 0) <= ms).length;
    return { tile: Math.min(12, 1 + answered), right: [...r.ok.slice(0, answered)].filter(c => c === '1').length };
  };

  const follow = async (still: boolean, viewport: typeof PHONE, name: string): Promise<void> => {
    const { ctx, page, errors } = await browserOf(browser, viewport, still ? 'it-IT' : 'en-US');
    await page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference', colorScheme: still ? 'dark' : 'light' });
    await goto(page, build('', code).replace('&cheap=1', '')); // at full quality: the names on the table are read in the picture
    await page.locator('.ghost .name').fill(name);
    await page.locator('.ghost .play').click();
    await expect.poll(async () => (await state(page)).scene).toBe('play');
    const looks = await page.evaluate(() => (window.game!.state as unknown as { ghosts: GhostLook[] }).ghosts);
    // Five of the six: who launched it, whatever the score, then the best.
    expect(looks).toHaveLength(5);
    expect(looks[0].name).toBe('Alessandra M');
    expect(looks.every(g => g.tile === 1 && g.right === 0 && g.mark === null)).toBe(true);
    let before = looks, ran = false;
    for (let i = 0; i < 4; i++) {
      const { under, after, hopped, calls } = await answerAndWatch(page, 30);
      // Behind the card they wait, however much time the answer takes.
      expect(under.ghosts.map(g => g.tile)).toEqual(before.map(g => g.tile));
      for (const g of after.ghosts) expect({ tile: g.tile, right: g.right }, `${g.name} after ${after.ms} ms`).toEqual(g2(runs.find(r => r.name === g.name)!, after.ms));
      expect(calls).toBeLessThanOrEqual(200); // GDD 17
      ran ||= hopped;
      before = after.ghosts;
    }
    expect(new Set(before.map(g => g.tile)).size).toBeGreaterThan(2);
    expect(ran).toBe(!still); // reduced motion: there at once
    await page.evaluate(() => window.game!.step(1, true));
    await shot(page, still ? 'phone-running' : 'running');
    expect(errors).toEqual([]);
    await ctx.close();
  };
  await Promise.all([follow(false, DESKTOP, 'Hugo'), follow(true, PHONE, 'Ivo')]);
  expect(ada.errors).toEqual([]);
  await ada.ctx.close();
});

test('a code typed opens its challenge; a wrong one, another pack or a changed question say why it is not played; a room does not offer it (GDD 33 AC-03, AC-13)', async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, ctx, errors } = await browserOf(browser);
  await goto(page, build());
  await toChallengeLobby(page);
  const code = codeOf(await launch(page, 'Ada', 'rrrrrrrrrrrr'));
  const made = await fetch(`${server.url}/ghosts/${code}`).then(r => r.json() as Promise<GhostView>);
  /** The same challenge launched by somebody else, with something changed; gives its code. */
  const copy = async (n: number, more: object): Promise<string> => {
    const { game, setup, questions, check } = made;
    const r = await fetch(`${server.url}/ghosts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      guid: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, name: 'Gio', figure: '', game, setup, questions, check, moves: '0'.repeat(12), ms: Array<number>(12).fill(1000), ...more,
    }) });
    expect(r.status).toBe(201);
    return ((await r.json()) as { code: string }).code;
  };
  const other = await copy(1, { check: 'f'.repeat(made.check.length) }), far = await copy(2, { setup: made.setup.replace(/^openoca@/, 'faraway@') }), good = await copy(3, {});

  const typed = async (text: string): Promise<void> => { await page.locator('.ghostcode').fill(text); await page.locator('.opencode').click(); };
  await goto(page, build());
  await page.locator('.mainmenu .myghostsbtn').click();
  await typed('hello');
  await expect(page.locator('.gcode .bad')).toHaveText('This is not a challenge code.');
  await typed('222-222');
  await expect(page.locator('.ghost .bad')).toHaveText('This challenge has expired, or the code is wrong.');
  await page.locator('.ghost .back').click();
  await typed(other);
  await expect(page.locator('.ghost .gturn')).toHaveText(/^A question of this challenge is different in your pack/);
  await expect(page.locator('.ghost .play')).toHaveCount(0);
  await page.locator('.ghost .back').click();
  await typed(far);
  await expect(page.locator('.ghost .gturn')).toHaveText(/^This challenge needs the pack faraway /);
  await expect(page.locator('.ghost .loadpack')).toBeVisible();
  await page.locator('.ghost .back').click();
  // Lower case, with its dash, in the lobby's own field.
  await page.locator('.myghosts .back').click();
  await toChallengeLobby(page);
  await typed(`${good.slice(0, 3)}-${good.slice(3)}`.toLowerCase());
  await expect(page.locator('.ghost h1')).toHaveText('Gio challenges you');
  await expect(page.locator('.ghost .play')).toBeEnabled();

  // A link cut on the way says so, instead of opening the menu as if nothing had been asked.
  const cut = await browserOf(browser);
  await goto(cut.page, build('', '7AH'));
  await expect(cut.page.locator('.ghost .bad')).toHaveText('This challenge has expired, or the code is wrong.');

  // AC-13: in an online room the challenge is not among the Rulesets.
  await goto(cut.page, build('&scene=online-lobby'));
  await cut.page.locator('.lobby .change').click();
  await cut.page.locator('.picker .pick-mode', { hasText: 'The wise goose' }).click();
  await expect(cut.page.locator('.picker .pick-ruleset', { hasText: 'Feathers at stake' })).toBeVisible();
  await expect(cut.page.locator('.picker .pick-ruleset', { hasText: 'The challenge' })).toHaveCount(0);
  expect([...errors, ...cut.errors]).toEqual([]);
  await ctx.close();
  await cut.ctx.close();
});
