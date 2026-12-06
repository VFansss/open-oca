// npm run schema: writes the JSON Schema of every pack file into assets/openoca/schema/,
// for pack authors' editors (design/gdd/pack-format.md rule 9; ADR-0002, Decision 7).
// It runs under Node through Vite's module runner, which reads the TypeScript schemas as
// the game does; toJSONSchema is imported here only, so it never reaches the game bundle.
// The output is stable: the same schemas give the same bytes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';
import { toJSONSchema } from 'zod/mini';

const OUT = 'assets/openoca/schema';
const { module: pack } = await runnerImport('/src/game/pack/index.ts');

mkdirSync(OUT, { recursive: true });
for (const [name, schema] of Object.entries(pack.FILE_SCHEMAS)) {
  const json = toJSONSchema(schema, { target: 'draft-2020-12', io: 'input' });
  json.title = `${name}.json`;
  writeFileSync(join(OUT, `${name}.schema.json`), JSON.stringify(json, null, 2) + '\n');
  console.log(`${OUT}/${name}.schema.json`);
}
