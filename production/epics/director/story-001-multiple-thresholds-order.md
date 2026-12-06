# Story 001: Più soglie insieme: l'ordine dei lanci (AC-33)

> **Epic**: Regista globale e loop a eventi
> **Status**: Complete
> **Layer**: Core
> **Type**: Logic
> **Estimate**: S
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/director.md` (soglie sugli attributi, AC-33, cross-review 6 W5-2)
**Requirement**: `TR-director-004`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0001: Regista headless e log sigillato
**ADR Decision Summary**: il regista è una macchina pura e sincrona; stesso pack, seed e azioni danno lo stesso log, quindi anche l'ordine dei lanci simultanei è un contratto.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: LOW
**Engine Notes**: nessuna API nuova. Il codice esiste in `src/game/director/index.ts`; manca il test dell'AC-33, l'unico dei 33 senza un test con il suo tag.

**Control Manifest Rules (this layer)**:
- Required: ogni valore casuale dall'`Rng` iniettato, l'ordine di consumo è un contratto
- Forbidden: `Date`, `Math.random`, DOM e `console` in `src/game`

---

## Acceptance Criteria

*From GDD `design/gdd/director.md` (AC-33), scoped to this story:*

- [ ] **GIVEN** due regole `attribute_threshold` R1 e R2 (in quest'ordine nel pack) e un evento `all` che fa attraversare entrambe le soglie a P1 e P2, **WHEN** l'evento finisce, **THEN** i lanci sono R1·P1, R1·P2, R2·P1, R2·P2 (letti dal log)
- [ ] Lo stesso test con le regole scritte nell'ordine inverso (R2, R1) dà R2·P1, R2·P2, R1·P1, R1·P2: l'ordine segue il pack, non gli id

---

## Implementation Notes

Aggiungi un test `AC-33: …` in `tests/unit/game/director/director.test.ts`, accanto a AC-32 (stessa forma: pack di prova piccolo, seed fisso). Guardalo fallire prima: se l'ordine reale è diverso (per esempio per giocatore e poi per regola), il GDD dice R1·P1, R1·P2, R2·P1, R2·P2 e il codice si corregge, annotandolo nella storia.

---

## Out of Scope

- Il peso delle soglie per l'IA (`groupWorth`, GDD dell'IA)

---

## Files

- `tests/unit/game/director/director.test.ts` (test nuovo)
- `src/game/director/index.ts` (solo se il test trova un'altra sequenza)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/game/director/director.test.ts` — must exist and pass

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
