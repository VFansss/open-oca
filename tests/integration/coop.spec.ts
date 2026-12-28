// The cooperative mode, "Everyone against the fox" (design/gdd/coop-mode.md, GDD 35): its kind
// in the first step, a card whose option is given to a teammate, the tiles at risk and gone on
// the table in every theme by day and by night, the water's chip, the team's result.
// Evidence for AC-10, AC-11, AC-16, and rules 13 and 25.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DAY = '2026-12-22';
const CONTRAST_DAY = '2026-12-25';
const shot = (page: Page, name: string): Promise<Buffer> => page.screenshot({ path: `production/qa/evidence/coop-${name}-${DAY}.png` });
const THEMES = ['openoca', 'japan', 'fantasy', 'space', 'cyberpunk', 'christmas', 'marina', 'downtown', 'mountain'];

interface CoopState {
  scene: string;
  humanTurn: boolean;
  cardShown: boolean;
  match: { tiles: Record<string, 'at_risk' | 'gone'>; actors: Record<string, Record<string, number>> } | null;
  tileLooks: { tiles: Record<string, 'at_risk' | 'gone'>; riskOpacity: number | null } | null;
}

/**
 * A heavier flood, so tiles at risk and gone come in the first rounds: the checks look at how
 * they show, not at the balance (that is the simulation's, AC-12).
 */
async function heavyFlood(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files);
      const path = 'rules/coop.json';
      const rules = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { flood: { per_level: number[] } };
      rules.flood.per_level = rules.flood.per_level.map(() => 6);
      out.set(path, new TextEncoder().encode(JSON.stringify(rules)));
      return out;
    };
  });
}

async function open(page: Page, query: string, settings: Record<string, unknown> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(s => localStorage.setItem('open-oca.settings', JSON.stringify({ version: 1, ...s })), settings);
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** From the main menu to a coop match: Local match, the Mode, its Ruleset, Next, the theme, Start. */
async function startCoop(page: Page, ruleset = 'All for goose', theme?: string): Promise<void> {
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-mode', { hasText: 'Everyone against the fox' }).click();
  await page.locator('.picker .pick-ruleset', { hasText: ruleset }).click();
  await page.locator('.picker .next').click();
  if (theme) await page.locator('.lobby select.theme').selectOption(theme);
  await page.locator('.lobby .start').click();
  await page.evaluate(() => window.game!.step(1, false));
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
}

/**
 * Steps the match, the human rolling and taking the first option, until `want` says so of the
 * state; false if the match ended first.
 */
function playUntil(page: Page, want: 'states' | 'risk' | 'target' | 'over'): Promise<boolean> {
  return page.evaluate(w => {
    const g = window.game!;
    const st = (): CoopState => g.state as CoopState;
    const enough = (s: CoopState): boolean => {
      // What the table shows, which follows the director at the screen's pace (GDD 6 rule 8).
      const v = Object.values(s.tileLooks?.tiles ?? {});
      return v.includes('at_risk') && v.includes('gone');
    };
    for (let n = 0; n < 60000; n++) {
      const s = st();
      if (w === 'over' && s.scene === 'results') return true;
      if (s.scene !== 'play') return false;
      if (w === 'states' && enough(s)) { g.step(2); return true; }
      if (w === 'risk' && Object.values(s.tileLooks?.tiles ?? {}).includes('at_risk')) { g.step(2); return true; }
      if (w === 'target' && s.humanTurn) {
        // A help card whose second option gives a push to a teammate (GDD 35 rule 13).
        const b = document.querySelectorAll<HTMLButtonElement>('.card:not(.hidden) .opts button.opt');
        if (b.length >= 2 && !b[1].disabled) { g.step(1); return true; }
      }
      if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  }, want);
}

test('the first step marks each Mode PvP or Coop (GDD 35 AC-10)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu');
  await page.locator('.mainmenu .newlocal').click();
  const coop = page.locator('.picker .pick-mode', { hasText: 'Everyone against the fox' });
  await expect(coop.locator('.kindtag.coop')).toHaveText('Coop');
  await expect(page.locator('.picker .pick-mode', { hasText: 'Classic' }).locator('.kindtag.pvp')).toHaveText('PvP');
  await coop.click();
  await expect(page.locator('.picker .pick-ruleset b')).toHaveText(['All for goose', 'Goose for all']);
  await shot(page, 'pick-mode');
  expect(errors).toEqual([]);
});

test('a coop match may be played alone (GDD 35 AC-10)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&ai=0', { lobby: { seats: [{ kind: 'human' }] } });
  await page.locator('.mainmenu .newlocal').click();
  await page.locator('.picker .pick-mode', { hasText: 'Everyone against the fox' }).click();
  await page.locator('.picker .pick-ruleset', { hasText: 'All for goose' }).click();
  await page.locator('.picker .next').click();
  // Down to one seat: Start stays offered.
  await expect(page.locator('.lobby .seat').first()).toBeVisible();
  for (let n = 0; n < 6 && await page.locator('.lobby .seat').count() > 1; n++) await page.locator('.lobby .seat button.clear').last().click();
  await expect(page.locator('.lobby .seat')).toHaveCount(1);
  await expect(page.locator('.lobby .start')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('an option for a teammate opens the players, a key picks one (GDD 35 rule 13)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=4&ai=3');
  await startCoop(page);
  expect(await playUntil(page, 'target')).toBe(true);
  const card = page.locator('.card:not(.hidden)');
  await page.evaluate(() => window.game!.step(30));
  await shot(page, 'help-card');
  await page.evaluate(() => { const g = window.game!; g.press('Digit2'); g.step(2); });
  await expect(card.locator('.pickfor')).toBeVisible();
  await expect(card.locator('.opts button.target')).toHaveCount(3);
  await expect(card.locator('.opts button.back')).toBeVisible();
  await shot(page, 'help-targets');
  // Esc goes back to the options; 2 then 1 gives it to the first teammate.
  await page.evaluate(() => { const g = window.game!; g.press('Escape'); g.step(2); });
  await expect(card.locator('.pickfor')).toHaveCount(0);
  await page.evaluate(() => { const g = window.game!; g.press('Digit2'); g.step(1); g.press('Digit1'); g.step(2); });
  const chose = await page.evaluate(() => (window.game!.events as { type: string; target?: string }[]).filter(e => e.type === 'chose').at(-1));
  expect(chose).toMatchObject({ option: 1 });
  expect(chose?.target).toMatch(/^p[1-9]$/);
  expect(errors).toEqual([]);
});

test('tiles at risk and gone, in every theme by day and by night, on a desktop and a phone (GDD 35 AC-11)', async ({ page }) => {
  test.setTimeout(600_000);
  for (const theme of THEMES) {
    for (const ui of ['light', 'dark'] as const) {
      await heavyFlood(page);
      const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3', { ui_theme: ui });
      await page.setViewportSize({ width: 1280, height: 720 });
      await startCoop(page, 'All for goose', theme);
      expect(await playUntil(page, 'states'), theme).toBe(true);
      // Each tile the table shows in a state was put in it by the director's log (GDD 35 rule 14).
      const told = await page.evaluate(() => {
        const g = window.game!;
        const last = new Map<number, string>();
        for (const e of g.events as { type: string; tile?: number; state?: string }[]) if (e.type === 'tileState') last.set(e.tile!, e.state!);
        return Object.entries((g.state as CoopState).tileLooks!.tiles).every(([i, look]) => last.get(Number(i)) === look);
      });
      expect(told, theme).toBe(true);
      await expect(page.locator('.teamchip')).toBeVisible();
      await shot(page, `tiles-${theme}-${ui}-desktop`);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.game!.step(10));
      await shot(page, `tiles-${theme}-${ui}-phone`);
      expect(errors, `${theme} ${ui}`).toEqual([]);
    }
  }
});

interface TileMark { index: number; look: 'at_risk' | 'gone'; mark: [number, number][]; ground: [number, number][]; clear: boolean }

/**
 * The contrast of each clear tile mark on the screenshot `png`: the mark's light against its dark
 * (stripes, dashes), and the better of the two against the ground just outside the tile. WCAG
 * relative luminance; the mark's light and dark are its 90th and 10th percentiles.
 */
async function tableShot(page: Page): Promise<Buffer> {
  // The table alone: a card or a panel over a tile is the interface's matter, not the tile's.
  await page.addStyleTag({ content: '.hud { visibility: hidden !important; }' }).then(h => h.evaluate(n => n.setAttribute('id', 'hide-hud')));
  const png = await page.screenshot();
  await page.evaluate(() => document.getElementById('hide-hud')?.remove());
  return png;
}

function markContrast(page: Page, png: Buffer, marks: TileMark[]): Promise<{ index: number; look: string; inner: number; ground: number }[]> {
  return page.evaluate(async ({ b64, marks }) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const lin = (v: number): number => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    const lum = ([x, y]: [number, number]): number => {
      const i = (Math.round(y) * img.width + Math.round(x)) * 4;
      return 0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2]);
    };
    const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const at = (list: number[], q: number): number => { const v = [...list].sort((p, r) => p - r); return v[Math.min(v.length - 1, Math.floor(q * v.length))]; };
    return marks.filter(m => m.clear).map(m => {
      const mark = m.mark.map(lum), ground = at(m.ground.map(lum), 0.5);
      const light = at(mark, 0.9), dark = at(mark, 0.1);
      return { index: m.index, look: m.look, inner: ratio(light, dark), ground: Math.max(ratio(light, ground), ratio(dark, ground)) };
    });
  }, { b64: png.toString('base64'), marks });
}

test('tiles at risk and gone stand out at least 3:1 in every theme by day and by night, on a desktop and a phone (GDD 35 AC-11)', async ({ page }) => {
  test.setTimeout(900_000);
  // WCAG 2.2, 1.4.11 Non-text Contrast: a mark that must be seen is at least 3:1.
  const MIN = 3;
  const rows: string[] = [];
  const low: string[] = [];
  const measured = new Set<string>();
  for (const theme of THEMES) {
    for (const ui of ['light', 'dark'] as const) {
      await heavyFlood(page);
      // Reduced motion: the stripes steady, measured at their full strength. Not cheap: the
      // table at its real resolution, with its antialiasing.
      const errors = await open(page, 'manual=1&lang=en&scene=menu&seed=5&ai=3', { ui_theme: ui, reduce_motion: 'on' });
      await page.setViewportSize({ width: 1280, height: 720 });
      await startCoop(page, 'All for goose', theme);
      expect(await playUntil(page, 'states'), theme).toBe(true);
      // On to a moment with a tile of each state that no pawn stands on: a trapped pawn stays on its water.
      await page.evaluate(() => {
        const g = window.game!;
        const clear = (): boolean => {
          const m = (g.state as { tileMarks: TileMark[] }).tileMarks ?? [];
          return m.some(x => x.clear && x.look === 'gone') && m.some(x => x.clear && x.look === 'at_risk');
        };
        for (let n = 0; n < 30000 && (n % 50 !== 0 || !clear()) && (g.state as CoopState).scene === 'play'; n++) {
          const s = g.state as CoopState;
          if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
          g.step(1, false);
        }
        g.step(2);
      });
      for (const screen of ['desktop', 'phone'] as const) {
        if (screen === 'phone') {
          await page.setViewportSize({ width: 390, height: 844 });
          // The table takes the new size on the next frames: measured after it, not before.
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          await page.evaluate(() => window.game!.step(10));
        }
        const marks = await page.evaluate(() => (window.game!.state as { tileMarks: TileMark[] }).tileMarks);
        const seen = await markContrast(page, await tableShot(page), marks);
        for (const look of ['at_risk', 'gone'] as const) {
          const of = seen.filter(m => m.look === look);
          if (!of.length) { rows.push(`| ${theme} | ${ui} | ${screen} | ${look} | — | — | no clear tile on screen |`); continue; }
          const inner = Math.min(...of.map(m => m.inner)), ground = Math.min(...of.map(m => m.ground));
          rows.push(`| ${theme} | ${ui} | ${screen} | ${look} | ${inner.toFixed(2)} | ${ground.toFixed(2)} | ${of.length} |`);
          if (inner < MIN || ground < MIN) low.push(`${theme} ${ui} ${screen} ${look}: ${inner.toFixed(2)} / ${ground.toFixed(2)}`);
        }
        for (const m of seen) measured.add(m.look);
      }
      expect(errors, `${theme} ${ui}`).toEqual([]);
    }
    // Each look is measured at least once in each theme (a pawn or the statue may cover a tile on one screen).
    for (const look of ['at_risk', 'gone']) expect(measured.has(look), `${theme} ${look}`).toBe(true);
    measured.clear();
  }
  writeFileSync(`production/qa/evidence/coop-tiles-contrast-${CONTRAST_DAY}.md`, [
    '# GDD 35 AC-11: the contrast of the tile states', '',
    'Measured by `tests/integration/coop.spec.ts` on its screenshots (reduced motion: stripes steady). The lowest',
    'ratio over the clear tiles of each screen: the mark\'s light against its dark, and the better of the two',
    'against the ground just outside the tile. Minimum: 3:1 (WCAG 2.2, 1.4.11).', '',
    '| Theme | UI | Screen | State | Light/dark | Against the ground | Tiles |', '|---|---|---|---|---|---|---|', ...rows, '',
  ].join('\n'));
  expect(low).toEqual([]);
});

test('with reduced motion a tile at risk does not blink (GDD 35 AC-16, GDD 24 rule 3)', async ({ page }) => {
  await heavyFlood(page);
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3', { reduce_motion: 'on' });
  await startCoop(page);
  expect(await playUntil(page, 'risk')).toBe(true);
  const seen = await page.evaluate(() => {
    const g = window.game!;
    const out: number[] = [];
    for (let n = 0; n < 40; n++) { g.step(3); out.push((g.state as CoopState).tileLooks!.riskOpacity ?? -1); }
    return out;
  });
  expect(new Set(seen)).toEqual(new Set([1]));
  expect(errors).toEqual([]);
});

test('without reduced motion a tile at risk blinks (GDD 35 rule 27d)', async ({ page }) => {
  await heavyFlood(page);
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3', { reduce_motion: 'off' });
  await startCoop(page);
  expect(await playUntil(page, 'risk')).toBe(true);
  const seen = await page.evaluate(() => {
    const g = window.game!;
    const out: number[] = [];
    for (let n = 0; n < 40; n++) { g.step(3); out.push((g.state as CoopState).tileLooks!.riskOpacity ?? -1); }
    return out;
  });
  expect(new Set(seen).size).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('the team result: no places, who got home (GDD 35 rule 25)', { tag: '@ci' }, async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
  await startCoop(page, 'Goose for all');
  expect(await playUntil(page, 'over')).toBe(true);
  const results = page.locator('.results.team');
  await expect(results).toBeVisible();
  await expect(results.locator('h2')).toHaveText(/You made it, together!|The team lost/);
  await expect(results.locator('li')).toHaveCount(4);
  await shot(page, 'results');
  expect(errors).toEqual([]);
});

test('a lost team match says why under its title (GDD 35 rule 25, playtest of 2026-12-25)', async ({ page }) => {
  test.setTimeout(240_000);
  // The water's mark at 2: the first storm loses the match.
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files);
      const path = 'rules/coop.json';
      const rules = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { win: { lose: { at_least: number } } };
      rules.win.lose.at_least = 2;
      out.set(path, new TextEncoder().encode(JSON.stringify(rules)));
      return out;
    };
  });
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
  await startCoop(page);
  expect(await playUntil(page, 'over')).toBe(true);
  const results = page.locator('.results.team');
  await expect(results.locator('h2')).toHaveText('The team lost');
  await expect(results.locator('.why')).toHaveText('The flood: Water 2 of 2');
  await page.screenshot({ path: `production/qa/evidence/coop-results-why-${CONTRAST_DAY}.png` });
  expect(errors).toEqual([]);
});

interface StatueState { statue: { height: number; facing: number; holes: number; moving: boolean; offset: { ahead: number; up: number }; hidden: number; hiddenAt: [number, number][]; headInView: boolean } | null; scene: string; humanTurn: boolean }
const STATUE_DAY = '2026-12-23';

test('the fox stands at the centre, seen in every theme by day and by night, on a desktop and a phone (GDD 35 AC-18)', async ({ page }) => {
  test.setTimeout(600_000);
  for (const theme of THEMES) {
    for (const ui of ['light', 'dark'] as const) {
      const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3', { ui_theme: ui });
      await page.setViewportSize({ width: 1280, height: 720 });
      await startCoop(page, 'All for goose', theme);
      await page.evaluate(() => window.game!.step(30));
      // Rule 27g: as tall as the view allows (the pack asks 9), its head on screen.
      const st = await page.evaluate(() => (window.game!.state as StatueState).statue);
      expect(st!.height, theme).toBeGreaterThan(2);
      expect(st!.height, theme).toBeLessThan(9);
      expect(st!.headInView, theme).toBe(true);
      await page.screenshot({ path: `production/qa/evidence/coop-statue-${theme}-${ui}-desktop-${STATUE_DAY}.png` });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.game!.step(10));
      expect(await page.evaluate(() => (window.game!.state as StatueState).statue!.headInView), `${theme} phone`).toBe(true);
      await page.screenshot({ path: `production/qa/evidence/coop-statue-${theme}-${ui}-phone-${STATUE_DAY}.png` });
      expect(errors, `${theme} ${ui}`).toEqual([]);
    }
  }
});

test('a pawn behind the fox is seen through a hole (GDD 35 rule 27i, AC-18)', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
  await page.setViewportSize({ width: 1280, height: 720 });
  await startCoop(page);
  // Plays until the statue stands between the camera and a pawn, with no card over the table.
  const found = await page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 60000; n++) {
      const s = g.state as StatueState & { cardShown: boolean };
      if (s.scene !== 'play') return false;
      if ((s.statue?.hidden ?? 0) > 0 && !s.statue!.moving && !s.cardShown && !s.humanTurn) {
        // Draws the frame: the steps above moved the match without drawing.
        g.step(1);
        if (((g.state as StatueState).statue?.hidden ?? 0) > 0) return true;
      }
      if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return false;
  });
  expect(found).toBe(true);
  const st = await page.evaluate(() => (window.game!.state as StatueState).statue!);
  expect(st.holes).toBe(4);
  await page.screenshot({ path: `production/qa/evidence/coop-statue-hole-${STATUE_DAY}.png` });
  const [x, y] = st.hiddenAt[0];
  await page.screenshot({ path: `production/qa/evidence/coop-statue-hole-close-${STATUE_DAY}.png`, clip: { x: Math.max(0, x - 150), y: Math.max(0, y - 150), width: 300, height: 300 } });
  expect(errors).toEqual([]);
});

test('the fox turns toward the player of the turn, at once with reduced motion (GDD 35 rule 27h, GDD 24 rule 3)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3', { reduce_motion: 'on' });
  await startCoop(page);
  // With reduced motion the statue never takes a frame to turn: after any step it is still.
  const moving = await page.evaluate(() => {
    const g = window.game!;
    const out: boolean[] = [];
    for (let n = 0; n < 400; n++) {
      const s = g.state as StatueState;
      if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
      const now = (g.state as StatueState).statue!;
      out.push(now.moving || now.offset.ahead > 0);
    }
    return out;
  });
  expect(moving.every(m => !m)).toBe(true);
  expect(errors).toEqual([]);
});

test('the fox leaps at whom it drags back, once the card has closed (GDD 35 rule 27h)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3');
  await startCoop(page);
  const leap = await page.evaluate(() => {
    const g = window.game!;
    const st = (): StatueState & { cardShown: boolean } => g.state as StatueState & { cardShown: boolean };
    for (let n = 0; n < 60000; n++) {
      if (st().scene !== 'play') return null;
      if ((st().statue?.offset.ahead ?? 0) > 1) {
        g.step(1);
        return { ...st().statue!.offset, card: st().cardShown };
      }
      if (st().humanTurn) { g.press('Space'); g.press('Digit1'); }
      g.step(1, false);
    }
    return null;
  });
  expect(leap).not.toBeNull();
  expect(leap!.up).toBeGreaterThan(0.3);
  expect(leap!.card).toBe(false);
  await page.screenshot({ path: 'production/qa/evidence/coop-statue-leap-2026-12-25.png' });
  // It lands back on its pedestal.
  await page.evaluate(() => window.game!.step(60));
  expect(await page.evaluate(() => (window.game!.state as StatueState).statue!.offset)).toEqual({ ahead: 0, up: 0 });
  expect(errors).toEqual([]);
});

test('a match without a statue has none (GDD 35 rule 27g)', async ({ page }) => {
  const errors = await open(page, 'manual=1&cheap=1&lang=en&seed=5&ai=3');
  await page.evaluate(() => window.game!.step(1, false));
  expect(await page.evaluate(() => (window.game!.state as StatueState).statue)).toBeNull();
  expect(errors).toEqual([]);
});

test('a flood card says where the water went and warns when the defeat is near, by day and by night, on a desktop and a phone (GDD 35 rule 7b)', async ({ page }) => {
  test.setTimeout(240_000);
  // The water starts at 6 of 8: the flood's first card is two steps or one from the defeat.
  await page.addInitScript(() => {
    window.GAME_PACK_PATCH = (files, id) => {
      if (id !== 'openoca') return files;
      const out = new Map(files);
      const path = 'attributes/coop.json';
      const attrs = JSON.parse(new TextDecoder().decode(out.get(path)!)) as { id: string; initial?: number }[];
      attrs.find(a => a.id === 'level')!.initial = 6;
      out.set(path, new TextEncoder().encode(JSON.stringify(attrs)));
      return out;
    };
  });
  for (const ui of ['light', 'dark'] as const) {
    for (const size of [{ name: 'desktop', width: 1280, height: 720 }, { name: 'phone', width: 390, height: 844 }]) {
      const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=5&ai=3', { ui_theme: ui });
      await page.setViewportSize(size);
      await startCoop(page);
      // Until a card shows its outcome with a warning on it.
      const found = await page.evaluate(() => {
        const g = window.game!;
        for (let n = 0; n < 60000; n++) {
          if (document.querySelector('.card:not(.hidden) .outcome li.near, .card:not(.hidden) .outcome li.last')) return true;
          const s = g.state as { scene: string; humanTurn: boolean };
          if (s.scene !== 'play') return false;
          if (s.humanTurn) { g.press('Space'); g.press('Digit1'); }
          g.step(1, false);
        }
        return false;
      });
      expect(found, `${ui} ${size.name}`).toBe(true);
      await page.evaluate(() => window.game!.step(1));
      const lines = await page.locator('.card:not(.hidden) .outcome li').allTextContents();
      expect(lines.some(l => /^Water (rises to|at) [67] of 8: (danger of defeat|one more and the team loses)$/.test(l)), lines.join(' | ')).toBe(true);
      await page.screenshot({ path: `production/qa/evidence/coop-card-outcome-${ui}-${size.name}-${CONTRAST_DAY}.png` });
      expect(errors, `${ui} ${size.name}`).toEqual([]);
    }
  }
});

for (const [size, viewport, look] of [['desktop', { width: 1280, height: 720 }, 'light'], ['phone', { width: 307, height: 683 }, 'dark'], ['handheld', { width: 853, height: 480 }, 'light']] as const) {
  test.describe(`the farmer keeps the fox busy, ${size}`, () => {
    test.use({ viewport });
    test('his fourth help makes her miss her next attack (GDD 35 rules 6b, 27)', async ({ page }) => {
      // The farmer comes at every turn and the fox at every round, so the help and the miss come at once.
      await page.addInitScript(() => {
        window.GAME_PACK_PATCH = (files, id) => {
          if (id !== 'openoca') return files;
          const out = new Map(files);
          const path = 'rules/coop.json';
          const rules = JSON.parse(new TextDecoder().decode(out.get(path) as Uint8Array)) as {
            triggers: { id: string; group: string }[]; actors: { id: string; from_round?: number; presence?: { chance: { min: number; max: number } } }[];
          };
          rules.triggers.find(t => t.id === 'help')!.group = 'farmer';
          const fox = rules.actors.find(a => a.id === 'fox')!;
          fox.from_round = 1;
          fox.presence!.chance = { min: 100, max: 100 };
          out.set(path, new TextEncoder().encode(JSON.stringify(rules)));
          return out;
        };
      });
      const errors = await open(page, 'manual=1&cheap=1&scene=menu&seed=5&ai=1', { ui_theme: look, language: 'it' });
      await page.locator('.mainmenu .newlocal').click();
      await page.locator('.picker .pick-mode', { hasText: 'Tutti contro la volpe' }).click();
      await page.locator('.picker .pick-ruleset', { hasText: 'Tutti per oca' }).click();
      await page.locator('.picker .next').click();
      await page.locator('.lobby .start').click();
      await page.evaluate(() => window.game!.step(1, false));
      const until = (text: string): Promise<boolean> => page.evaluate(wanted => {
        const g = window.game!;
        for (let n = 0; n < 20000; n++) {
          if (document.querySelector<HTMLElement>('.hud')!.innerText.includes(wanted)) { g.step(2); return true; }
          if ((g.state as CoopState).humanTurn) { g.press('Space'); g.press('Digit4'); }
          g.step(1, false);
        }
        return false;
      }, text);
      // In the action zone, on every screen (a big one has them on the card too).
      const card = page.locator('.actions .act:visible');
      expect(await until('Distrai la volpe')).toBe(true);
      await expect(card).toHaveCount(4);
      const last = (await card.last().boundingBox())!;
      expect(last.y + last.height, 'the fourth help is on the screen').toBeLessThanOrEqual(viewport.height);
      // Nobody to fish out: that help looks off here as on the card, and two lines of words keep some air.
      const looks = await card.evaluateAll(list => list.map(b => {
        const words = document.createRange();
        words.selectNodeContents(b);
        const box = b.getBoundingClientRect(), text = words.getBoundingClientRect();
        return { off: (b as HTMLButtonElement).disabled, color: getComputedStyle(b).color, air: Math.min(text.top - box.top, box.bottom - text.bottom) };
      }));
      expect(looks.map(l => l.off)).toEqual([false, false, true, false]);
      expect(looks[2].color).not.toBe(looks[1].color);
      for (const l of looks) expect(l.air).toBeGreaterThanOrEqual(5);
      await page.screenshot({ path: `production/qa/evidence/coop-farmer-${size}-2026-12-28.png` });
      expect(await until(size === 'phone' ? 'La volpe: un attacco in meno' : 'La volpe salterà')).toBe(true);
      await page.screenshot({ path: `production/qa/evidence/coop-fox-held-${size}-2026-12-28.png` });
      expect(await until(size === 'phone' ? 'La volpe: niente attacco' : "La volpe salta l'attacco")).toBe(true);
      await page.screenshot({ path: `production/qa/evidence/coop-fox-missed-${size}-2026-12-28.png` });
      expect(errors).toEqual([]);
    });
  });
}

/** Steps until this screen's human has a card with choices, read from the action zone. */
function untilOwnChoice(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const g = window.game!;
    for (let n = 0; n < 20000; n++) {
      const s = g.state as CoopState;
      if (s.humanTurn && s.cardShown && document.querySelectorAll('.actions .act').length >= 2) { g.step(1); return true; }
      g.step(1, false);
    }
    return false;
  });
}

test('on a short wide screen (a handheld) the card leaves the choices free, YOU stays under it, the log is there (M-13, playtest of 2026-12-25)', async ({ page }) => {
  await page.setViewportSize({ width: 853, height: 480 });
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=1');
  await startCoop(page);
  // Before the first card: the log is drawn, as on a tablet.
  await expect(page.locator('.eventlog')).toBeVisible();
  expect(await untilOwnChoice(page)).toBe(true);
  const box = async (s: string) => (await page.locator(s).boundingBox())!;
  const card = await box('.card');
  const actions = await box('.actions');
  expect(card.x + card.width).toBeLessThanOrEqual(actions.x);
  await shot(page, 'handheld-choice');
  expect(errors).toEqual([]);
});

test('a card covers the YOU tag, not the other way round (playtest of 2026-12-25)', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  const errors = await open(page, 'manual=1&cheap=1&lang=en&scene=menu&seed=3&ai=1');
  await startCoop(page);
  expect(await untilOwnChoice(page)).toBe(true);
  const covered = await page.evaluate(() => {
    const mark = document.querySelector<HTMLElement>('.mark.you')!;
    mark.style.pointerEvents = 'auto'; // the tag lets clicks through: hit-testing needs it to count
    const you = mark.getBoundingClientRect();
    const card = document.querySelector('.card')!.getBoundingClientRect();
    const x = you.left + you.width / 2, y = you.top + you.height / 2;
    const under = x > card.left && x < card.right && y > card.top && y < card.bottom;
    return { under, top: document.elementFromPoint(x, y)?.closest('.card') !== null };
  });
  expect(covered.under).toBe(true);
  expect(covered.top).toBe(true);
  expect(errors).toEqual([]);
});
