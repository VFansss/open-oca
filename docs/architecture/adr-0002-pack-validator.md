# ADR-0002: Validatore dei pack — parser rigoroso, schemi Zod mini, controlli a stadi

## Status
Accepted

## Date
2026-12-05

## Last Verified
2026-12-12 (regola dei testi nella presentazione rivista: `html` di `src/ui/safe-html.ts`)

## Decision Makers
Utente (scelta di Zod), Claude (stesura e prova tecnica)

## Summary
I pack (GDD 2) arrivano anche da link e zip: sono dati ostili e il validatore è
il confine di sicurezza tra loro e il motore. Decisione: un parser JSON
rigoroso scritto da noi, schemi di forma con **Zod 4 (`zod/mini`, senza JIT)**,
controlli incrociati e di significato nostri, a stadi come la tabella degli
stati del GDD 2, con la lista completa dei problemi e un pack tipizzato,
congelato e con il suo hash.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core |
| **Layer** | Foundation |
| **Knowledge Risk** | MEDIUM — Zod 4.6.7 (2026-10-12) è successivo al limite di conoscenza; i fatti usati qui sono verificati con una prova e con la lettura dei sorgenti (`v4/mini/external.js`, `v4/core/schemas.js`) |
| **References Consulted** | `docs/engine-reference/web/VERSION.md`, `breaking-changes.md`, `deprecated-apis.md`; registro npm (`zod`, `ajv`) letto il 2026-12-05; sorgenti di `zod@4.6.7` (`v4/core/schemas.js`, `v4/core/util.js`) |
| **Post-Cutoff APIs Used** | `zod/mini` 4.6.7: `strictObject`, `discriminatedUnion`, `int`, `config({ jitless: true })`, `toJSONSchema` (solo in build) |
| **Verification Required** | Nessuna chiamata a `new Function` con `jitless`; stessi problemi in Node e nei tre browser di Playwright; peso di `zod/mini` nel bundle ≤ 10 kB gzip |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (codice sincrono senza API vietate in `src/game/`; `pack.hash` FNV-1a 64 sui byte dei file in ordine di percorso, testi NFC e LF) |
| **Enables** | ADR del caricamento pack (GDD 3: zip, rete, fusione dei derivati) |
| **Blocks** | Epic "formato dei pack e validatore" della 0.1.0 |
| **Ordering Note** | Accettare ADR-0001 prima o insieme |

## Context

### Problem Statement
Il GDD 2 definisce il formato dei pack e chiede un validatore che non si fermi
al primo errore, dia ogni problema con file e percorso, rifiuti chiavi
sconosciute, chiavi doppie e `__proto__`, controlli firme dei file, SVG senza
script e colori dell'art bible, e consegni al regista un pack di sola lettura.
Il prototipo ha un `validatePack` su un formato vecchio e non supportato
(GDD 2, regola 12).

### Constraints
- Il validatore gira nel browser e in Node (test, futuri strumenti), in modo
  sincrono, con le stesse regole di `src/game/` (ADR-0001).
- Un pack non contiene mai script (decisione utente) e i testi non sono mai
  HTML (GDD 2, regola 3).
- Budget: `pack_validation_budget_ms` = 100 ms per pack (registro, GDD 2).
- Peso: il gioco deve restare leggero su telefono (Pilastro 4).

### Requirements
- Lista completa dei problemi `{ severity, file, path, code, message }`
  (GDD 2, regola 10), anche se sono centinaia.
- Stadi: contenitore → lettura → migrazione → struttura → (fusione, GDD 3) →
  riferimenti e significato → valido (GDD 2, States and Transitions).
- Schemi di `rules.triggers` (GDD 10) e `attributes.json` (GDD 4).
- Uno schema esportabile per l'autocompletamento nell'editor di chi crea pack
  (Pilastro 5).

## Decision

1. **Ingresso:** il validatore riceve i file già aperti come
   `ReadonlyMap<percorso, Uint8Array>`. Aprire uno zip, scaricare e fondere i
   derivati non sono compiti suoi (GDD 3, ADR futuro).
2. **Parser JSON rigoroso nostro:** UTF-8 stretto (BOM iniziale tollerato e
   tolto), rifiuta chiavi doppie e `__proto__` / `constructor` /
   `prototype` **dopo** aver risolto gli escape Unicode, crea oggetti senza
   prototipo, ricorda la posizione di ogni valore per i messaggi. Numeri:
   solo finiti, niente `-0`, interi entro ±(2^53 − 1); i decimali passano il
   parser e lo schema li ammette solo dove servono (per esempio `chance`).
   Limiti: profondità 64, lunghezza delle stringhe, elementi per lista e
   chiavi per oggetto (valori nel GDD 3).
3. **Schemi di forma con Zod 4, variante `zod/mini`**, versione fissata
   esattamente (`4.6.7`), con `z.config({ jitless: true })` eseguito una volta
   prima di ogni schema. Gli oggetti sono `strictObject` (chiave sconosciuta =
   errore). Da questi schemi nascono anche i tipi TypeScript del pack.
4. **Controlli incrociati e di significato nostri** (riferimenti tra file,
   effetti, regole di innesco, colori dell'art bible, firme dei file), dopo lo
   schema, sullo stesso elenco di problemi.
5. **Problemi con codici nostri:** ogni problema di Zod si traduce in un
   `code` del gioco (`unknown_key`, `missing_key`, `wrong_type`,
   `out_of_range`, …) con i suoi parametri; il `message` si costruisce da
   `code` e parametri nella lingua del giocatore (GDD 5). Nessun testo d'errore
   di Zod arriva a schermo.
6. **Uscita:** un pack tipizzato e **congelato in profondità**, con il suo
   `hash` (ADR-0001: FNV-1a 64 sui byte dei file in ordine di percorso, testi
   normalizzati NFC e LF), oppure la lista degli errori. Zod restituisce
   oggetti normali, con prototipo: **ogni mappa indicizzata da un id del pack
   (gruppi, tipi, caselle, attributi) si ricostruisce come `Map`** dopo lo
   schema, così un id come `"constructor"` non trova mai una funzione. Gli avvisi accompagnano
   anche un pack valido.
7. **Schema per l'editor:** uno script di build (`tools/`) esporta con
   `toJSONSchema` (esportato anche da `zod/mini`) lo schema di ogni file in
   `assets/openoca/schema/`; con gli import per nome non entra nel bundle del
   gioco.
8. **SVG senza DOM:** `src/game/` non ha `DOMParser` (ADR-0001), quindi gli
   SVG passano da un **tokenizzatore XML nostro**, minimo e rigoroso, che
   gestisce commenti, CDATA, entità, spazi dei nomi e maiuscole, e applica
   l'allowlist.

### Architecture Diagram

```
 GDD 3 (zip, rete, cartella)            src/game/pack/
 ─────────────────────────┐   ┌──────────────────────────────────────────────┐
 ReadonlyMap<path, bytes> ├──►│ 1 contenitore: percorsi, estensioni, firme,  │
                          │   │   SVG (allowlist), GLB (niente URI esterni)  │
                          │   │ 2 lettura: parser JSON rigoroso              │
                          │   │ 3 migrazione: game_version → formato attuale │
                          │   │ 4 struttura: schemi zod/mini (strict)        │
                          │   │ 5 riferimenti e significato, colori          │
                          │   └───────────────┬──────────────────────────────┘
                          │                   ▼
                          │      { ok, pack (congelato), hash, problems }
                          │                   │
                          └──► schermata d'errore (GDD 22)   regista (ADR-0001)
```

### Key Interfaces

```ts
type PackFiles = ReadonlyMap<string, Uint8Array>;

interface Problem {
  severity: 'error' | 'warning';
  file: string;                    // "board.json"
  path: string;                    // "tiles.31.effects[0].to"
  code: ProblemCode;               // codice stabile del gioco
  params: Readonly<Record<string, string | number>>;
  message: string;                 // da code + params, nella lingua richiesta
}

type ValidationResult =
  | { ok: true; pack: Pack; hash: string; problems: readonly Problem[] }  // solo avvisi
  | { ok: false; problems: readonly Problem[] };

/** Sincrono, puro, mai un'eccezione verso l'esterno per un pack sbagliato. */
function validatePack(files: PackFiles, opts: { gameVersion: string; language: string }): ValidationResult;
```

### Implementation Guidelines

- Il validatore **must** vivere in `src/game/pack/` e rispettare le regole di
  ADR-0001 (sincrono, niente DOM, niente API vietate).
- I JSON **must** passare dal parser rigoroso; **must never** usare
  `JSON.parse` su un file di pack.
- `z.config({ jitless: true })` **must** stare in un modulo proprio che il
  modulo degli schemi importa per primo (l'ordine degli import ESM è il punto
  fragile); un test lo verifica contando le chiamate a `Function`.
- Il traduttore dei problemi **must** appiattire gli `invalid_union` (i
  sotto-problemi stanno in `errors[]`).
- Il codice **must never** cercare un id del pack in un oggetto semplice: si
  usa una `Map` o `Object.hasOwn`.
- I percorsi **must** essere rifiutati se contengono `..`, backslash, NUL, nomi
  non NFC o due nomi uguali a meno delle maiuscole.
- I problemi **must** avere un tetto (1 000) con un ultimo problema
  `too_many_problems`; le stringhe del pack copiate nei `params` **must**
  essere troncate (80 caratteri).
- Zod **must** entrare con `npm ci --ignore-scripts` e lockfile committato.
- Ogni oggetto dello schema **must** essere `strictObject`.
- Le firme dei file **must** essere controllate sui byte: PNG (8 byte di
  firma, poi `IHDR`), GLB (`glTF`, versione 2, lunghezza dichiarata = reale,
  e nel chunk JSON nessun `uri` in `buffers` e `images`, nemmeno `data:`:
  tutto sta nel chunk binario), WOFF2
  (`wOF2`).
- Gli SVG **must** passare da un'**allowlist** di elementi e attributi (non da
  un elenco di cose vietate): fuori lista = errore. Niente `<script>`,
  `<foreignObject>`, attributi `on*`, `href` verso l'esterno, `<!DOCTYPE>` o
  entità.
- Un'eccezione interna **must** diventare un problema `internal_error` sul
  file corrente; il validatore **must never** propagare un'eccezione.
- Il pack valido **must** essere congelato in profondità prima di uscire.
- I testi dei pack **must never** diventare markup. La presentazione **must**
  scriverli con `textContent`, oppure dentro il tag `html` di
  `src/ui/safe-html.ts`, che rende testo ogni valore non costruito a sua volta
  con `html` (revisione 2026-12-12, decisione dell'utente: "teniamo la strada
  safe"). `setHtml` di quel file è l'unica scrittura di `innerHTML` in `src/`;
  `innerHTML`, `outerHTML`, `insertAdjacentHTML` e `document.write` altrove
  sono vietati (`tests/unit/architecture/html-sinks.test.ts`). Prima della
  revisione l'HUD usava `innerHTML` con un `esc()` a mano, e due nomi di
  giocatore erano sfuggiti (`production/qa/bugs.md`, BUG-002).
- Ogni migrazione **must** essere una funzione pura legata alla versione del
  gioco che ha cambiato il formato, applicata in catena.
- `TextDecoder` (UTF-8 con `fatal: true`) e `TextEncoder` sono le uniche API
  di piattaforma ammesse in `src/game/`, dichiarate in un solo file di tipi,
  `src/game/platform.d.ts` (ADR-0003).

## Alternatives Considered

### Alternative 1: Tutto nostro, senza librerie
- **Description**: schema dichiarativo scritto in TypeScript.
- **Pros**: zero dipendenze, controllo completo.
- **Cons**: più codice da scrivere e mantenere; lo schema per l'editor andrebbe
  scritto a parte.
- **Rejection Reason**: Zod dà tipi, schema per l'editor e raccolta dei
  problemi a ~7,5 kB; resta il ripiego se Zod smette di soddisfare i criteri.

### Alternative 2: JSON Schema + Ajv 8.20
- **Description**: schema JSON standard validato da Ajv.
- **Pros**: standard aperto, autocompletamento nell'editor.
- **Cons**: Ajv genera codice con `new Function` (CSP) o richiede una
  precompilazione in build; messaggi poco umani; tipi da ricavare a parte;
  libreria pesante.
- **Rejection Reason**: Zod 4 dà lo stesso schema per l'editor con
  `toJSONSchema`, a costo minore.

### Alternative 3: Zod classico (`zod` / `zod/v4`)
- **Description**: la stessa libreria con l'API a metodi.
- **Pros**: API più comoda.
- **Cons**: ~22 kB gzip (93 kB importando dalla radice del pacchetto) contro
  ~7,5 kB di `zod/mini`.
- **Rejection Reason**: Pilastro 4, leggero ovunque.

## Consequences

### Positive
- Un solo schema dà validazione, tipi del pack e autocompletamento per i
  modder.
- Ogni problema ha un codice stabile: la schermata d'errore (GDD 22) e le
  traduzioni (GDD 5) non dipendono dai testi della libreria.
- Il confine di sicurezza è in un solo modulo, testabile senza browser.

### Negative
- Una dipendenza esterna che si aggiorna spesso: va fissata e aggiornata solo
  con i test verdi.
- Due mondi da tenere allineati: i problemi di Zod e i nostri codici.
- `zod/mini` ha un'API funzionale meno comoda di quella classica.

## Risks
- **Un aggiornamento di Zod cambia percorsi o codici dei problemi**:
  mitigazione — versione esatta, test sui problemi attesi per una serie di
  pack sbagliati.
- **Un SVG o un GLB ostile passa i controlli**: mitigazione — allowlist,
  nessun riferimento esterno, test con file malevoli noti; il rendering non
  carica mai risorse esterne.
- **Un JSON enorme o profondissimo blocca il telefono**: mitigazione — limiti
  di profondità e lunghezza nel parser; limiti di dimensione dei file nel
  GDD 3.
- **Stack overflow su strutture annidate**: mitigazione — parser iterativo o
  limite di profondità controllato prima della ricorsione.
- **Il validatore sincrono blocca il thread principale con un pack grande**:
  mitigazione — budget di 100 ms; se non basta, il caricatore (GDD 3) lo
  esegue in un Worker, senza cambiare il validatore.
- **Inferenza dei tipi di `zod/mini` con TypeScript 7** non provata:
  mitigazione — un controllo `tsc` sui tipi ricavati dagli schemi veri nella
  prima storia.

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|------------|-------------|--------------------------|
| pack-format.md | Regola 1: percorsi, estensioni, firme, SVG senza script | Stadio 1 su byte, allowlist SVG, GLB senza URI esterni |
| pack-format.md | Regola 3: chiavi sconosciute, `__proto__`, testi mai HTML | Parser rigoroso, `strictObject`, regola `textContent` |
| pack-format.md | Regola 10: lista completa con `{ severity, file, path, code, message }` | `Problem`, raccolta senza fermarsi |
| pack-format.md | Regole 2 e 12: semver, migrazioni, formato vecchio rifiutato | Stadio 3, migrazioni pure in catena |
| pack-format.md | Regola 11: sola lettura, `id` e `version` registrati | Pack congelato, `hash` per il record (ADR-0001) |
| pack-format.md | Formulas D1–D6 (colori) | Controlli di significato, stadio 5 |
| pack-format.md | Edge Case: chiavi doppie | Parser rigoroso |
| attributes.md | Schema degli attributi, `position` riservato | Schema Zod + controllo di significato |
| event-triggers.md | Schema di `rules.triggers`, errori e avvisi del validatore | Schema Zod + controlli di significato |
| director.md | Pack valido in sola lettura | Uscita congelata |

## Performance Implications
- **CPU**: 2 000 validazioni di uno schema di prova in 47 ms in Node 26
  (prova del 2026-12-05); un pack completo deve stare nei 100 ms su telefono.
- **Memory**: il pack aperto più gli oggetti letti; nessuna copia dopo il
  congelamento.
- **Load Time**: +~7,5 kB gzip di `zod/mini`.
- **Network**: nessuno.

## Migration Plan
Sostituire il formato vecchio di `src/game/pack/` (spostato da `src/game/pack.ts`, ADR-0003) con il nuovo:
parser, schemi, stadi, codici dei problemi; riscrivere `pack_classic.json` nel
formato nuovo come cartella `assets/openoca/packs/openoca/` con
`game_version: "0.1.0"`. I test di `tests/unit/game/pack/pack.test.ts` diventano
una serie di pack sbagliati con i problemi attesi.

## Validation Criteria
- Con `jitless: true` nessuna chiamata a `new Function` (test).
- Un pack con 20 errori diversi in 5 file dà 20 problemi, con `file` e
  `path` giusti, in Node e nei tre browser.
- Un JSON con chiave doppia, `__proto__`, profondità 65 o UTF-8 non valido dà
  l'errore atteso senza eccezioni.
- SVG con `<script>`, `onload`, `<foreignObject>` o `href` esterno; GLB con
  `uri` esterno; PNG con firma sbagliata: tutti rifiutati.
- Il pack openoca si valida in meno di 100 ms in Chromium con CPU rallentata
  ×4.
- `zod/mini` nel bundle di produzione ≤ 10 kB gzip.
- Nessuna scrittura di markup in `src/` fuori da `src/ui/safe-html.ts`
  (`html-sinks.test.ts`); un nome di giocatore `<b>ciao</b>` si legge come testo
  nella timeline, nella card e nella lista (e2e).

## Related
- ADR-0001 (dipendenza)
- `design/gdd/pack-format.md`, `design/gdd/attributes.md`,
  `design/gdd/event-triggers.md`, `design/gdd/director.md`
