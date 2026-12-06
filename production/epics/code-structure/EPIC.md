# Epic: Struttura del codice e migrazione del prototipo

> **Layer**: Foundation
> **GDD**: nessuno (epic di infrastruttura prevista da ADR-0003)
> **Architecture Module**: `src/` (`game/`, `play/`, `ui/`, `world/`, `utils/`), `tsconfig.headless.json`, `tests/unit/architecture/`
> **Status**: Complete
> **Stories**: 7 stories — see the Stories table below

## Overview

Porta il prototipo, oggi a file piatti in `src/game/` (`ai.ts`, `director.ts`,
`pack.ts`…), nella struttura decisa da ADR-0003: la logica headless in
`src/game/<sistema>/` con un `index.ts` per sistema, e il resto di `src/` come i
progetti three.js (`world/`, `ui/`, `play/`, `utils/`). Aggiunge ciò che fa
rispettare il confine headless: `tsconfig.headless.json`, `tsconfig.tests.json`,
lo script `typecheck` e il test d'architettura (API vietate, regole di import,
cicli). È il primo lavoro da fare: ogni altra storia crea o sposta file sotto
`src/`.

## Governing ADRs

| ADR | Decision Summary | Engine Risk |
|-----|------------------|-------------|
| ADR-0003: Struttura del codice, confine headless e toolchain | `game/<sistema>/index.ts`, `tsconfig.headless.json` con `types: []`, test d'architettura, Vitest 5 a progetto singolo | HIGH |
| ADR-0001: Regista headless e log sigillato | elenco delle API vietate in `src/game/` (che ADR-0003 fa rispettare) | LOW |

## GDD Requirements

Nessun requisito TR: l'epic non deriva da un GDD. I vincoli sono le regole di
ADR-0003 e le sezioni Foundation del control manifest (`docs/architecture/control-manifest.md`).

## Stories

| # | Story | Type | Status | ADR |
|---|-------|------|--------|-----|
| 001 | [Confine headless nel compilatore](story-001-headless-compiler-boundary.md) | Config/Data | Complete | ADR-0003 |
| 002 | [Test d'architettura, API vietate in `game/`](story-002-architecture-test-forbidden-apis.md) | Logic | Complete | ADR-0003 |
| 003 | [Test d'architettura, regole di import e cicli](story-003-architecture-test-import-rules.md) | Logic | Complete | ADR-0003 |
| 004 | [Sposta i sistemi foglia in `game/<sistema>/`](story-004-migrate-leaf-systems.md) | Logic | Complete | ADR-0003 |
| 005 | [Sposta regista e IA in `game/<sistema>/`](story-005-migrate-director-and-ai.md) | Logic | Complete | ADR-0003 |
| 006 | [`render/` diventa `world/` e verifica della build](story-006-world-migration-and-build-check.md) | Visual/Feel | Complete | ADR-0003 |
| 007 | [Allinea ADR e `architecture.md` ai percorsi nuovi](story-007-align-docs-with-new-paths.md) | Config/Data | Complete | ADR-0003 |

## Definition of Done

- Every story implemented, reviewed and closed with `/story-done`
- `npm run typecheck` (tre `tsc`) e `npm test` passano; il test d'architettura fallisce sulle violazioni note
- Il prototipo gira come prima della migrazione (test esistenti verdi)
- Logic and Integration stories have passing tests in the test root
