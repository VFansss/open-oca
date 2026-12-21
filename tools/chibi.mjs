// npm run chibi -- <in.glb> <out.glb> [--head 1.5] [--neck 0.85] [--blend 0.02]
// (design/gdd/asset-pipeline.md, rule 13): writes a copy of one figure with a bigger head, for
// the game's chibi look. A choice for that model: the input is never overwritten, and the copy
// goes in a pack folder as any other figure. The TypeScript sources run through Vite's module
// runner, as in tools/pack.mjs.

import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const args = process.argv.slice(2);
const options = {};
const files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith('--')) { options[a.slice(2)] = Number(args[++i]); continue; }
  files.push(a);
}
const usage = 'usage: npm run chibi -- <in.glb> <out.glb> [--head 1.5] [--neck 0.85] [--blend 0.02]';
const [input, output] = files;
if (!input || !output || files.length > 2 || Object.keys(options).some(k => !['head', 'neck', 'blend'].includes(k))) {
  console.error(usage);
  process.exit(2);
}
if (!statSync(input, { throwIfNoEntry: false })?.isFile()) { console.error(`not a file: ${input}`); process.exit(2); }
if (resolve(input) === resolve(output)) { console.error('the copy must not overwrite the model: give another name'); process.exit(2); }

const { module: m } = await runnerImport('/tools/chibi/chibi.ts');
const opts = { ...m.CHIBI_DEFAULTS, ...options };
try {
  const r = await m.chibi(new Uint8Array(readFileSync(input)), opts);
  writeFileSync(output, r.glb);
  console.log(`${output}\n  head ×${opts.head}, neck at ${opts.neck}, band ${opts.blend}\n  height ${r.height.before.toFixed(3)} → ${r.height.after.toFixed(3)}`);
} catch (e) {
  console.error(`no copy written: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
