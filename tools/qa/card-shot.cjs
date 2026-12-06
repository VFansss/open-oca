// Plays seed 7 until a card to read is half through its bar, then screenshots it.
// usage: node tools/qa/card-shot.cjs <projectDir> <browserPath> <out.png> [width] [height]
const [, , proj, browserPath, out, w, h] = process.argv;
const { chromium } = require(require.resolve('@playwright/test', { paths: [proj] }));
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
(async () => {
  const browser = await chromium.launch(browserPath ? { executablePath: browserPath } : {});
  const page = await browser.newPage({ viewport: { width: +(w || 1280), height: +(h || 720) } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(proj, 'dist-single/index.html')).href + '?manual=1&seed=7&ai=3');
  await page.waitForFunction(() => typeof window.game?.step === 'function');
  await page.evaluate(() => { const g = window.game; g.press('Enter'); g.step(1, false); });
  let width = '';
  for (let i = 0; i < 20000; i++) {
    width = await page.evaluate(() => {
      const g = window.game, s = g.state;
      if (s.humanTurn && s.match.phase === 'awaitRoll') g.press('Space');
      else if (s.humanTurn) { g.press('Digit1'); g.press('Enter'); }
      g.step(1, false);
      const bar = document.querySelector('.card:not(.hidden) .bar span');
      return bar ? bar.style.width : '';
    });
    if (parseInt(width) >= 45) break;
  }
  await page.evaluate(() => window.game.step(1, true));
  await page.screenshot({ path: out });
  console.log(JSON.stringify({ errors, width }));
  await browser.close();
})();
