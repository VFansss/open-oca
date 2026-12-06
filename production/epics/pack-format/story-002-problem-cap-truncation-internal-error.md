# Story 002: Tetto dei problemi, troncamento dei testi ed errore interno

> **Epic**: Formato dei pack e validazione
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (regola 10, lista completa dei problemi)
**Requirement**: `TR-pack-format-006`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: i problemi hanno un tetto di 1 000 con un ultimo `too_many_problems`; le stringhe del pack copiate nei `params` si troncano a 80 caratteri; un'eccezione interna diventa `internal_error` e non esce mai dal validatore.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: MEDIUM
**Engine Notes**: nessuna API nuova. `PROBLEM_CAP`, `PARAM_TEXT_LIMIT` e il `catch` che produce `internal_error` esistono già (`problems.ts`, `validate.ts`) ma nessun test li esercita.

**Control Manifest Rules (this layer)**:
- Required: i problemi hanno un tetto di 1 000 con un ultimo problema `too_many_problems`; le stringhe del pack copiate nei `params` si troncano a 80 caratteri
- Required: il validatore è sincrono e non propaga mai un'eccezione: un'eccezione interna diventa `internal_error`
- Required: nessun testo d'errore di Zod arriva a schermo; il `message` si costruisce da `code` e `params`

---

## Acceptance Criteria

*From GDD `design/gdd/pack-format.md` (AC-18) and ADR-0002, scoped to this story:*

- [ ] Un pack con più di 1 000 errori restituisce esattamente 1 000 problemi più un ultimo `too_many_problems` con `limit: 1000`, e nessun altro dopo di lui
- [ ] Una stringa del pack di 200 caratteri copiata in un `param` (per esempio un id sconosciuto) arriva nel problema con al massimo 80 caratteri più il segno di troncamento; il problema non contiene l'originale intero
- [ ] Un file che fa lanciare un'eccezione dentro il validatore (una mappa di file il cui `get` lancia) dà `ok: false` con un problema `internal_error`, e `validatePack` non lancia

---

## Implementation Notes

*Derived from ADR-0002 Implementation Guidelines:*

Nuovo file di test `tests/unit/game/pack/problems.test.ts`. Per il tetto, genera un `board.json` con più di 1 000 caselle all'indice sbagliato partendo dalla fixture (`tests/unit/game/pack/fixture.ts`). Per `internal_error`, passa una `Map` sottoclasse il cui `get` lancia quando legge `board.json`: è un test della frontiera del validatore, non un mock (nessuna libreria di mock, regola del manifesto per `game/`). Verifica anche che il numero di problemi non cresca dopo il tetto (cioè `add` non accumula). Se un test trova un difetto, correggi `problems.ts` o `validate.ts` e annotalo nella storia.

---

## Out of Scope

- Story 001: percorsi e firme dei file
- Messaggi nelle altre lingue (GDD 5)

---

## Files

- `tests/unit/game/pack/problems.test.ts` (nuovo)
- `src/game/pack/problems.ts`, `src/game/pack/validate.ts` (solo se un test trova un difetto)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/game/pack/problems.test.ts` — must exist and pass

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None
