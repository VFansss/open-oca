# Story 002: Determinismo nel browser: vettori dell'Rng e hash del log (AC-18, AC-22)

> **Epic**: Regista globale e loop a eventi
> **Status**: Complete
> **Layer**: Core
> **Type**: Integration
> **Estimate**: M
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/director.md` (AC-18, AC-22: «su Node e nel browser»)
**Requirement**: `TR-director-002`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0001: Regista headless e log sigillato
**ADR Decision Summary**: mulberry32 e FNV-1a 64 su interi soltanto, senza `Math.random` né float nel log, così il risultato non dipende dal motore JavaScript.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: LOW
**Engine Notes**: i vettori dell'AC-22 e l'hash pinnato del seed 7 oggi sono verificati solo in Vitest (Node). Playwright 1.64.1 gira su Chromium: basta la prova in un motore del browser; Firefox e WebKit sono fuori portata.

**Control Manifest Rules (this layer)**:
- Required: valori nel log solo interi
- Forbidden: `Math.random` e `Date` in `src/game`

---

## Acceptance Criteria

*From GDD `design/gdd/director.md` (AC-18, AC-22), scoped to this story:*

- [ ] **GIVEN** i seed 0, 7 e 4294967295, **WHEN** la pagina del gioco estrae 3 valori dall'`Rng` del regista, **THEN** coincidono con i vettori di D1 (a 10 decimali), come in Node
- [ ] **GIVEN** la partita `openoca` con seed 7, **WHEN** finisce nel browser, **THEN** l'hash finale del log è uguale a quello pinnato in `record.test.ts`

---

## Implementation Notes

Serve una finestra sul regista dalla pagina: usa un test hook in `src/hook.ts` in sola lettura (per esempio `window.GAME_DETERMINISM = { rng(seed, n), finalHash(seed) }`), attivo come gli altri hook (`GAME_CLOCK`, `GAME_AUDIO`), mai nella build di produzione se gli altri non ci sono. Il test è `tests/integration/determinism.spec.ts`; i valori attesi si importano dalle stesse costanti dei test unit, non si copiano a mano. Se l'hash differisce, è un bug di determinismo vero: fermati e annotalo.

---

## Out of Scope

- Firefox e WebKit
- Prestazioni di hash e replay (storia a parte quando servirà il confronto con la rete)

---

## Files

- `src/hook.ts` (hook nuovo, sola lettura)
- `tests/integration/determinism.spec.ts` (nuovo)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: `tests/integration/determinism.spec.ts` — must exist and pass

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
