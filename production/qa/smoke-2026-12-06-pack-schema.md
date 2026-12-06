# Smoke check — schemi dei pack per gli editor (2026-12-06)

Storia: `production/epics/pack-format/story-005-editor-schema-export.md` (ADR-0002, Decision 7)

| Controllo | Esito |
|---|---|
| `npm run schema` | scrive 7 file in `assets/openoca/schema/`: pack, rules, attributes, tile_types, board, events, theme |
| Secondo lancio | `diff -r` con il primo: nessuna differenza |
| `tests/unit/game/pack/schema-export.test.ts` | 9/9 pass; con `additionalProperties` tolto e `required` ridotto in `board.schema.json` fallisce (1 failed), ripristinato torna verde |
| `npm run build:single` prima | `dist-single/index.html` 760.499 byte, 202.678 byte gzip |
| `npm run build:single` dopo | 760.499 byte, 202.678 byte gzip: identico |
| `toJSONSchema` nel bundle | 0 occorrenze |
| Suite unitaria | 40 file, 318 test pass |

Note:
- Lo script è `tools/export-schema.mjs`, eseguito da Node 26 con `runnerImport` di Vite 8:
  legge gli schemi TypeScript come il gioco, senza un compilatore a parte.
- `toJSONSchema` di `zod/mini` 4.6.7 funziona (target draft 2020-12, `io: 'input'`):
  la verifica che l'ADR chiedeva è fatta.
- Per i file con la radice a lista o a mappa (`attributes`, `tile_types`, `events`) la
  radice non può essere chiusa: lo sono i loro elementi, e il test controlla quelli.
