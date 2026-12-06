# Story 006: Misura del tempo di validazione di un pack completo

> **Epic**: Formato dei pack e validazione
> **Status**: In Progress
> **Layer**: Foundation
> **Type**: Integration
> **Estimate**: S
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (AC-28)
**Requirement**: `TR-pack-format-009`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: la validazione di un pack completo sta sotto i 100 ms su telefono (Pilastro 1: l'ingresso da link non rallenta); la misura va dai file già aperti alla lista dei problemi, controlli sui colori e firme comprese, decompressione esclusa.
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: MEDIUM
**Engine Notes**: nessuna API nuova. Il tempo non entra in `src/game/` (`performance` è vietata): la misura sta fuori, in uno script o in una pagina di prova. Un test unitario non asserisce tempi (determinismo): l'evidenza è un file di misura.

**Control Manifest Rules (this layer)**:
- Guardrail: validazione di un pack completo sotto i 100 ms su telefono, zip escluso (AC-28)
- Forbidden: `performance`, `Date`, `setTimeout` in `src/game/`
- Required: test unitari deterministici, senza asserzioni sul tempo

---

## Acceptance Criteria

*From GDD `design/gdd/pack-format.md` (AC-28), scoped to this story:*

- [ ] Uno script in `tools/qa/` carica il pack openoca completo (`assets/openoca/packs/openoca/`), lo valida 50 volte e scrive mediana e massimo in millisecondi, con la data e la versione del gioco
- [ ] La misura su Node è nel file `production/qa/evidence/pack-validation-time-[data].md`, con il tempo del primo avvio (a freddo) e quello della mediana separati
- [ ] La misura sul OnePlus Nord 2 (stessa procedura, aperta dalla build in un file) è nello stesso file con il sì o no a "meno di 100 ms"; se manca il telefono, il file lo dice e il criterio resta aperto (NOT ASSESSED), mai dichiarato superato

---

## Implementation Notes

*Derived from ADR-0002 Performance Implications:*

Lo script prende i file del pack dal disco (è fuori da `src/game/`, quindi può usare `node:fs`), costruisce la `ReadonlyMap`, e misura con `performance.now()` dentro lo script. Per il telefono, un `?bench=1` nella pagina sarebbe un'API in più nel gioco: non farlo; apri `dist-single/index.html` dal telefono con la console remota e lancia la stessa funzione dal hook di pagina solo se esiste già un modo. Se non c'è, annota la misura come da fare e non aggiungere codice di gioco per farla.

---

## Out of Scope

- Ottimizzare il validatore (solo se la misura supera i 100 ms: nuova storia)
- Decompressione dello zip (GDD 3)

---

## Files

- `tools/qa/validate-time.mjs` (nuovo)
- `production/qa/evidence/pack-validation-time-[data].md` (nuovo)

---

## QA Test Cases

**Verifica manuale:**

- **AC-3**: la validazione sul telefono sta sotto i 100 ms
  - Setup: `npm run build:single`, aprire `dist-single/index.html` sul OnePlus Nord 2 con la console remota
  - Verify: tempo mediano di 50 validazioni del pack openoca completo
  - Pass condition: mediana e massimo sotto i 100 ms; altrimenti il file lo scrive e si apre una storia di ottimizzazione

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: `production/qa/evidence/pack-validation-time-[data].md` (playtest/misura documentata)

**Status**: [x] `production/qa/evidence/pack-validation-time-2026-12-06.md` (Node fatto; Nord 2 NOT ASSESSED: la storia resta aperta fino alla misura sul telefono)

---

## Dependencies

- Depends on: None
- Unlocks: None
