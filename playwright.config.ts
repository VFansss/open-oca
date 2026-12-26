// Playwright runs tests/integration/ against dist-single/index.html, opened from
// disk: no dev server and no port (npm run test:e2e builds it first).
// The online checks (a room server and two browsers, minutes each) are not in this run: they
// have their own, playwright.online.config.ts (npm run test:e2e:online), for changes to the
// online code.
import { defineConfig, devices, type Project } from '@playwright/test';
import { firefox, webkit } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// The browser every check uses is the one .claude/scripts/page-shot.sh finds:
// PAGE_SHOT_BROWSER, then Chrome, Edge or Chromium, then a headless shell.
// Without the script, PAGE_SHOT_BROWSER as it is; with neither, Playwright's
// own browser (npx playwright install chromium-headless-shell).
function checkBrowser(): string | undefined {
  const script = '.claude/scripts/page-shot.sh';
  if (!existsSync(script)) return process.env.PAGE_SHOT_BROWSER || undefined;
  const r = spawnSync(bash(), [script, '--which'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : undefined;
}

// Git's bash on Windows: the first bash on the PATH there can be WSL's.
function bash(): string {
  if (process.platform !== 'win32') return 'bash';
  const found = [
    process.env.CLAUDE_CODE_GIT_BASH_PATH,
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe'),
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Git', 'bin', 'bash.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe'),
  ].find(p => p && existsSync(p));
  return found ?? 'bash';
}

// ADR-0001 "Verification Required": the same record gives the same hash in Firefox and
// WebKit too. Those two run the determinism checks only, when Playwright's browsers are
// installed (npx playwright install firefox webkit); a missing one is said, not skipped quietly.
const crossBrowsers: Project[] = [];
for (const [name, type, device] of [['firefox', firefox, 'Desktop Firefox'], ['webkit', webkit, 'Desktop Safari']] as const) {
  if (existsSync(type.executablePath())) crossBrowsers.push({ name, testMatch: 'determinism.spec.ts', use: { ...devices[device] } });
  else console.warn(`[playwright] ${name} not installed: the determinism check runs on Chromium only (npx playwright install ${name})`);
}

/** The specs of the online run (playwright.online.config.ts), left out of this one. */
export const ONLINE_SPECS = ['online.spec.ts', 'debug-mode.spec.ts', 'monitor.spec.ts', 'ghost.spec.ts'];

export const chromium: Project['use'] = {
  viewport: { width: 1280, height: 720 },
  launchOptions: {
    executablePath: checkBrowser(),
    // WebGL in software (SwiftShader), the same flags page-shot.sh --software
    // passes, so a check draws the same with a GPU or none. For checks only.
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
  },
};

// Timings (frames drawn, replay milliseconds) mean something only on a quiet machine: the
// performance checks run last, after every other project, so no other worker shares the CPU.
const PERFORMANCE = 'performance.spec.ts';

export default defineConfig({
  testDir: 'tests/integration',
  forbidOnly: !!process.env.CI,
  use: { viewport: { width: 1280, height: 720 } },
  projects: [
    { name: 'chromium', testIgnore: [PERFORMANCE, ...ONLINE_SPECS], use: chromium },
    ...crossBrowsers,
    { name: 'performance', testMatch: PERFORMANCE, use: chromium, dependencies: ['chromium', ...crossBrowsers.map(p => p.name!)] },
  ],
});
