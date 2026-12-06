# Story 002: Test d'architettura, API vietate in `game/`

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
**ADR Decision Summary**: il compilatore non blocca `Date` né `Math.random`; un test Vitest legge i sorgenti di `src/game/` e fallisce se ci trova le API vietate dall'ADR-0001.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2, Vitest 5.0.5 | **Risk**: HIGH
**Engine Notes**: la lettura dei sorgenti con `import.meta.glob` in modalità `?raw` non è verificata con Vite 8 e Vitest 5 (QQ-08): provarla per prima. Alternativa: `node:fs` con `@types/node` (allora `tsconfig.tests.json` ne ha bisogno). Vitest 5: `clearMocks` attivo, un solo progetto in ambiente `node`.

**Control Manifest Rules (this layer)**:
- Required: il test d'architettura sta in `tests/unit/architecture/`; la lista delle API vietate e l'allowlist dei pacchetti stanno in un solo file
- Required: i test di `game/` non usano mock (iniezione delle dipendenze)
- Forbidden: `Math.random`, `Date`, `performance`, `setTimeout`, `setInterval`, `crypto`, `fetch`, `localStorage`, `window`, `document`, `navigator`, `requestAnimationFrame`, `console`, `async`, `await`, `Promise` in `src/game/`
- Forbidden: commenti `allow` che aggirano la scansione (erodono la regola)

---

## Acceptance Criteria

- [ ] Il test legge tutti i sorgenti di `src/game/` con `import.meta.glob` `?raw` (solo se non funziona, ripiego su `node:fs` con `@types/node`); l'esito della prova è annotato nel commit
- [ ] Il test toglie commenti e stringhe e fallisce su file di prova che usano `Date`, `Math.random` o `async`; le parole contano solo come nomi globali (confini di parola, non dopo un punto), quindi `board.date` o la parola in un commento non falliscono
- [ ] Sul codice reale di `src/game/` il test passa
- [ ] L'elenco delle API vietate e l'allowlist dei pacchetti (`zod/mini` previsto, non ancora in `package.json`) stanno in un solo file

---

## Implementation Notes

*Derived from ADR-0003 Confine headless, punti 3 e 5:*

Il test non vede gli accessi dinamici (`globalThis['Date']`, `import(variabile)`): limite accettato, scrivilo nel commento del file. Falsi positivi (la parola `Date` dentro un nome): si risolvono affinando il comparatore con casi reali, mai con commenti `allow`. Funzione di scansione pura (sorgente → violazioni) provata con stringhe di prova, poi una prova sul disco reale. `typescript-eslint` non gira su TS 7, quindi nessun ESLint.

---

## Out of Scope

- Story 003: regole di import, `index.ts` e cicli (stesso modulo di lettura dei sorgenti, ma altri controlli)

---

## Files

- `tests/unit/architecture/forbidden-apis.test.ts` (8 test)
- `tests/unit/architecture/rules.ts` (API vietate, allowlist dei pacchetti)
- `tests/unit/architecture/source.ts` (lettura con `import.meta.glob` `?raw`, rimozione di commenti e stringhe, scansione)

QQ-08 risolta: `import.meta.glob` `?raw` funziona con Vite 8.3.4 e Vitest 5.0.5; nessun `@types/node`. Visto fallire su `src/game/__probe.ts` con `Date.now()` (riga 1), poi rimosso.

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/architecture/forbidden-apis.test.ts` — must exist and pass

**Status**: [x] Created

---

## Dependencies

- Depends on: `production/epics/code-structure/story-001-headless-compiler-boundary.md`
- Unlocks: `production/epics/code-structure/story-003-architecture-test-import-rules.md`

## Completion Notes
**Completed**: 2026-12-06
**Criteria**: 4/4 passing (test d'architettura verde il 2026-12-06 sul codice attuale)
**Deviations**: None
**Test Evidence**: `tests/unit/architecture/forbidden-apis.test.ts`
**Reviewed by**: self, no independent review (`/code-review` previsto prima della chiusura dello sprint)

## Calls beyond the design
- none beyond the design
