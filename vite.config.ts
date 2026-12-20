// npm run build        -> dist/: the folder build, for shipping (itch.io, a website)
// npm run build:single -> dist-single/index.html: one file with everything
//                         inlined, which every check opens from disk
// Vitest reads the test block; Playwright has its own config.
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile()] : [],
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
