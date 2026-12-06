# Story 005: Sposta regista e IA in `game/<sistema>/`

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
**ADR Decision Summary**: i sistemi che dipendono dagli altri (`director`, `ai`) si spostano dopo le foglie; ogni sistema espone solo `index.ts` e non crea cicli.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: HIGH
**Engine Notes**: nessuna API nuova. Attenzione al rischio dichiarato dall'ADR: cicli tra regista e sistemi Feature; oggi `ai` importa tipi da `director` e `director` non importa `ai`, quindi non c'è ciclo.

**Control Manifest Rules (this layer)**:
- Required: ogni sistema di `game/` espone solo `index.ts`; tipi condivisi nel sistema di livello più basso
- Required: il regista resta sincrono, senza DOM, e chiede il caso solo all'`Rng` iniettato
- Forbidden: importare un sistema per percorso interno; cicli tra sistemi; API vietate in `src/game/`

---

## Acceptance Criteria

- [ ] `game/director.ts` e `game/ai.ts` diventano `game/director/` e `game/ai/` con il loro `index.ts`; i test stanno in `tests/unit/game/director/` e `tests/unit/game/ai/`
- [ ] `config.ts`, `play/match-controller.ts`, `ui/*` e `main.ts` importano da `game/director` e `game/ai` solo tramite `index.ts`
- [ ] `npm run typecheck`, `npm run test:unit` e i test d'architettura passano; nessun ciclo tra `director`, `ai`, `pack`, `attributes`, `board`, `rng`
- [ ] Nessuna riga di logica cambia (solo percorsi e import)

---

## Implementation Notes

*Derived from ADR-0003 Migration Plan, passo 2, e dai Risks:*

`director.ts` è il file più grande (529 righe): spostalo intero, senza spezzarlo (spezzarlo è lavoro dell'epic del regista). Se un tipo serve sia a `director` sia a `ai` e crea tensione, mettilo nel sistema più basso e importalo dal suo `index.ts`; se non basta, annota la dipendenza come Open Question (QQ-09) invece di iniettarla in questa story.

---

## Out of Scope

- Epic del regista (GDD 1): nuove funzioni, record di partita, log sigillato
- Story 006: `world/`

---

## Files

- `src/game/director/index.ts` (spostato intero da `src/game/director.ts`, nessun file interno)
- `src/game/ai/index.ts` (spostato da `src/game/ai.ts`)
- `tests/unit/game/director/director.test.ts`, `tests/unit/game/ai/ai.test.ts` (spostati)

`tests/unit/game/fixtures.ts` resta in `tests/unit/game/`: lo usano i test di più sistemi e di `play/` e `ui/`. Gli import di `config.ts`, `main.ts`, `play/match-controller.ts` e `ui/*` erano già `game/director` e `game/ai`: ora si risolvono negli `index.ts` senza cambiare. Diff: solo righe di import. Archi tra sistemi: `ai → director, pack, rng`; `director → attributes, board, pack, rng`; nessun ciclo. 104 test, typecheck e smoke `@boot` verdi.

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/game/director/` e `tests/unit/game/ai/` (i test esistenti, spostati) — must exist and pass

**Status**: [x] Created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-004-migrate-leaf-systems.md`
- Unlocks: `production/epics/code-structure/story-006-world-migration-and-build-check.md`

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 4/4 passing (spostamento con solo righe di import, 2026-12-05; `tests/unit/game/director/` e `ai/` e il test d'architettura verdi il 2026-12-06, nessun ciclo)
**Deviations**: None
**Test Evidence**: `tests/unit/game/director/`, `tests/unit/game/ai/`
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- none beyond the design
