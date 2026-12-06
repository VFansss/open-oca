# Story 004: Sposta i sistemi foglia in `game/<sistema>/`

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
**ADR Decision Summary**: la logica headless sta in `src/game/<sistema>/` con un `index.ts` come unica API pubblica; si sposta un sistema per volta, con i test verdi a ogni passo.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: HIGH
**Engine Notes**: nessuna API nuova; i file spostati sono già puliti (nessuna API vietata, nessun import esterno).

**Control Manifest Rules (this layer)**:
- Required: ogni sistema di `game/` espone solo `index.ts`; un nuovo sistema nasce con la sua cartella, il suo `index.ts` e la sua cartella di test (`tests/unit/game/<sistema>/`)
- Required: import relativi, un tipo condiviso sta nel sistema di livello più basso
- Forbidden: importare un sistema per percorso interno; cicli tra sistemi

---

## Acceptance Criteria

- [ ] `game/rng.ts`, `game/attributes.ts`, `game/board.ts` e `game/pack.ts` diventano `game/rng/`, `game/attributes/`, `game/board/`, `game/pack/`, ciascuno con il suo `index.ts`; il traduttore di `ui/i18n.ts` diventa `game/i18n/` (il JSON dei testi resta una foglia dati)
- [ ] I loro test stanno in `tests/unit/game/<sistema>/` e passano invariati nella sostanza (nessun test cancellato o indebolito)
- [ ] Ogni import da fuori del sistema passa dall'`index.ts`; `npm run typecheck`, `npm run test:unit` e i test d'architettura (story 002–003) passano
- [ ] Nessuna riga di logica cambia: il diff, a parte percorsi e import, è vuoto

---

## Implementation Notes

*Derived from ADR-0003 Migration Plan, passo 2:*

Un sistema per volta, un commit per sistema, test verdi a ogni passo. `pack` va in `game/pack/` (ADR-0002 poi lo riempie: qui si sposta soltanto). `i18n` sposta il traduttore; i testi visibili restano fuori dal codice. `config.ts` e `main.ts` possono importare da tutto, ma sempre dall'`index.ts` dei sistemi.

---

## Out of Scope

- Story 005: `director` e `ai`
- Story 006: `render/` → `world/`
- Epic `pack-format`: nuovo validatore con Zod

---

## Files

- `src/game/{rng,attributes,board,pack}/index.ts` (spostati da `src/game/*.ts`)
- `src/game/i18n/index.ts` (spostato da `src/ui/i18n.ts`)
- `src/main.ts`, `src/ui/describe.ts`, `src/ui/hud.ts` (import)
- `tests/unit/game/{rng,attributes,board,pack,i18n}/` (test spostati; i test del `Translator` divisi da `tests/unit/ui/i18n.test.ts`, che tiene il controllo delle stringhe di `ui/describe`)

Diff di `src/`: solo righe di import. 104 test verdi come prima, typecheck e smoke `@boot` verdi. Ogni file è diventato direttamente l'`index.ts` del suo sistema (nessun file interno).

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: i test esistenti di rng, attributes, board, pack e i18n, spostati sotto `tests/unit/game/<sistema>/` — must exist and pass

**Status**: [x] Created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-003-architecture-test-import-rules.md`
- Unlocks: `production/epics/code-structure/story-005-migrate-director-and-ai.md`

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 4/4 passing ("nessuna riga di logica cambia" verificato sul diff dello spostamento, 2026-12-05; i test di `tests/unit/game/{rng,attributes,board,pack,i18n}/` verdi il 2026-12-06)
**Deviations**: None
**Test Evidence**: `tests/unit/game/{rng,attributes,board,pack,i18n}/`
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- none beyond the design
