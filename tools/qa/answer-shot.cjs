// Plays a seed until a card waits for the human to choose, then screenshots it.
// usage: node tools/qa/answer-shot.cjs <projectDir> <browserPath> <out.png> [width] [height] [seed]
const [, , proj, browserPath, out, w, h, seed] = process.argv;
const { chromium } = require(require.resolve('@playwright/test', { paths: [proj] }));
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
(async () => {
  const browser = await chromium.launch(browserPath ? { executablePath: browserPath } : {});
  const page = await browser.newPage({ viewport: { width: +(w || 1280), height: +(h || 720) } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(proj, 'dist-single/index.html')).href + `?manual=1&seed=${seed || 7}&ai=1`);
  await page.waitForFunction(() => typeof window.game?.step === 'function');
  const n = await page.evaluate(() => {
    const g = window.game;
    g.press('Enter'); g.step(1, false);
    for (let i = 0; i < 60000; i++) {
      const s = g.state;
      const acts = document.querySelectorAll('.actions .act').length;
      if (s.humanTurn && acts >= 2) return acts;
      if (s.humanTurn && s.match.phase === 'awaitRoll') g.press('Space');
      else if (s.humanTurn && acts === 1) g.press('Enter');
      g.step(1, false);
    }
    return 0;
  });
  await page.evaluate(() => window.game.step(1, true));
  await page.screenshot({ path: out });
  console.log(JSON.stringify({ errors, buttons: n }));
  await browser.close();
})();
