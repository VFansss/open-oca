# Story 003: Catena di migrazioni provabile

> **Epic**: Formato dei pack e validazione
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Logic
> **Estimate**: S
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (regola 2, compatibilità; Open Question 7)
**Requirement**: `TR-pack-format-003`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: ogni migrazione è una funzione pura legata alla versione del gioco che ha cambiato il formato, applicata in catena.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: MEDIUM
**Engine Notes**: nessuna API nuova. Oggi `MIGRATIONS` in `src/game/pack/validate.ts` è una costante di modulo, vuota (il formato parte da 0.1.0): la catena non si può provare senza una migrazione vera. AC-05 passa solo perché non c'è niente da migrare.

**Control Manifest Rules (this layer)**:
- Required: ogni migrazione è una funzione pura, legata alla versione del gioco che ha cambiato il formato, applicata in catena
- Required: i test di `game/` non usano mock (iniezione delle dipendenze)
- Forbidden: `JSON.parse` su un file di pack

---

## Acceptance Criteria

*From GDD `design/gdd/pack-format.md` (AC-05) and ADR-0002, scoped to this story:*

- [ ] `ValidateOptions` accetta un elenco opzionale `migrations`; se manca vale l'elenco del gioco (oggi vuoto), e il comportamento di AC-05 non cambia
- [ ] Con due migrazioni iniettate (a 0.2.0 e a 0.3.0), un pack scritto per 0.1.0 le riceve entrambe, nell'ordine delle versioni, e passa la validazione; un pack scritto per 0.2.5 riceve solo la seconda
- [ ] Un pack già alla versione corrente non riceve nessuna migrazione, e una migrazione che modifica un documento non cambia i file originali del pack (solo la copia letta)

---

## Implementation Notes

*Derived from ADR-0002 Decision 4 and Implementation Guidelines:*

Aggiungi `migrations?: readonly Migration[]` a `ValidateOptions` (tipo esportato da `index.ts`, la porta del sistema) e usa quell'elenco al posto della costante quando c'è. È un'iniezione di dipendenza, non un singleton. Le migrazioni ricevono i documenti già letti dal parser rigoroso e li modificano sulla copia; l'ordine è quello di `to`. Nuovo file di test `tests/unit/game/pack/migrations.test.ts`, con una migrazione di prova che rinomina una chiave della fixture. Non scrivere una migrazione vera: il formato non è ancora cambiato.

---

## Out of Scope

- Dove vivranno le migrazioni vere e come si provano a ogni cambio di formato (Open Question 7 del GDD: la decide il primo cambio di formato)
- Fusione dei pack derivati (GDD 3, ADR-0005 da scrivere)

---

## Files

- `src/game/pack/validate.ts` (opzione `migrations`)
- `src/game/pack/index.ts` (tipo `Migration` esportato)
- `tests/unit/game/pack/migrations.test.ts` (nuovo)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/game/pack/migrations.test.ts` — must exist and pass

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None
