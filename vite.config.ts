// npm run build        -> dist/: the folder build, for shipping (itch.io, a website)
// npm run build:single -> dist-single/index.html: one file with everything
//                         inlined, which every check opens from disk
// Vitest reads the test block; Playwright has its own config.
import { existsSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * `py build.py dev`: serves this machine's packs under /local-packs/, as build.py's own server
 * does for `serve`. build.py lists them in .local-packs/index.json (served name, path on disk);
 * nothing is copied into a build.
 */
function localPacks(): Plugin {
  const index = (): { name: string; path: string }[] => {
    try { return existsSync('.local-packs/index.json') ? JSON.parse(readFileSync('.local-packs/index.json', 'utf8')) : []; } catch { return []; }
  };
  return {
    name: 'open-oca-local-packs',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/local-packs/', (req, res) => {
        const name = decodeURIComponent((req.url ?? '').split('?')[0].replace(/^\//, ''));
        const list = index();
        res.setHeader('Cache-Control', 'no-store');
        if (name === 'index.json') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(list.map(e => e.name)));
          return;
        }
        const hit = list.find(e => e.name === name);
        if (!hit || !existsSync(hit.path)) { res.statusCode = 404; res.end(); return; }
        res.setHeader('Content-Type', 'application/zip');
        res.end(readFileSync(hit.path));
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile()] : [localPacks()],
  // The game's page only: other pages in the project (one-shots in prototypes/)
  // are not scanned for packages.
  optimizeDeps: { entries: ['index.html'] },
  // `py build.py dev --lan`: the other devices open the dev server by this machine's Tailscale
  // name (MagicDNS, *.ts.net); Vite answers other names with 403 (DNS rebinding guard).
  server: { allowedHosts: ['.ts.net'] },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    emptyOutDir: true,
  },
  test: {
    projects: [
      // Every unit test, files in parallel.
      { extends: true, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], exclude: ['tests/unit/**/*.perf.test.ts'] } },
      // The timed tests (*.perf.test.ts): after every other test, one file at a time, so the other
      // files' load does not count against their budgets (GDD 27, user 2026-12-20).
      { extends: true, test: { name: 'performance', include: ['tests/unit/**/*.perf.test.ts'], fileParallelism: false, sequence: { groupOrder: 1 } } },
    ],
  },
}));
