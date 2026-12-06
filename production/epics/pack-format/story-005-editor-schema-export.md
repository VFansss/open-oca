# Story 005: Esporta gli schemi dei pack per gli editor

> **Epic**: Formato dei pack e validazione
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Config/Data
> **Estimate**: M
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (regola 9, schemi; Overview)
**Requirement**: `TR-pack-format-???` — nessuna voce del registro copre lo schema per l'editor (ADR-0002, Decision 7)

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: uno script di build in `tools/` esporta con `toJSONSchema` (da `zod/mini`) lo schema di ogni file in `assets/openoca/schema/`; con gli import per nome non entra nel bundle del gioco.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2, zod 4.6.7 | **Risk**: MEDIUM
**Engine Notes**: `toJSONSchema` di `zod/mini` 4.6.7 non è mai stato provato in questo progetto (post-cutoff, ADR-0002 Verification Required). TypeScript 7 non ha API JavaScript del compilatore e non esegue `.ts` da solo: lo script gira con Node (`.mjs` o `.ts` dove Node 26 lo permette) o con Vite; scegli la via più semplice che funziona e annotala. Nel bundle del gioco non deve entrare `toJSONSchema` (peso di `zod/mini` ≤ 10 kB gzip).

**Control Manifest Rules (this layer)**:
- Required: lo schema per l'editor si esporta con `toJSONSchema` da uno script in `tools/` in `assets/openoca/schema/`, con import per nome
- Guardrail: peso di `zod/mini` nel bundle ≤ 10 kB gzip
- Required: `npm ci --ignore-scripts` e lockfile committato per Zod

---

## Acceptance Criteria

*From ADR-0002 Decision 7, scoped to this story:*

- [ ] `npm run schema` scrive un file `.schema.json` per ogni file del pack (`pack`, `rules`, `attributes`, `tile_types`, `board`, `events`, `theme`) in `assets/openoca/schema/`, e un secondo lancio non cambia nessun byte (stesso output)
- [ ] Ogni schema esportato ha `additionalProperties: false` sull'oggetto radice e i `required` dei campi obbligatori del file corrispondente, controllati leggendo il file generato (senza un validatore JSON Schema: Ajv è vietato)
- [ ] `npm run build:single` produce un file la cui dimensione non cresce per colpa dell'esportazione (misura prima/dopo annotata nelle note), e il bundle non contiene la stringa `toJSONSchema`

---

## Implementation Notes

*Derived from ADR-0002 Decision 7:*

Gli schemi di forma stanno in `src/game/pack/schema.ts`; esportane solo ciò che serve allo script (una funzione o la mappa file → schema) dal solo `index.ts` del sistema, con import per nome, perché il bundler lasci fuori il resto. Lo script sta in `tools/` fuori da `src/`, quindi può importare `fs`/`path` di Node (la regola sul `node:` vale per `src/game/`). Il test sta in `tests/unit/game/pack/`: legge i file esportati con `import.meta.glob` in modalità `?raw`, come il test d'architettura (niente `node:fs` nei test). Se `toJSONSchema` non funziona con `zod/mini` 4.6.7, la storia diventa Blocked e si apre una Open Question nell'ADR invece di cambiare libreria.

---

## Out of Scope

- Un editor di pack (post-MVP)
- Schemi per i campi dei blocchi di `rules.json` che hanno un altro GDD proprietario (GDD 1, 8, 10, 11, 32): si esportano come sono nello schema, senza aggiungere regole

---

## Files

- `tools/export-schema.mjs` (nuovo)
- `src/game/pack/schema.ts`, `src/game/pack/index.ts` (esportazione per nome)
- `assets/openoca/schema/*.schema.json` (generati, committati)
- `package.json` (script `schema`)
- `tests/unit/game/pack/schema-export.test.ts` (nuovo)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Config/Data
**Required evidence**: smoke check pass in `production/qa/smoke-[date].md`, con l'esito di `npm run schema` e la misura prima/dopo del bundle

**Status**: [x] `production/qa/smoke-2026-12-06-pack-schema.md`

---

## Dependencies

- Depends on: None
- Unlocks: None
