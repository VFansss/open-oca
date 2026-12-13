# ADR-0005: Caricamento dei pack — zip con fflate, limiti, pack derivati fusi sopra la base

## Status
Accepted

## Date
2026-12-13

## Last Verified
2026-12-13 (scritto in autonomia su richiesta dell'utente del 2026-12-13: descrive decisioni già costruite e testate nell'MVP)

## Decision Makers
Utente (limiti accettati nel GDD 3; caricamento da file sospeso il 2026-12-12), Claude (stesura)

## Summary
Un pack arriva come mappa `percorso → byte` (ADR-0002): dalla build per i pack
inclusi, da uno zip per quelli caricati. Lo zip si apre con **fflate 0.8.2**,
sincrono, controllando prima le dimensioni dichiarate e poi quelle reali contro i
limiti di `data/config.json` (`pack_limits`). Un pack **derivato** nomina la sua
base; `loadPack` trova la catena (al massimo 3 livelli), controlla le versioni,
fonde dal pack completo verso l'alto e valida il risultato come un pack normale.
Il record di partita nomina la catena delle basi.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core (dati) |
| **Layer** | `src/game/pack/load.ts`, `merge.ts` (puri); `src/play/zip.ts` (fflate, fuori da `game/`) |
| **Knowledge Risk** | LOW — fflate 0.8.2 (`unzipSync`, `deflateSync`) è stabile da anni; nessuna API del browser |
| **References Consulted** | `design/gdd/pack-loading.md` (regole 2–9), `pack-format.md` (domanda 3), `src/play/zip.ts`, `src/game/pack/load.ts` |
| **Post-Cutoff APIs Used** | Nessuna |
| **Verification Required** | Zip bomb e limiti (`tests/unit/play/zip.test.ts`); fusione e catena (`tests/unit/game/pack/`) |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0002 (validatore e `Problem`); ADR-0003 (confine headless: fflate non è ammesso in `game/`); ADR-0004 (libreria del pack) |
| **Enables** | Pack caricati da file (sospeso) e da link (pack-loading AC-11, Vertical Slice); il codice d'invito online (ADR-0009) riusa fflate |
| **Blocks** | Nessuno |
| **Ordering Note** | Prenotato in `architecture.md` come "Caricamento dei pack e override" |

## Context

### Problem Statement
Il Pilastro 3 vuole pack scritti da altri: servono un contenitore (zip) che si apra
nel browser senza server, difese contro file ostili e un modo di cambiare poco di un
pack esistente senza copiarlo tutto.

### Constraints
- `src/game` resta puro e accetta solo `zod/mini` come pacchetto (ADR-0003).
- Un file ostile non deve riempire la memoria (zip bomb).
- La build è un solo file: la libreria deve essere piccola.

### Requirements
- TR-pack-format-001 (cartella o zip), TR-pack-format-004 (pack derivati e fusione), QQ-01 (libreria zip).

## Decision

1. **fflate 0.8.2** per lo zip, versione esatta in `package.json`, licenza MIT.
   Vive in `src/play/zip.ts`; `game/` riceve solo la mappa dei file.
2. **Due passaggi.** Il primo legge solo le dimensioni dichiarate (nulla si
   decomprime): peso dello zip, numero dei file, peso di ogni file (JSON più
   basso), totale, rapporto di compressione sospetto oltre una soglia. Il secondo
   ricontrolla le dimensioni reali. Il primo limite superato ferma tutto con un
   solo `Problem` (`bad_zip`, `pack_too_big`, `file_too_big`, `too_many_files`,
   `suspicious_compression`). Cartelle, file nascosti e `__MACOSX` sono saltati.
3. **Pack derivati.** `manifest.base = { id, version }`. `loadPack` cerca le basi
   con una funzione data dal chiamante (pacchetti inclusi o caricati in questa
   visita), al massimo `MAX_DERIVED_LEVELS = 3` livelli. I file di dati noti
   (`rules`, `attributes`, `tile_types`, `board`, `events`) si fondono per
   significato (`merge.ts`); ogni altro file si sostituisce per percorso. Il
   risultato passa da `validatePack` come un pack completo.
4. **Il record nomina le basi** (`MatchRecord.pack.bases`), così il replay sa che
   cosa serve e un errore lo dice con le versioni (GDD 3, regola 9).

### Key Interfaces
```ts
openZip(bytes: Uint8Array, limits: PackLimits): ZipResult            // src/play/zip.ts
loadPack(files: PackFiles, opts: LoadOptions): LoadResult             // src/game/pack/load.ts
```

## Alternatives Considered
- **JSZip:** asincrono e più pesante; la validazione è sincrona e la build in un file vuole poco peso.
- **`DecompressionStream` del browser:** non legge il formato zip (solo gzip/deflate), servirebbe un parser a mano.
- **Pack derivati come patch JSON (RFC 6902):** potenti ma illeggibili per chi scrive pack; la fusione per significato è più semplice.

## Consequences

### Positive
- Nessun server; un pack ostile è fermato prima di decomprimere.
- Un pack derivato è piccolo: cambia solo quello che serve.

### Negative
- Lo zip intero sta in memoria (sincrono): il limite `zip_mb` lo tiene piccolo.
- Il caricamento da file è costruito ma nessuna schermata lo offre (sospeso il 2026-12-12).

### Risks
- Un nuovo tipo di file da fondere richiede codice in `merge.ts`.

## GDD Requirements Addressed

| GDD | Requisito | Come |
|---|---|---|
| pack-loading.md | Regole 2–9 | Decisioni 1–4 |
| pack-format.md | Domanda 3 (libreria zip) | Decisione 1 |

## Performance Implications
Validazione di openoca sotto i 100 ms (test in `bundled-pack.test.ts`); lo zip apre in pochi ms per pack da pochi MB.

## Migration Plan
Nessuna: descrive il codice esistente.

## Validation Criteria
`tests/unit/play/zip.test.ts`, `tests/unit/game/pack/` (load, merge), `tests/unit/play/bundled-pack.test.ts`.

## Related Decisions
ADR-0002, ADR-0003, ADR-0004, ADR-0009.
