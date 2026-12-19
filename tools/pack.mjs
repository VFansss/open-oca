// npm run pack -- <folder> --out <file.zip> (design/gdd/asset-pipeline.md, rule 11): builds a
// pack that is not bundled with the game, for example one with its own figures. Reads the
// folder wherever it is, prepares the figures, validates the result against the bundled packs
// as the game would, writes only the zip asked for and prints its id, version and hash.
// It never writes into the folder it reads nor into the repository (unless --out points there).
// The TypeScript sources run through Vite's module runner, as in tools/export-schema.mjs.

import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { runnerImport } from 'vite';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const out = outAt >= 0 ? args[outAt + 1] : undefined;
const folder = args.find((a, i) => !a.startsWith('--') && i !== outAt + 1);
if (!folder || !out) {
  console.error('usage: npm run pack -- <pack folder> --out <file.zip>');
  process.exit(2);
}
if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`not a folder: ${folder}`);
  process.exit(2);
}

/** Every file under `dir`, path relative to it with forward slashes → bytes. */
function readFolder(dir) {
  const files = new Map();
  const walk = d => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files.set(relative(dir, p).split(sep).join('/'), new Uint8Array(readFileSync(p)));
    }
  };
  walk(dir);
  return files;
}

const [{ module: build }, { module: bundled }, { module: cfg }] = await Promise.all([
  runnerImport('/tools/pack/build.ts'), runnerImport('/src/play/bundled-pack.ts'), runnerImport('/src/config.ts'),
]);
const config = cfg.config;
const bases = id => (bundled.bundledPackIds().includes(id) ? bundled.bundledPackFiles(id) : undefined);
const r = await build.buildPack(readFolder(resolve(folder)), {
  load: { gameVersion: config.gameVersion, language: 'en', bases },
  limits: config.packLimits,
});

const where = p => [p.file, p.path].filter(Boolean).join(' › ');
if (!r.ok) {
  console.error('The pack is not valid; no zip was written:');
  for (const p of r.problems.filter(p => p.severity === 'error')) console.error(`  ${where(p)}: ${p.message}`);
  process.exit(1);
}
for (const p of r.warnings) console.warn(`  warning ${where(p)}: ${p.message}`);
writeFileSync(out, r.zip);
console.log(`${out}\n  id ${r.id}\n  version ${r.version}\n  hash ${r.hash}\n  ${(r.zip.length / 1048576).toFixed(2)} MB`);
