// Plays seed 7 until the human gains money, then screenshots the player rows.
// usage: node tools/qa/rows-shot.cjs <projectDir> <browserPath> <out.png> <width> <height>
const [, , proj, browserPath, out, w, h] = process.argv;
const { chromium } = require(require.resolve('@playwright/test', { paths: [proj] }));
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
(async () => {
  const browser = await chromium.launch(browserPath ? { executablePath: browserPath } : {});
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(proj, 'dist-single/index.html')).href + '?manual=1&seed=7&ai=3');
  await page.waitForFunction(() => typeof window.game?.step === 'function');
  await page.evaluate(() => { const g = window.game; g.press('Enter'); g.step(1, false); });
  for (let i = 0; i < 8000; i++) {
    const t = await page.evaluate(() => {
      const g = window.game, s = g.state;
      if (s.humanTurn && s.match.phase === 'awaitRoll') g.press('Space');
      else if (s.humanTurn) { g.press('Digit1'); g.press('Enter'); }
      g.step(1, false);
      return document.querySelector('.toast')?.textContent ?? '';
    });
    if (/^Tu: \+\d+ soldi/.test(t)) break;
  }
  await page.evaluate(() => window.game.step(12, true));
  const overflow = await page.evaluate(() => [...document.querySelectorAll('.player')].some(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.left < 0; }));
  await page.screenshot({ path: out });
  console.log(JSON.stringify({ errors, overflow }));
  await browser.close();
})();
