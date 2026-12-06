# Story 003: Test d'architettura, regole di import e cicli

> **Epic**: Struttura del codice e migrazione del prototipo
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: nessuno (epic di infrastruttura, ADR-0003)
**Requirement**: N/A — nessun TR-ID: l'epic non deriva da un GDD

**ADR Governing Implementation**: ADR-0003: Struttura del codice, confine headless e toolchain
**ADR Decision Summary**: chi può importare chi è una tabella (`game/`, `play/`, `ui/`, `world/`, `utils/`), con `index.ts` come unica porta di ogni sistema e nessun ciclo tra i sistemi; il test d'architettura la fa rispettare.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2, Vitest 5.0.5 | **Risk**: HIGH
**Engine Notes**: stessa lettura dei sorgenti della story 002 (`import.meta.glob` `?raw`, QQ-08).

**Control Manifest Rules (this layer)**:
- Required: confini di import — `play/` importa `game/` (da `index.ts`) e `utils/`; `ui/` importa `game/`, `play/`, `utils/`; `world/` importa `game/`, `play/`, `utils/`, `three`; `utils/` non importa niente del progetto; `main.ts`, `config.ts`, `hook.ts` possono importare tutto
- Required: `world/` e `ui/` non si importano a vicenda; `three` e `three/addons` solo in `world/` e nei suoi test
- Forbidden: importare un sistema di `game/` per percorso interno, creare cicli tra sistemi, usare import senza effetto (`import './x'`) in `game/`
- Forbidden: alias di percorso (import relativi)

---

## Acceptance Criteria

- [ ] Una funzione pura (mappa percorso→sorgente → violazioni) estrae gli archi da `import`, `import type`, `export … from`, `export * from` e `import()` con stringa letterale, **prima** di togliere le stringhe; i file `.json` sono foglie, `./dir` si risolve in `dir/index.ts`, i `.d.ts` non sono nodi
- [ ] File di prova fanno fallire il test se: importano `three` fuori da `world/`; importano `../world/…` da `game/`; importano un altro sistema per percorso interno; formano un ciclo tra due sistemi (visita in profondità sul grafo tra cartelle di sistema); hanno un import senza effetto in `game/`
- [ ] Sul codice reale (che a questo punto ha ancora i file piatti) il test passa o segnala solo ciò che la migrazione delle story 004–006 sistemerà, senza falsi positivi; la differenza è scritta nelle note della story

---

## Implementation Notes

*Derived from ADR-0003 Confine headless, punto 4, e Regole di import:*

Il grafo è tra cartelle di sistema, non tra file. I tipi condivisi tra due sistemi stanno nel sistema di livello più basso e si importano dal suo `index.ts`. I livelli interni a `game/` (Foundation, Core, Feature) restano una convenzione (QQ-09): non imporli ora. Non vede accessi dinamici (`import(variabile)`): limite accettato. Riusa il file di lettura e le liste della story 002; la tabella delle regole sta nello stesso file delle liste.

---

## Out of Scope

- Story 004–006: spostare davvero i file (qui si costruisce il controllo)
- QQ-09: imporre i livelli interni di `game/`

---

## Files

- `tests/unit/architecture/import-rules.test.ts` (14 test)
- `tests/unit/architecture/imports.ts` (estrazione degli import, risoluzione, regole, cicli)
- `tests/unit/architecture/rules.ts` (tabella `AREA_IMPORTS`, `AREA_PACKAGES`, `LEGACY_AREAS`)
- `tests/unit/architecture/source.ts` (`stripComments`, che conserva le stringhe)

Scelte non coperte dall'ADR: `src/config.ts` si importa da ogni area tranne `game/` (oggi lo usano `ui/hud.ts` e la scena 3D); `render/` vale come `world/` (`LEGACY_AREAS`) fino alla story 006. Il codice reale passa; visto fallire con `src/ui/__probe.ts` che importa `three`, poi rimosso.

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/architecture/import-rules.test.ts` — must exist and pass

**Status**: [x] Created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-002-architecture-test-forbidden-apis.md`
- Unlocks: `production/epics/code-structure/story-004-migrate-leaf-systems.md`

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 3/3 passing (test d'architettura verde il 2026-12-06; `LEGACY_AREAS` tolto dalla story 006)
**Deviations**: None
**Test Evidence**: `tests/unit/architecture/import-rules.test.ts`
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- `src/config.ts` si importa da ogni area tranne `game/` (`tests/unit/architecture/rules.ts`) · kept 2026-12-06
