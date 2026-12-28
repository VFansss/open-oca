// npm run build        -> dist/: the folder build, for shipping (itch.io, a website)
// npm run build:single -> dist-single/index.html: one file with everything
//                         inlined, which every check opens from disk
// Vitest reads the test block; Playwright has its own config.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * `py build.py dev`: serves this machine's packs under /local-packs/, as build.py's own server
 * does for `serve`. build.py writes the index (served name, path on disk) in .local-packs/
 * or OPEN_OCA_LOCAL_PACKS_DIR. Nothing is copied into a build.
 */
function localPacks(): Plugin {
  const indexPath = join(process.env.OPEN_OCA_LOCAL_PACKS_DIR || '.local-packs', 'index.json');
  const index = (): { name: string; path: string }[] => {
    try { return JSON.parse(readFileSync(indexPath, 'utf8')); } catch { return []; }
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
        const zip = readFileSync(hit.path);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Length', zip.byteLength);
        res.end(zip);
      });
    },
  };
}

/** Each bundled track's length in bytes, by its path under `packs/`: with it the game knows the pack's hash before the track is downloaded (src/play/bundled-pack.ts). */
function trackBytes(): Record<string, number> {
  const root = 'assets/openoca/packs';
  return Object.fromEntries(readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(f => /\.(mp3|ogg)$/.test(f)).map(f => [f.replaceAll('\\', '/'), statSync(`${root}/${f}`).size]));
}

/**
 * The loading screen of index.html (design/gdd/screens.md rule 2): gives it its words, in every
 * language, and, in the folder build, the game's file and its size. There the page itself downloads
 * that file, to count it, and only then runs it; everywhere else the script tag stays as it is.
 */
function loadingScreen(single: boolean): Plugin {
  const KEYS = ['loading_download', 'loading_packs', 'loading_table', 'loading_failed', 'loading_retry'];
  const words = Object.fromEntries(['en', 'it'].map(lang => {
    const all = JSON.parse(readFileSync(`data/ui_strings_${lang}.json`, 'utf8')) as Record<string, string>;
    return [lang, Object.fromEntries(KEYS.map(k => [k.replace('loading_', ''), all[k]]))];
  }));
  const json = (v: unknown): string => JSON.stringify(v).replaceAll('<', '\\u003c');
  return {
    name: 'open-oca-loading',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        let entry: { url: string; bytes: number } | null = null, page = html;
        const chunk = single ? undefined : Object.values(ctx.bundle ?? {}).find(c => c.type === 'chunk' && c.isEntry);
        if (chunk?.type === 'chunk') {
          const tag = /\s*<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/.exec(html);
          if (!tag) throw new Error('open-oca-loading: the game\'s script tag is not in index.html');
          entry = { url: tag[1], bytes: Buffer.byteLength(chunk.code) };
          page = html.replace(tag[0], () => '');
        }
        return page.replace('/*LOADING*/null', () => json({ words, entry, packs: process.env.VITE_LOCAL_PACKS === '1' }));
      },
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [loadingScreen(true), viteSingleFile()] : [process.env.VITE_LOCAL_PACKS === '1' && localPacks(), loadingScreen(false)],
  define: {
    __TRACK_BYTES__: JSON.stringify(trackBytes()),
    // Discover local figures and scenery when the preview starts, without bundling the files.
    __LOCAL_MINIATURES__: JSON.stringify(command === 'serve' && existsSync('assets/meshy/miniatures/playable')
      ? readdirSync('assets/meshy/miniatures/playable').filter(name => /\.(glb|png)$/.test(name)).map(name => name.replace(/\.(glb|png)$/, ''))
      : []),
  },
  // The game's page only: other pages in the project (one-shots in prototypes/)
  // are not scanned for packages.
  optimizeDeps: { entries: ['index.html'] },
  // `py build.py dev --lan`: the other devices open the dev server by this machine's Tailscale
  // name (MagicDNS, *.ts.net); Vite answers other names with 403 (DNS rebinding guard).
  server: {
    allowedHosts: ['.ts.net'],
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
        '**/.local-packs/**', '**/assets/meshy/miniatures/{originals,review}/**'],
    },
  },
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
