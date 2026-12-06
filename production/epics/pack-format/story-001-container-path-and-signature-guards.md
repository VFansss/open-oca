# Story 001: Test dei controlli sul contenitore, percorsi e firme dei file

> **Epic**: Formato dei pack e validazione
> **Status**: Complete
> **Layer**: Foundation
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: 2026-12-05
> **Last Updated**: 2026-12-06

## Context

**GDD**: `design/gdd/pack-format.md` (regola 1, contenitore)
**Requirement**: `TR-pack-format-001`
*(Requirement text lives in `docs/architecture/tr-registry.yaml` — read fresh at review time)*

**ADR Governing Implementation**: ADR-0002: Validatore dei pack
**ADR Decision Summary**: i percorsi si rifiutano se contengono `..`, backslash, NUL, nomi non NFC o due nomi uguali a meno delle maiuscole; le firme dei file si controllano sui byte (PNG con `IHDR`, GLB, WOFF2).
**ADR Version**: 2026-12-05

**Engine**: Web — Vite 8.3.4, TypeScript 7.0.2 | **Risk**: MEDIUM
**Engine Notes**: nessuna API nuova. `checkContainer` esiste già in `src/game/pack/container.ts`; la storia aggiunge i test che ADR-0002 elenca e che oggi non ci sono (`container.test.ts` copre AC-02, AC-03, AC-04 e il conflitto di maiuscole).

**Control Manifest Rules (this layer)**:
- Required: i percorsi sono rifiutati se contengono `..`, backslash, NUL, nomi non NFC o due nomi uguali a meno delle maiuscole
- Required: le firme dei file si controllano sui byte: PNG (8 byte + `IHDR`), GLB (`glTF`, versione 2, lunghezza dichiarata uguale alla reale, nessun `uri` in `buffers` e `images`, nemmeno `data:`), WOFF2 (`wOF2`)
- Forbidden: `JSON.parse` su un file di pack; cercare un id del pack in un oggetto semplice

---

## Acceptance Criteria

*From GDD `design/gdd/pack-format.md` (AC-02, AC-03) and ADR-0002, scoped to this story:*

- [ ] Un percorso con backslash, con un carattere NUL, con un nome non NFC (`é` scomposta) e uno con `..` danno ciascuno un errore `bad_path` che riporta quel percorso come `file`; il pack non è valido
- [ ] Un `.png` con la firma giusta ma senza `IHDR` subito dopo, un `.woff2` che non inizia con `wOF2` e un `.glb` con versione diversa da 2 o con lunghezza dichiarata diversa dalla reale danno `bad_signature`
- [ ] Un `.glb` con un `uri` in `buffers` o in `images`, anche `data:`, dà `glb_external_uri`; un `.glb` valido (tutto nel chunk binario) non dà problemi

---

## Implementation Notes

*Derived from ADR-0002 Implementation Guidelines:*

Estendi `tests/unit/game/pack/container.test.ts`. Costruisci i byte dei file di prova nel test con una piccola funzione (un `.glb` minimo: intestazione di 12 byte, chunk `JSON` con `{"asset":{"version":"2.0"}}`, lunghezza totale scritta nell'intestazione). Per ogni caso cambia una cosa sola rispetto a un file valido, così il test rompe solo per quella. Se un caso passa senza errore, il codice ha un buco: correggilo in `container.ts` e annotalo nella storia (è il punto della storia). Nessun mock: i dati arrivano come `ReadonlyMap<string, Uint8Array>`.

---

## Out of Scope

- Story 002: tetto dei problemi, troncamento dei testi, `internal_error`
- Apertura degli zip e limiti di dimensione (GDD 3, ADR-0005 da scrivere)

---

## Files

- `tests/unit/game/pack/container.test.ts` (test nuovi)
- `src/game/pack/container.ts` (solo se un test trova un buco)

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/game/pack/container.test.ts` — must exist and pass

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None
