# Story 007: Allinea ADR-0001, ADR-0002 e `architecture.md` ai percorsi nuovi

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
**ADR Decision Summary**: dopo la migrazione, ADR-0001 e ADR-0002 devono citare i percorsi reali (`world`, `ui`, `play`, `utils`) e la correzione su `Date`/`Math.random`; `architecture.md` deve concordare con ADR-0003.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: LOW
**Engine Notes**: solo documenti; nessuna API.

**Control Manifest Rules (this layer)**:
- Required: `THREE.Timer` sta in `world/systems/`, mai in `play/` (`three` solo in `world/`)
- Required: i test stanno in `tests/unit/game/<sistema>/`, `tests/unit/world/`, `tests/unit/architecture/`
- Forbidden: documenti che contraddicono un ADR Accepted (vale l'ADR)

---

## Acceptance Criteria

- [ ] ADR-0001 e ADR-0002 usano i percorsi di ADR-0003; la frase di ADR-0001 sul `tsconfig` dice che `Date` e `Math.random` compilano (li prende il test); tolto "`BigInt` o" dal testo sull'hash, che già vieta `BigInt` sul percorso caldo
- [ ] La riga *Depends On* di ADR-0002 dice "byte dei file in ordine di percorso, testi NFC e LF" e non "forma canonica"
- [ ] `architecture.md`: `THREE.Timer` non compare in `play/` (Module Ownership e Data Flow) ma in `world/systems/` che chiama `pacing.tick(dt)`; i test sono in `tests/unit/game/<sistema>/`; la versione del documento e `Last Updated` sono aggiornate

---

## Implementation Notes

*Derived from ADR-0003 Migration Plan, passo 6, e dall'architecture review del 2026-12-05:*

Solo correzioni di testo: non cambiare decisioni. Le modifiche agli ADR sono allineamenti ai fatti già decisi (ADR-0003 e le correzioni dell'hash del 2026-12-05); se ne emerge una che cambia una decisione, apri un ADR nuovo invece di editare. Rigenera il control manifest (`/create-control-manifest`) dopo le modifiche e fai ripartire `/architecture-review` per timbrare i nuovi contenuti.

---

## Out of Scope

- ADR-0004: dove tenere il ritmo e chi manda `timeout`
- Scrivere ADR-0005, 0006, 0007

---

## Files

- `docs/architecture/adr-0001-deterministic-director.md` (percorsi `game/director/`, `game/rng/`, `game/board/`; tolto "`BigInt` o")
- `docs/architecture/adr-0002-pack-validator.md` (*Depends On* sui byte; Migration Plan con i percorsi già spostati)
- `docs/architecture/architecture.md` (versione 3: `THREE.Timer` nel loop di `world/systems/` che chiama `pacing.tick(dt)`, non in `play/`; test in `tests/unit/game/<sistema>/`; nota su `tsconfig.tests.json` solo `tests/unit`; QQ-08 risolta)
- `production/qa/smoke-2026-12-05.md` (voce della story)

La frase di ADR-0001 su `Date`/`Math.random` era già corretta. Restano da fare, con le skill: rigenerare il control manifest (`/create-control-manifest`) e rilanciare `/architecture-review`.

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Config/Data
**Required evidence**: smoke check pass in `production/qa/smoke-[date].md` (ricerca testuale dei percorsi vecchi `src/render` negli ADR e di `Timer` in `play/`: nessun risultato)

**Status**: [x] Created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-006-world-migration-and-build-check.md`
- Unlocks: None

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 3/3 passing (ricerche testuali rifatte il 2026-12-06: nessun `src/render` negli ADR né in `architecture.md`, nessun `Timer` in `play/`)
**Deviations**: ADVISORY — restano da fare `/create-control-manifest` e `/architecture-review` sui documenti aggiornati
**Test Evidence**: `production/qa/smoke-2026-12-05.md`
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- none beyond the design
