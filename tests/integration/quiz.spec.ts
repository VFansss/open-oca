// The quiz mode, "The wise goose" (design/gdd/quiz-mode.md, GDD 34): picked from the first
// step, a question on screen with its countdown, the answer revealed, the tokens, the results.
// Evidence for AC-01, AC-06, AC-13, AC-15.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DAY = '2026-12-19';
const shot = (page: Page, name: string): Promise<Buffer> => page.screenshot({ path: `production/qa/evidence/quiz-${name}-${DAY}.png` });

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** From the main menu to a quiz match: Local match, the Mode, Next, the theme, then Start in the lobby. */
async function startQuiz(page: Page, theme?: string, ruleset?: string): Promise<void> {
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-mode', { hasText: 'The wise goose' }).click();
  if (ruleset) await page.locator('.picker .pick-ruleset', { hasText: ruleset }).click();
  await page.locator('.picker .next').click();
  if (theme) await page.locator('.lobby select.theme').selectOption(theme);
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
}

/** Steps until a question waits for this screen's human; false if none came. */
function untilOwnQuestion(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 40000 && g.scene === 'play'; n++) {
      const s = g.state as { humanTurn: boolean };
      if (s.humanTurn && document.querySelector('.card.question:not(.hidden) .opts button:not([disabled])')) { g.step(1); return true; }
      if (s.humanTurn && !document.querySelector('.card.question:not(.hidden)')) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  });
}

test('the wise goose is a Mode of the first step, under the classic (GDD 34 AC-01)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu');
  await page.locator('.mainmenu .newlocal').click();
  await expect(page.locator('.picker .pick-mode')).toHaveText([/^ClassicPvP$/, /^The fox's denCoop$/, /^The wise goosePvP$/, /^Everyone against the foxCoop$/, /^SprintPvP$/]); // each with its kind, GDD 35 rule 26
  await page.locator('.picker .pick-mode', { hasText: 'The wise goose' }).click();
  await expect(page.locator('.picker .pick-row.chosen b')).toHaveText('The wise goose');
  await shot(page, 'pick-mode');
  expect(errors).toEqual([]);
});

test('a question: its answers and countdown, a key answers, the reveal, the token in the row (GDD 34 AC-06, AC-15)', { tag: '@ci' }, async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=2');
  await startQuiz(page);
  expect(await untilOwnQuestion(page)).toBe(true);
  const card = page.locator('.card.question');
  await expect(card.locator('.opts button')).toHaveCount(4);
  await expect(card.locator('.bar.timer')).toBeVisible();
  await expect(card.locator('.secs')).toHaveText(/^\d+$/);
  await page.evaluate(() => window.game!.step(60));
  await shot(page, 'question-desktop');

  // Key 2 answers with the second answer shown; the card stays and reveals.
  await page.evaluate(() => { const g = window.game!; g.press('Digit2'); g.step(3); });
  await expect(card).toHaveClass(/revealed/);
  await expect(card.locator('.opts button.right')).toHaveCount(1);
  const wrong = await card.locator('.opts button.wrong').count();
  await shot(page, wrong ? 'reveal-wrong' : 'reveal-right');
  const answered = await page.evaluate(() => (window.game!.events as { type: string; index?: number | null }[]).filter(e => e.type === 'answered').at(-1));
  expect(answered).toMatchObject({ index: 1 });

  // The rows show a feather per category.
  await expect(page.locator('.players .player').first().locator('.tokens .feather')).toHaveCount(6);
  expect(errors).toEqual([]);
});

test('a question that nobody answers runs out: a wrong answer (GDD 34 AC-07)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=1');
  await startQuiz(page);
  expect(await untilOwnQuestion(page)).toBe(true);
  const timeout = await page.evaluate(() => {
    const g = window.game!;
    const events = g.events as { type: string; index?: number | null }[];
    const before = events.filter(e => e.type === 'answered').length;
    for (let n = 0; n < 60 * 30; n++) { g.step(1, false); if (events.filter(e => e.type === 'answered').length > before) break; }
    return events.filter(e => e.type === 'answered').at(-1);
  });
  expect(timeout).toMatchObject({ index: null, correct: false });
  expect(errors).toEqual([]);
});

test('on a phone the answers are in the card, one under the other (GDD 34 Edge Cases)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=2');
  await startQuiz(page);
  expect(await untilOwnQuestion(page)).toBe(true);
  const buttons = page.locator('.card.question .opts button');
  await expect(buttons).toHaveCount(4);
  await expect(buttons.first()).toBeVisible();
  await expect(page.locator('.actions .act')).toHaveCount(0);
  await shot(page, 'question-phone');
  expect(errors).toEqual([]);
});

test('on a handheld the log leaves the question its countdown (GDD 34 rule 14, M-13)', async ({ page }) => {
  await page.setViewportSize({ width: 853, height: 480 });
  const errors = await open(page, 'manual=1&cheap=1&scene=menu&seed=3&ai=2');
  await startQuiz(page);
  expect(await untilOwnQuestion(page)).toBe(true);
  // Nothing covers the seconds left.
  expect(await page.locator('.card.question .secs').evaluate(e => {
    const r = e.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.card, .eventlog')?.classList.contains('question');
  })).toBe(true);
  expect(errors).toEqual([]);
});

test('the results rank by tokens and show them (GDD 34 AC-13)', async ({ page }) => {
  // Five feathers of six from the start: the first right answer on the sixth wins.
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files);
      const path = 'attributes/quiz.json';
      const list = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { id: string; initial?: number }[];
      for (const a of list) if (a.id.startsWith('feather_') && a.id !== 'feather_games') a.initial = 1;
      out.set(path, new TextEncoder().encode(JSON.stringify(list)));
      return out;
    };
  });
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=3');
  await startQuiz(page);
  // The human lets its questions run out; an AI wins at its first right answer on games.
  const over = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 400000 && g.scene === 'play'; n++) {
      const s = g.state as { humanTurn: boolean };
      if (s.humanTurn && !document.querySelector('.card.question:not(.hidden)')) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    g.step(1);
    return g.scene;
  });
  expect(over).toBe('results');
  await expect(page.locator('.results li').first().locator('.tokens .feather.held')).toHaveCount(6);
  await shot(page, 'results');
  expect(errors).toEqual([]);
});

test('the board wraps: question tiles in their category colours, the arrow after the last tile (GDD 34 rule 5, AC-15)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=3');
  await startQuiz(page);
  expect(await page.evaluate(() => (window.game!.state as { board: number }).board)).toBe(42);
  // Play (the human's questions run out, its chance cards take the first option) until a pawn's move past tile 42 is on screen.
  const lapped = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 400000 && g.scene === 'play'; n++) {
      const s = g.state as { humanTurn: boolean; hold: { type: string; seq: number } | null };
      if (s.humanTurn && !document.querySelector('.card.question:not(.hidden)')) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
      const h = (g.state as typeof s).hold;
      if (h?.type === 'moved') {
        const e = (g.events as { seq: number; type: string; path?: number[] }[]).find(x => x.seq === h.seq);
        if (e?.path?.includes(42) && e.path.includes(1)) { g.step(12); return true; }
      }
    }
    return false;
  });
  expect(lapped).toBe(true);
  await shot(page, 'wrap-arrow');
  expect(errors).toEqual([]);
});

test('in a dark theme the question tiles keep their category colours (GDD 34 rule 7, playtest of 2026-12-20)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=2');
  await startQuiz(page, 'cyberpunk');
  expect(await page.evaluate(() => (window.game!.state as { theme: string }).theme)).toBe('cyberpunk');
  await page.evaluate(() => window.game!.step(30));
  await shot(page, 'board-cyberpunk');
  expect(errors).toEqual([]);
});

// Playtest of 2026-12-28: tile 22 said "You pay the toll", the words that theme has for tile 22 of the classic board.
test('on a phone, in a theme with its own tile names, a question tile still says it is a question (GDD 32 rule 12b)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=3');
  await startQuiz(page, 'cyberpunk');
  const said = await page.evaluate(() => {
    const g = window.game!, on = new Map<number, string>();
    let tile = 0;
    // Until tiles 6 and 22, renamed on the classic board, have both been landed on.
    for (let n = 0; n < 60000 && g.scene === 'play' && !(on.has(6) && on.has(22)); n++) {
      if ((g.state as { humanTurn: boolean }).humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
      const effect = document.querySelector('.toast:not(.hidden) .effect')?.textContent;
      const last = (g.events as { type: string; index?: number }[]).filter(e => e.type === 'landed').at(-1);
      if (last?.index !== undefined && last.index !== tile) { tile = last.index; }
      if (effect && !on.has(tile)) on.set(tile, effect);
    }
    g.step(1, true);
    return [...on];
  });
  const text = new Map(said);
  expect([text.get(6), text.get(22)]).toEqual(['A question of nature.', 'A question of history.']);
  await page.screenshot({ path: 'production/qa/evidence/quiz-toast-cyberpunk-phone-2026-12-28.png' });
  expect(errors).toEqual([]);
});

test('a right answer turns green, gives the feather and its line in the log (GDD 34 rules 15–16, AC-14, AC-15)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=2');
  await startQuiz(page);
  expect(await untilOwnQuestion(page)).toBe(true);
  // The right answer's place on screen, from the log: `order` says where each answer is shown.
  const right = await page.evaluate(() => {
    const drawn = (window.game!.events as { type: string; order?: number[] }[]).filter(e => e.type === 'questionDrawn').at(-1)!;
    return drawn.order!.indexOf(0);
  });
  await page.evaluate(k => { const g = window.game!; g.press(`Digit${k + 1}`); g.step(3); }, right);
  const card = page.locator('.card.question');
  await expect(card).toHaveClass(/revealed/);
  await expect(card.locator('.opts button').nth(right)).toHaveClass(/right/);
  await expect(card.locator('.opts button.wrong')).toHaveCount(0);
  await expect(card.locator('.who')).toContainText('right answer');
  // The player's face over the card's top edge is whole, not cut by the card (playtest of 2026-12-21).
  const faceTop = await card.locator('.face').evaluate(f => {
    const r = f.getBoundingClientRect();
    return f.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 8));
  });
  expect(faceTop).toBe(true);
  await shot(page, 'reveal-right');
  // After the reveal, the feather is held in the row.
  await page.evaluate(() => window.game!.step(180));
  await expect(page.locator('.players .player').first().locator('.tokens .feather.held')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Feathers at stake: a question on a held feather says so, and a wrong answer loses it (GDD 34 rules 15b, 17c, AC-17, AC-18)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=2');
  await startQuiz(page, undefined, 'Feathers at stake');
  // Answers right on every own question until one comes on a feather already held.
  const found = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 60000 && g.scene === 'play'; n++) {
      const s = g.state as { humanTurn: boolean };
      if (s.humanTurn && document.querySelector('.card.question:not(.hidden) .opts button:not([disabled])')) {
        if (document.querySelector('.card.question .note')) return true;
        const drawn = (g.events as { type: string; order?: number[] }[]).filter(e => e.type === 'questionDrawn').at(-1)!;
        g.press(`Digit${drawn.order!.indexOf(0) + 1}`);
      } else if (s.humanTurn && !document.querySelector('.card.question:not(.hidden)')) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  const card = page.locator('.card.question');
  await expect(card.locator('.note')).toHaveText('Feather already held · right: roll again · wrong: you lose it');
  await shot(page, 'held-feather-note');
  const row = page.locator('.players .player').first().locator('.tokens .feather.held');
  const before = await row.count();
  const wrong = await page.evaluate(() => {
    const drawn = (window.game!.events as { type: string; order?: number[] }[]).filter(e => e.type === 'questionDrawn').at(-1)!;
    return drawn.order!.indexOf(0) === 0 ? 1 : 0;
  });
  await page.evaluate(k => { const g = window.game!; g.press(`Digit${k + 1}`); g.step(180); }, wrong);
  await expect(row).toHaveCount(before - 1);
  expect(errors).toEqual([]);
});

test('the wise goose: a question with nothing at stake is not asked, the log says so (GDD 34 rule 17d, AC-19)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=2');
  await startQuiz(page);
  // Answers right on every own question until a question is skipped (anyone's).
  const skipped = await page.evaluate(() => {
    const g = window.game!;
    const own = (): boolean => (g.events as { type: string }[]).some(e => e.type === 'questionSkipped');
    for (let n = 0; n < 80000 && g.scene === 'play'; n++) {
      if (own()) return true;
      const s = g.state as { humanTurn: boolean };
      if (s.humanTurn && document.querySelector('.card.question:not(.hidden) .opts button:not([disabled])')) {
        const drawn = (g.events as { type: string; order?: number[] }[]).filter(e => e.type === 'questionDrawn').at(-1)!;
        g.press(`Digit${drawn.order!.indexOf(0) + 1}`);
      } else if (s.humanTurn && !document.querySelector('.card.question:not(.hidden)')) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  });
  expect(skipped).toBe(true);
  // The screen runs behind the director: step until the line is shown.
  const shown = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 3000; n++) {
      if (document.querySelector('.loglines li')?.textContent?.includes('feather already held: no question')) return true;
      g.step(1, false);
    }
    return false;
  });
  expect(shown).toBe(true);
  await page.evaluate(() => window.game!.step(1));
  await shot(page, 'question-skipped');
  expect(errors).toEqual([]);
});
