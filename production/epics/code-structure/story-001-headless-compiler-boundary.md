# Story 001: Confine headless nel compilatore

> **Epic**: Struttura del codice e migrazione del prototipo
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Config/Data
> **Estimate**: S
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: nessuno (epic di infrastruttura, ADR-0003)
**Requirement**: N/A — nessun TR-ID: l'epic non deriva da un GDD

**ADR Governing Implementation**: ADR-0003: Struttura del codice, confine headless e toolchain
**ADR Decision Summary**: `src/game/` compila con un secondo `tsconfig` senza DOM (`lib: ["ES2023"]`, `types: []`); lo script `typecheck` esegue tre `tsc` e precede ogni build.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: HIGH
**Engine Notes**: TypeScript 7 è un compilatore nativo: si usa sempre `tsc -p <file>` (`tsc file.ts` in una cartella con `tsconfig` è un errore); `baseUrl` è rimosso; `types: []` è già il default. Verificato con `tsc` 7.0.2: con questa configurazione non esistono per i tipi DOM, `setTimeout`, `performance`, `crypto`, `console`, `TextEncoder`; `Date` e `Math.random` invece compilano (li prende la story 002).

**Control Manifest Rules (this layer)**:
- Required: `src/game/` compila con `tsconfig.headless.json` (`lib: ["ES2023"]`, `types: []`, `include: ["src/game"]`)
- Required: `npm run typecheck` = `tsc --noEmit && tsc -p tsconfig.headless.json --noEmit && tsc -p tsconfig.tests.json --noEmit`; `build` e `build:single` lo eseguono prima di `vite build`
- Required: `tsc` si usa sempre con `-p`; `TextDecoder`/`TextEncoder` dichiarati solo in `src/game/platform.d.ts`
- Forbidden: `baseUrl`, `moduleResolution: node`; ESLint / typescript-eslint (non gira su TS 7)

---

## Acceptance Criteria

- [ ] `tsconfig.headless.json` (estende `tsconfig.json`, `lib: ["ES2023"]`, `types: []`, `include: ["src/game"]`) e `tsconfig.tests.json` (estende `tsconfig.json`, `include: ["tests"]`) esistono, e `src/game/platform.d.ts` dichiara solo `TextEncoder` e `TextDecoder`
- [ ] `npm run typecheck` esegue i tre `tsc` e passa sul codice attuale; `build` e `build:single` lo eseguono prima di `vite build`
- [ ] Un file di prova temporaneo in `src/game/` che usa `document`, `setTimeout` o `performance` fa fallire `tsc -p tsconfig.headless.json --noEmit`; tolto il file, torna verde

---

## Implementation Notes

*Derived from ADR-0003 Decision / Toolchain:*

`tsconfig.headless.json` estende `./tsconfig.json`; `include` viene sostituito, non unito. `tsconfig.tests.json` serve perché oggi nessun `tsconfig` controlla i test (12 file); i test importano `vitest` in modo esplicito e non servono `@types/node`. Restano non controllati `vite.config.ts` e `playwright.config.ts` (usano `node:`): accettato (QQ-07). `platform.d.ts` non confligge con la libreria DOM del `tsconfig` principale (verificato), ma `skipLibCheck: true` ne salta il controllo: tienilo minimo (due classi).

---

## Out of Scope

- Story 002: test sulle API vietate che il compilatore non vede (`Date`, `Math.random`, `async`)
- Story 003: regole di import e cicli

---

## Files

- `tsconfig.headless.json` (nuovo)
- `tsconfig.tests.json` (nuovo)
- `src/game/platform.d.ts` (nuovo)
- `package.json` (script `typecheck`, `build`, `build:single`)

Deviazione: `tsconfig.tests.json` include `tests/unit` (non `tests`): la spec Playwright richiederebbe `@types/node`. Vedi `production/qa/smoke-2026-12-05.md`.

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Config/Data
**Required evidence**: smoke check pass in `production/qa/smoke-[date].md`, che annota il file di prova usato e l'errore di `tsc` ottenuto

**Status**: [x] Created

---

## Dependencies

- Depends on: None
- Unlocks: `production/epics/code-structure/story-002-architecture-test-forbidden-apis.md`

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 3/3 passing (riverificati il 2026-12-06: `npm run typecheck` verde; un file di prova con `document`, `setTimeout`, `performance` dà TS2584/TS2304 con `tsconfig.headless.json`, tolto torna verde)
**Deviations**: ADVISORY — `tsconfig.tests.json` include `tests/unit`, non `tests` (la spec Playwright vorrebbe `@types/node`); riportato in `architecture.md`
**Test Evidence**: `production/qa/smoke-2026-12-05.md`
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- `tsconfig.tests.json` controlla solo `tests/unit` (`tsconfig.tests.json`) · kept 2026-12-06
