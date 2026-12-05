// Plays the same match (seed 7, one AI, five human turns, ?manual=1) on the
// single-file build and saves a screenshot plus the match state next to it.
// usage: node tools/qa/same-match-shot.cjs <projectDir> <browserPath> <out.png>
// (browserPath: bash .claude/scripts/page-shot.sh --which). Used by
// production/qa/evidence/code-structure-world-evidence.md.
const [, , proj, browserPath, out] = process.argv;
const { chromium } = require(require.resolve('@playwright/test', { paths: [proj] }));
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch(browserPath ? { executablePath: browserPath } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(resolve(proj, 'dist-single/index.html')).href + '?manual=1&cheap=1&seed=7&ai=1');
  await page.waitForFunction(() => typeof window.game?.step === 'function');
  const state = await page.evaluate(() => {
    const g = window.game;
    g.press('Enter'); g.step(1, false);
    const s = () => g.state;
    let turns = 0, n = 0;
    while (turns < 5 && n++ < 20000) {
      if (s().humanTurn && s().match.phase === 'awaitRoll') { g.press('Space'); turns++; }
      else if (s().humanTurn) { g.press('Digit1'); g.press('Enter'); }
      g.step(1, false);
    }
    g.step(90, true);
    return { turns, steps: n, scene: g.scene, events: g.events.length, match: s().match };
  });
  await page.screenshot({ path: out });
  fs.writeFileSync(out.replace(/\.png$/, '.json'), JSON.stringify({ errors, ...state }, null, 1));
  console.log(JSON.stringify({ errors, turns: state.turns, events: state.events, scene: state.scene }));
  await browser.close();
})();
