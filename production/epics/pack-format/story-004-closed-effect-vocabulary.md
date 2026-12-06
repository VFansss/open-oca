# Story 004: Vocabolario chiuso degli effetti, nove e non otto

> **Epic**: Formato dei pack e validazione
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Logic
> **Estimate**: S
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (regola 4, effetti; AC-12)
**Requirement**: `TR-pack-format-005`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: ogni oggetto dello schema è `strictObject`; il vocabolario degli effetti è chiuso e un tipo sconosciuto è un errore che elenca quelli noti.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: MEDIUM
**Engine Notes**: nessuna API nuova. Dall'introduzione di `release` gli effetti sono nove (`EFFECT_TYPES` in `src/game/pack/schema.ts`); il GDD (AC-12) lo dice già, ma il test, la tabella dei requisiti dell'epic e il testo di `TR-pack-format-005` nel registro parlano ancora di otto.

**Control Manifest Rules (this layer)**:
- Required: ogni oggetto dello schema è `strictObject`
- Required: nessun testo d'errore di Zod arriva a schermo; il `message` nasce da `code` e `params`
- Forbidden: elenchi di effetti scritti a mano in più posti (una sola fonte, `EFFECT_TYPES`)

---

## Acceptance Criteria

*From GDD `design/gdd/pack-format.md` (AC-12), scoped to this story:*

- [ ] Un effetto `{ "type": "teleport" }` dà un errore il cui messaggio elenca **tutti** gli effetti di `EFFECT_TYPES` (nove), e il test lo verifica contro `EFFECT_TYPES` e non contro un numero scritto a mano
- [ ] Ogni tipo di `EFFECT_TYPES` ha nello schema un ramo che lo accetta con i suoi campi, e nessun ramo accetta un tipo fuori dall'elenco (un test per l'accordo tra elenco e schema)
- [ ] La tabella dei requisiti di `production/epics/pack-format/EPIC.md` e il titolo del test dicono nove

---

## Implementation Notes

*Derived from ADR-0002 Decision 3:*

Modifica `tests/unit/game/pack/validate.test.ts` (il test "AC-12" ha nel titolo "8 known effects"). Il test di accordo elenco/schema: per ogni tipo di `EFFECT_TYPES` costruisci un effetto minimo valido e controlla che la validazione non lo rifiuti per il tipo. `TR-pack-format-005` nel registro (`docs/architecture/tr-registry.yaml`) dice ancora "8 effetti": non si modifica qui, ma si annota nelle note di chiusura perché lo corregga `/architecture-review`.

---

## Out of Scope

- Nuovi effetti
- Aggiornare il registro dei TR (lo fa `/architecture-review`)

---

## Files

- `tests/unit/game/pack/validate.test.ts` (titolo e asserzioni di AC-12, test di accordo)
- `production/epics/pack-format/EPIC.md` (tabella: "Vocabolario chiuso di 9 effetti")

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/game/pack/validate.test.ts` — must exist and pass

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None
