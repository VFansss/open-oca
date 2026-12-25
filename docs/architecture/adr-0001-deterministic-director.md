# ADR-0001: Regista headless, azioni come fonte di verità e log sigillato

## Status
Accepted

## Date
2026-12-05

## Last Verified
2026-12-05

## Decision Makers
Utente (direzione e decisione sul checksum), Claude (stesura)

## Summary
Il regista (GDD 1) deve essere deterministico, senza grafica e ricostruibile
per replay, riconnessione, rete e futuri ghost. Decisione: la fonte di verità è
il **record di partita** (pack, configurazione, seed, azioni accettate); il
regista è una macchina TypeScript pura che da quel record produce sempre lo
stesso log, e ogni voce del log porta un **hash a catena** che lo sigilla.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core |
| **Layer** | Foundation |
| **Knowledge Risk** | LOW — TypeScript puro, nessuna API del browser o di three.js |
| **References Consulted** | `docs/engine-reference/web/VERSION.md`, `breaking-changes.md`, `deprecated-apis.md` (nessun modulo `core.md`: NOT SOURCEABLE, non necessario) |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | Stesso record → stesso log e stesso hash finale in Chromium, Firefox e WebKit (Playwright) e in Node (Vitest) |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | None |
| **Enables** | ADR del validatore dei pack (hash del pack); futuri ADR di rete (GDD 6) e ghost |
| **Blocks** | Epic del regista 0.1.0 (pila, inserimenti, regole di innesco) |
| **Ordering Note** | Da accettare prima delle storie del regista |

## Context

### Problem Statement
Il GDD 1 (regola 17) chiede che stesso pack, configurazione, seed e azioni
diano lo stesso log, voce per voce, e che lo stato si ricostruisca rigiocando le
azioni. Su questo poggiano replay, riconnessione (GDD 6), timeline e una
modalità futura: il **ghost**, una partita in singolo caricata altrove per
sfidare altri giocatori offline. Il prototipo è già quasi deterministico
(`src/game/director/`, `src/game/rng/`), ma non ha un record esportabile né
un modo per verificare che un log non sia stato alterato.

### Constraints
- Il regista gira identico nel browser, in Node (test, futuro server) e su
  telefono; nessun DOM, nessun orologio, nessuna rete (GDD 1, regola 1).
- Il regista è sincrono: le azioni arrivano una alla volta e la risposta è
  immediata.
- Un pack è dato non fidato e non contiene script (GDD 2).

### Requirements
- Determinismo voce per voce (GDD 1, regola 17; GDD 10, regola 6 e T1).
- Log numerato, voci immutabili `{ matchId, seq, round, loopId, type, … }`
  (GDD 1, regola 16).
- Azioni non valide rifiutate e mai registrate (GDD 1, regola 10).
- Il tempo arriva da fuori come azione `timeout` (GDD 1, regola 11).
- Un record di partita esportabile e verificabile (ghost, decisione utente
  2026-12-05).
- Rigiocare una partita intera in ≤ 100 ms su un telefono medio.

## Decision

1. **Il record di partita è la fonte di verità.** Il log e lo stato sono
   derivati: si ottengono rigiocando il record.
2. **Il regista è una macchina pura e sincrona**, con stato interno mutabile
   ma incapsulato, che riceve un'azione e restituisce le nuove voci di log.
3. **Il caso viene solo dal seed** (mulberry32, `rng_algorithm` nel registro),
   in un unico flusso consumato in ordine fisso.
4. **Ogni voce del log porta un hash a catena** che sigilla tutto ciò che la
   precede. Il checksum **non** è usato come seed (decisione utente
   2026-12-05): una scelta diversa non deve cambiare i dadi futuri di chi
   gioca la stessa mappa con lo stesso seed.

### Architecture Diagram

```
 lobby (GDD 31) ──► MatchConfig ─┐
 pack valido (GDD 2/3) ─► PackRef ┼─► MatchRecord ──replay()──► Director ──► Log (h0…hN)
 seed ───────────────────────────┘        ▲                       │  ▲
                                          │                       │  │ act(action)
 umano / IA / rete / orologio ─► Action ──┴── se accettata ───────┘  │
                                                                     │
 timeline, HUD, audio, rendering ◄──────── leggono Log e State ──────┘
```

### Key Interfaces

```ts
/** Ciò che basta per rigiocare una partita ovunque (ghost, replay, riconnessione). */
interface MatchRecord {
  format: 1;
  gameVersion: string;                  // semver del gioco (GDD 2)
  pack: { id: string; version: string; hash: string };
  config: MatchConfig;                  // posti, controllori, ora, tema, matchId (GDD 31)
  seed: number;                         // intero a 32 bit
  actions: RecordedAction[];            // solo quelle accettate, in ordine
}

interface RecordedAction { atSeq: number; author: string; action: Action }

type Action =
  | { type: 'roll' } | { type: 'choose'; option: number }
  | { type: 'ack' } | { type: 'timeout' } | Command;

interface LogEntry {
  matchId: string; seq: number; round: number; loopId: number | null;
  type: string;                         // più i campi del tipo
  h: string;                            // hash a catena, 16 cifre esadecimali
}

interface Director {
  start(): readonly LogEntry[];
  act(action: Action, author: string):
    { accepted: true; entries: readonly LogEntry[] } | { accepted: false; reason: string };
  readonly state: DirectorView;         // sola lettura: fase, coda, giocatori, attributi
  readonly expecting: Expectation | null; // chi deve agire e con quale azione
}

/** Rigioca un record; fallisce se un'azione registrata viene rifiutata. */
function replay(pack: Pack, record: MatchRecord): { log: LogEntry[]; director: Director };

/** Controlla un log ricevuto contro il suo record. */
function verify(pack: Pack, record: MatchRecord, log: readonly LogEntry[]):
  { ok: true } | { ok: false; firstBadSeq: number };
```

**Hash a catena** (FNV-1a a 64 bit, sincrono, in TypeScript con due
interi a 32 bit):

- `h(−1) = fnv64(canonical({ seed, pack.hash, config }))`
- `h(N)  = fnv64(h(N−1) + canonical(voce N senza h))`
- `canonical` = serializzatore scritto a mano (non `JSON.stringify` con
  replacer): chiavi in ordine alfabetico, senza spazi; ammette solo interi
  sicuri (|n| ≤ 2^53 − 1), stringhe, booleani, `null`, liste e oggetti, e
  **rifiuta** non interi, `NaN`, `Infinity` e `-0`.
- `fnv64` lavora sui **byte UTF-8** della stringa (`TextEncoder`), non sulle
  unità UTF-16; si calcola con due metà a 32 bit e `Math.imul` (niente
  `BigInt` sul percorso caldo).
- `pack.hash` = `fnv64` di tutti i file del pack in ordine di percorso
  (percorso + byte): i file di testo (JSON, SVG) normalizzati in NFC con fine
  riga LF (stesso hash tra Windows e Linux), i binari come byte grezzi. Non si
  ricanonicalizza il JSON: i pack contengono decimali (`chance`), che la forma
  canonica del log non ammette (correzione 2026-12-05, ADR-0002).
  **Eccezione: l'audio** (`.mp3`, `.ogg`, GDD 23; aggiunta 2026-12-07) entra
  con il percorso e la sola lunghezza (`audio:<byte>`), non con i byte: la
  musica non cambia mai una partita, e leggere 9 MB di tracce a ogni
  validazione costerebbe il budget di caricamento (GDD 27).
- `seed` è un intero senza segno a 32 bit: all'ingresso si applica `>>> 0`.

### Implementation Guidelines

- Il codice in `src/game/` **must never** importare DOM, three.js o moduli di
  `src/world`, `src/ui`, `src/play`, `src/utils`, né usare `Math.random`,
  `Date`, `performance`, `setTimeout`, `console`, `crypto.subtle` o qualunque
  API asincrona (ADR-0003 fa rispettare l'elenco).
- Ogni numero casuale **must** venire dall'`Rng` iniettato e creato da
  `MatchRecord.seed`; l'ordine di consumo è parte del contratto (GDD 10, T1).
- Il regista **must** iterare solo su liste nell'ordine dichiarato (posti,
  regole, effetti); **must never** dipendere dall'ordine di iterazione di un
  oggetto letto da un pack.
- Un'azione rifiutata **must never** cambiare lo stato, consumare numeri
  casuali o scrivere nel log.
- Le voci del log **must** essere congelate dopo l'emissione; nessuno le
  modifica.
- I valori nel log **must** essere interi (attributi, posizioni, dadi); un
  float del generatore non entra mai nel log.
- Le azioni dell'IA **must** passare da `act()` come quelle di un umano e
  finire nel record; il replay non riesegue l'IA.
- La presentazione (timeline, HUD, rendering, audio) **must** leggere solo
  log e `state`; **must never** scrivere nel regista.
- Il float del generatore **must** servire solo dentro `floor(r × n)` o un
  confronto `r < chance`; mai in un calcolo che finisce nel log.
- Ogni ordinamento **must** avere un comparatore totale con spareggio per
  posto (o per indice dichiarato).
- `src/game/` **must** compilare con `tsconfig.headless.json` (ADR-0003), con
  `lib: ["ES2023"]` e `types: []`, così il DOM, `performance`, `setTimeout`,
  `console` e `TextEncoder` non esistono per i tipi (`TextEncoder` e
  `TextDecoder` si dichiarano in `src/game/platform.d.ts`). **`Date` e
  `Math.random` invece compilano** (verificato con `tsc` 7.0.2, 2026-12-05):
  per questo un test Vitest d'architettura cerca le API vietate nei sorgenti
  di `src/game/` (typescript-eslint non gira su TypeScript 7,
  `breaking-changes.md`).

## Alternatives Considered

### Alternative 1: Istantanee dello stato
- **Description**: serializzare lo stato intero (compreso lo stato del
  generatore) a intervalli; riconnettersi ricevendo l'istantanea.
- **Pros**: riconnessione in tempo costante; nessun replay lungo.
- **Cons**: un secondo formato da tenere allineato a ogni cambio dello stato;
  non dimostra come si è arrivati lì; un'istantanea alterata non si scopre.
- **Rejection Reason**: non serve come base. Si può aggiungere dopo come
  ottimizzazione sopra il record, se il replay supera il budget.

### Alternative 2: Riduttore puro immutabile
- **Description**: `(stato, azione) → (nuovo stato, voci)` con oggetti
  immutabili.
- **Pros**: determinismo evidente; annulla e confronti facili.
- **Cons**: copie a ogni azione e più lavoro per il garbage collector su
  telefono; riscrittura completa di un prototipo che funziona.
- **Rejection Reason**: lo stesso determinismo si ottiene con stato mutabile
  incapsulato e test di replay.

### Alternative 3: Checksum come seed
- **Description**: il numero casuale dell'evento N nasce da `h(N−1)`.
- **Pros**: un solo valore da trasmettere.
- **Cons**: una scelta diversa cambia tutti i dadi successivi; due giocatori
  sulla stessa mappa e lo stesso seed non affrontano la stessa sorte; il ghost
  perde senso.
- **Rejection Reason**: decisione dell'utente, 2026-12-05.

## Consequences

### Positive
- Replay, riconnessione, ghost e test usano lo stesso meccanismo.
- Un ghost o un log ricevuto si verifica rigiocandolo: la prima voce alterata
  si trova per `seq`.
- I test di regressione sono semplici: un record fisso e il suo hash finale.

### Negative
- Ogni cambio di regole del motore cambia i log: un record vale solo con la
  sua `gameVersion` (migrazione o rifiuto, come per i pack, GDD 2).
- L'hash è un sigillo di integrità, non una firma: chi rigioca può
  ricalcolarlo. Contro chi bara serve un'autorità (GDD 6).
- Il replay cresce con la partita; se supera il budget servono istantanee.

## Risks
- **Differenze tra motori JS** (float, ordinamenti): mitigazione — solo interi
  nel log, `Math.imul` nel generatore, test dello stesso record in Node e nei
  tre browser.
- **Un modulo che usa `Math.random` per sbaglio**: mitigazione — il compilatore
  da solo non lo blocca; serve il test d'architettura sulle API vietate
  (ADR-0003, vedi Implementation Guidelines).
- **Ordine delle chiavi di un oggetto** (le chiavi numeriche vanno in ordine
  numerico, le altre in ordine di inserimento; oggi `game/board/` usa
  `Object.entries`): mitigazione — il regista lavora su liste, e il pack è
  canonicalizzato prima dell'hash.
- **Costo del congelamento**: `Object.freeze` per voce è economico; niente
  `structuredClone` sul percorso caldo.
- **Copertura dei browser**: Playwright prova i suoi Chromium, Firefox e
  WebKit, non le build di Safari e Chrome rilasciate; accettato.
- **Node**: Vitest 5 richiede Node `^22.12 || ^24 || >=26`.
- **Collisioni di FNV-1a 64**: trascurabili per l'integrità tra amici; se il
  ghost diventa competitivo si passa a un hash crittografico con un nuovo
  `format`.

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|------------|-------------|--------------------------|
| director.md | Regola 1: nessun orologio, DOM o rete | Regista TypeScript puro e sincrono, API vietate elencate |
| director.md | Regole 10–11: azioni con autore, rifiutate senza traccia, `timeout` da fuori | `act()` con esito; solo le accettate entrano nel record |
| director.md | Regole 16–17: log numerato immutabile, determinismo, ricostruzione | Record come fonte di verità, `replay()`, voci congelate |
| director.md | D1: mulberry32 con seed | Unico `Rng` creato dal seed del record |
| event-triggers.md | Regola 6 e T1: consumo del caso in ordine fisso | L'ordine di consumo è parte del contratto |
| attributes.md | Regola 6: ogni cambio è una voce del log | Le voci di cambio sono voci del log sigillato |
| pack-format.md | Pack in sola lettura, versioni semver | `pack.hash` e `gameVersion` nel record |

## Performance Implications
- **CPU**: un hash FNV per voce, calcolato sui byte della forma canonica senza
  costruirne la stringa; replay della partita più lunga dei seed 1–100 (4095 voci)
  in 11–18 ms su desktop (Validation Criteria); sul telefono medio, da misurare.
- **Memory**: il log intero in memoria, ~1–2 MB per partita.
- **Load Time**: nessuno.
- **Network**: si trasmettono azioni e hash, non stati (GDD 6).

## Migration Plan
Il prototipo è già senza grafica e con seed. Passi: forma delle voci di log
(`matchId`, `loopId` numerico) e campo `h`; `MatchRecord`, `replay()`,
`verify()`; `act()` che restituisce l'esito; test di replay su record fissi.
Ogni passo con i test di `tests/unit/game/` verdi.

## Validation Criteria
- Un record fisso rigiocato due volte dà lo stesso log e lo stesso hash finale.
- Lo stesso record dà lo stesso hash finale in Node e in Chromium, Firefox e
  WebKit.
- Cambiare un solo campo di una voce fa fallire `verify()` con quella `seq`.
- Un'azione rifiutata non cambia né il log né il prossimo numero casuale.
- Replay di una partita lunga simulata (seed 1–100) sotto i 100 ms in Chromium
  con CPU rallentata ×4. **Come si misura** (2026-12-07): la mediana di 9 replay
  senza limitazione, ×4 (`tests/integration/performance.spec.ts`). La limitazione
  CDP ×4 di Chrome ferma la pagina a intervalli e, sulla stessa macchina e con lo
  stesso codice, ha dato da 27 a 1150 ms: il test la registra soltanto. Misura del
  2026-12-07: seed 28, 4095 voci, 11–18 ms (×4 = 45–70 ms; prima delle
  ottimizzazioni dell'hash, 68 ms). La prova vera resta sul telefono di
  riferimento (GDD 27).

## Related
- `design/gdd/director.md`, `design/gdd/event-triggers.md`,
  `design/gdd/attributes.md`, `design/gdd/pack-format.md`
- ADR-0003 (struttura di `src/`, confine headless e toolchain: fa rispettare le regole di questo ADR)
- Sistema futuro "Ghost: partite registrate e sfide offline" (dopo l'MVP)
- ADR-0014 (gli attori, 2026-12-25): estende questo ADR con più presenze nella stessa coda e con lo stesso generatore; gli invarianti qui restano
