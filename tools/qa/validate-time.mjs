// Times the validation of the full bundled pack (design/gdd/pack-format.md AC-28;
// ADR-0002, Performance Implications): from files already open to the problem list,
// colour and signature checks included, unzipping excluded. Node only; the phone
// measurement is taken by hand (see the evidence file this prints).
//
//   node tools/qa/validate-time.mjs [runs=50]
//
// The game code is read through Vite's module runner, as `npm run schema` does.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { runnerImport } from 'vite';

const RUNS = Number(process.argv[2]) || 50;
const ROOT = 'assets/openoca/packs/openoca';
const config = JSON.parse(readFileSync('data/config.json', 'utf8'));

/** Every file under the pack folder, path (with /) → bytes, as the game's map. */
function packFiles(dir, files = new Map()) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) packFiles(full, files);
    else files.set(relative(ROOT, full).split(sep).join('/'), new Uint8Array(readFileSync(full)));
  }
  return files;
}

const { module: pack } = await runnerImport('/src/game/pack/index.ts');
const files = packFiles(ROOT);
const opts = { gameVersion: config.game_version, language: 'it' };

const times = [];
let result;
for (let i = 0; i < RUNS; i++) {
  const t0 = performance.now();
  result = pack.validatePack(files, opts);
  times.push(performance.now() - t0);
}
const cold = times[0];
const warm = times.slice(1).sort((a, b) => a - b);
const median = warm[Math.floor(warm.length / 2)];
const max = Math.max(...times);
const ms = v => v.toFixed(2);

console.log(JSON.stringify({
  date: new Date().toISOString().slice(0, 10),
  game_version: config.game_version,
  node: process.version,
  files: files.size,
  bytes: [...files.values()].reduce((n, b) => n + b.length, 0),
  ok: result.ok,
  problems: result.problems.length,
  runs: RUNS,
  cold_ms: ms(cold),
  median_ms: ms(median),
  max_ms: ms(max),
  max_warm_ms: ms(warm[warm.length - 1]),
}, null, 2));
