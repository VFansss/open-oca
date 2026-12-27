// ADR-0001; design/gdd/director.md, AC-18 and AC-22 ("su Node e nel browser"): the seeded
// generator and a whole match give in the browser the values pinned by the Node tests.
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PINNED_COOP_SEED7_HASH, PINNED_SEED7_HASH, RNG_VECTORS } from '../shared/pinned';

test.beforeEach(async ({ page }) => {
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&cheap=1&scene=lobby`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
});

test('AC-22: mulberry32 gives the D1 test vectors in the browser', { tag: '@ci' }, async ({ page }) => {
  for (const [seed, values] of Object.entries(RNG_VECTORS)) {
    expect(await page.evaluate(s => window.game!.check!.rng(s, 3), Number(seed))).toEqual(values);
  }
});

test('AC-18: the openoca match with seed 7 ends on the hash pinned in Node', { tag: '@ci' }, async ({ page }) => {
  expect(await page.evaluate(() => window.game!.check!.matchHash(7))).toBe(PINNED_SEED7_HASH);
});

test('GDD 35 AC-15: the cooperative match with seed 7 ends on the hash pinned in Node', { tag: '@ci' }, async ({ page }) => {
  expect(await page.evaluate(() => window.game!.check!.coopHash!(7))).toBe(PINNED_COOP_SEED7_HASH);
});
