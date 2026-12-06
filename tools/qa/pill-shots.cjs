// Plays seed 7 on the single-file build and screenshots the first move pill and the
// first money pill. usage: node tools/qa/pill-shots.cjs <projectDir> <browserPath> <outDir> [query] [WxH] [prefix]
// browserPath may be '' for Playwright's own Chromium; WxH defaults to 1280x720.
const [, , proj, browserPath, outDir, query, size, prefix] = process.argv;
const [vw, vh] = (size || '1280x720').split('x').map(Number);
const { chromium } = require(require.resolve('@playwright/test', { paths: [proj] }));
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
(async () => {
  const browser = await chromium.launch(browserPath ? { executablePath: browserPath } : {});
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(proj, 'dist-single/index.html')).href + '?' + (query || 'manual=1&seed=7&ai=1'));
  await page.waitForFunction(() => typeof window.game?.step === 'function');
  await page.evaluate(() => { const g = window.game; g.press('Enter'); g.step(1, false); });
  const shots = { move: false, money: false };
  for (let i = 0; i < 6000 && !(shots.move && shots.money); i++) {
    const r = await page.evaluate(() => {
      const g = window.game, s = g.state;
      if (s.humanTurn && s.match.phase === 'awaitRoll') g.press('Space');
      else if (s.humanTurn) { g.press('Digit1'); g.press('Enter'); }
      g.step(1, false);
      return document.querySelector('.toast')?.textContent ?? '';
    });
    const want = !shots.money && /soldi/i.test(r) ? 'money' : !shots.move && /va |avanza|torna|casella/i.test(r) ? 'move' : null;
    if (want) {
      await page.evaluate(() => window.game.step(12, true));
      await page.screenshot({ path: `${outDir}/${prefix || 'pill'}-${want}.png` });
      shots[want] = true;
      console.log(want, JSON.stringify(r));
    }
  }
  console.log(JSON.stringify({ errors, shots }));
  await browser.close();
})();
