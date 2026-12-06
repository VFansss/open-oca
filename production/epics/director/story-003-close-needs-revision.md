# Story 003: Chiudere «Needs Revision»: matrice AC → test e registro dei requisiti

> **Epic**: Regista globale e loop a eventi
> **Status**: Complete
> **Layer**: Core
> **Type**: Config/Data
> **Estimate**: S
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/director.md` (Acceptance Criteria; stato «Needs Revision» in `design/gdd/systems-index.md`)
**Requirement**: `TR-director-004`, `TR-director-006`, `TR-director-007` (coperti solo dal GDD)
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: N/A — documentazione e registro, nessuna decisione nuova
**ADR Decision Summary**: N/A
**ADR Version**: N/A

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: LOW
**Engine Notes**: nessuna.

**Control Manifest Rules (this layer)**:
- Required: i documenti di design restano la fonte di verità; i criteri di accettazione si citano per tag (`AC-NN`)

---

## Acceptance Criteria

*Scoped to this story:*

- [x] Una tabella AC-01…AC-33 → nome del test (file e titolo) è scritta in `design/gdd/director.md` o in un file accanto; AC-20 rimanda al test di architettura che vieta DOM e three.js in `src/game`, AC-33 e AC-22 alle storie 001 e 002
- [x] `docs/architecture/tr-registry.yaml`: TR-director-005 dice 9 effetti, non 8 (`attribute, move, move_to, move_again, skip, trap, release, reroll, event`)
- [x] Lo stato del regista in `design/gdd/systems-index.md` passa da «Needs Revision» ad «Approved» solo se le storie 001 e 002 sono Complete e nessun AC resta senza test; altrimenti la riga dice che cosa manca

---

## Implementation Notes

La tabella si costruisce con `grep -o "AC-[0-9]*"` sui test del regista (`tests/unit/game/director/`), poi a mano per AC-20. Non si cambia nessun criterio del GDD: se uno è sbagliato, si annota e si apre una revisione, non si riscrive qui.

---

## Out of Scope

- ADR-0004 (log come bus e ritmo di presentazione), che riguarda la presentazione
- Riscrivere il GDD

---

## Files

- `design/gdd/director.md` (tabella AC → test)
- `docs/architecture/tr-registry.yaml` (TR-director-005)
- `design/gdd/systems-index.md` (stato)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Config/Data
**Required evidence**: smoke check pass (`production/qa/smoke-[date].md`)

**Status**: [x] `production/qa/director-ac-tests.md`

---

## Dependencies

- Depends on: `production/epics/director/story-001-multiple-thresholds-order.md`, `production/epics/director/story-002-determinism-in-browser.md`

## Completion Notes

- Tabella: `production/qa/director-ac-tests.md`, AC-01…AC-33, nessuno senza test.
- Il registro (TR-pack-format-005) diceva già 9 effetti; TR-director-005 parla di azioni e non nomina gli effetti.
- Stato del regista nel systems-index: Approved (storie 001 e 002 Complete).
