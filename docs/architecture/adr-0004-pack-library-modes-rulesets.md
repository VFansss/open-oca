# ADR-0004: Libreria del pack, Mode e Ruleset, Setup risolto e codice setup

## Status
Accepted

## Date
2026-12-12

## Last Verified
2026-12-12 (accettato dall'utente il 2026-12-12)

## Decision Makers
Utente (decisioni del GDD 14 del 2026-12-07 e del 2026-12-12), Claude (stesura)

## Summary
Un pack diventa una libreria di risorse (`boards/`, `tiles/`, `attributes/`,
`rules/`, `events/`, `themes/<id>/`) più due tipi di file corti, `modes/` e
`rulesets/`, che dicono che cosa si usa (GDD 14). Decisione: il validatore
(ADR-0002) carica la libreria e la valida tutta; prima della partita una
funzione pura **risolve** la scelta della lobby in un **Setup** che ha la
stessa forma di `Pack` di oggi, così il regista (ADR-0001) non cambia. Il
record di partita salva un **codice setup** leggibile con un'impronta dei soli
file usati. Un pack senza `modes/` ha un Mode implicito: i pack piccoli e i
fixture di oggi restano validi.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core |
| **Layer** | Core (dati del pack e risoluzione; nessuna API del motore grafico) |
| **Knowledge Risk** | LOW — solo TypeScript e `zod/mini` 4.6.7 già verificati in ADR-0002; nessuna API nuova di Vite, three.js o del browser |
| **References Consulted** | `docs/engine-reference/web/VERSION.md`; ADR-0001, ADR-0002, ADR-0003; `src/game/pack/` (validate.ts, themed.ts, merge.ts, load.ts) letto il 2026-12-12 |
| **Post-Cutoff APIs Used** | Nessuna oltre a quelle di ADR-0002 (`strictObject`, `discriminatedUnion`, `config({ jitless: true })`) |
| **Verification Required** | Stesso log a parità di seed tra il formato di oggi e il Ruleset `director` (GDD 14, AC-01); validazione di openoca sotto 100 ms |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (record, `packHash`, determinismo, ordine di consumo dell'RNG); ADR-0002 (parser rigoroso, schemi, `Problem`, migrazioni); ADR-0003 (tutto in `src/game/pack/`, headless) |
| **Enables** | Implementazione di Mode e Ruleset nell'MVP; Ghost (GDD 33) per codice setup; ADR-0005 (caricamento: i derivati aggiungono file della libreria) |
| **Blocks** | Storie del GDD 14; il conteggio degli eventi nella lobby (GDD 14, regola 17) |
| **Ordering Note** | Nessun ADR da accettare prima: 0001–0003 sono Accepted |

## Context

### Problem Statement
Oggi un pack ha un solo modo di giocare: un `board.json`, un `rules.json`, un
`events.json` con i gruppi, e temi che riscrivono i testi degli eventi in
`theme.json` (`texts.events`). Il GDD 14 chiede più modalità e regolamenti
senza ricopiare i file, temi che portano i loro eventi (un tema è un
episodio), e un modo ripetibile di dire "che cosa si è giocato" per replay,
Ghost e rete.

### Constraints
- Determinismo (ADR-0001): lo stesso record dà lo stesso log ovunque; il
  record salva una configurazione concreta, non una ricetta.
- Tutto il codice è in `src/game/pack/`, sincrono, senza DOM, `Date`,
  `Math.random`, `Promise` (ADR-0003).
- Il regista non deve cambiare per questo: è la parte più provata del gioco.
- Un pack resta JSON con il parser rigoroso (GDD 14, regola 15); nessuno
  script, nessuna variabile nei percorsi (decisione 10).
- Budget di validazione: 100 ms per pack (GDD 2).

### Requirements
- Mode e Ruleset in file separati, con `extends`, fusione della decisione 4 e
  lista chiusa delle chiavi del Ruleset.
- Eventi comuni nella radice, richiamati dal tema per chiave; nessun evento
  modificato; almeno un evento per ogni gruppo usato.
- Un Setup risolto e un codice setup reversibile con impronta.
- Nessun lavoro in più per un pack di un solo gioco.

## Decision

**1. Il validatore legge la libreria.** I file di `boards/`, `tiles/`,
`attributes/`, `rules/`, `events/` si validano con gli schemi di oggi (un file
di `events/` ha la forma di `events.json`). `modes/*.json` e
`rulesets/*.json` hanno schemi nuovi (`strictObject`, quindi una chiave fuori
lista è un errore). `themes/<id>/events.json` ha uno schema a unione: un
**richiamo** (`options` di stringhe, senza `effects` né `target`) o un
**evento proprio** (lo schema di un evento del GDD 7).

**2. Controlli incrociati in uno stadio nuovo**, dopo quelli di oggi:
riferimenti risolti (file e cartelle), `extends` con profondità e cicli, id
duplicati tra i file usati insieme, richiami (id noto, gruppo giusto, numero
di etichette), gruppi usati non vuoti per ogni tema di ogni Mode (GDD 14,
F1), limiti `players`, temi permessi. Ogni Mode e ogni Ruleset si valida
risolto, cioè **ogni combinazione Ruleset × tema giocabile si verifica al
caricamento**: la lobby non può offrire un Setup che non si risolve.

**3. Il Mode implicito.** Senza `modes/`, una migrazione dei documenti (il
meccanismo `Migration` di ADR-0002) costruisce un Mode `default` dai file in
radice e un Ruleset `default` senza chiavi. `texts.events` in `theme.json`
diventa, con la stessa migrazione, un `events.json` del tema fatto di
richiami. I fixture dei test e i derivati di oggi passano così senza
riscrittura.

**4. Il Setup ha la forma di `Pack`.** `resolveSetup(library, choice)`
restituisce un `Setup` che contiene un `Pack` con un solo tema, i soli gruppi
usati, gli eventi del tema nell'ordine del suo `events.json` e le regole del
Mode sovrascritte dalle chiavi del Ruleset. Il regista, l'IA e l'interfaccia
ricevono quel `Pack` come oggi. `themedPack` (GDD 32, regola 12) resta per i
testi delle caselle e degli attributi; i testi degli eventi arrivano già
scelti dalla risoluzione.

**5. Codice setup e impronta.** `setupCode(setup)` scrive
`<pack>@<versione>:<mode>:<ruleset>:<tema>:p<n>~<fp>`; `parseSetupCode`
lo rilegge in una `SetupChoice`. L'impronta è F2 del GDD 14: FNV-1a 64 (la
funzione di `packHash`) sui soli file usati, troncata a 8 caratteri
esadecimali. `MatchRecord` passa a `format: 2` e aggiunge `setup: string`; il
replay risolve di nuovo il Setup e rifiuta se l'impronta non torna. L'hash
del pack intero resta nel record.

### Architecture Diagram

```text
 file del pack ─► ADR-0002: parser, schemi, migrazioni (Mode implicito)
                         │
                         ▼
                   Library (congelata: risorse, Mode, Ruleset, temi)
                         │   scelta della lobby: { ruleset, theme, players }
                         ▼
               resolveSetup() ──► Setup { pack: Pack, code, fingerprint }
                                          │
                     ┌────────────────────┼─────────────────────┐
                     ▼                    ▼                     ▼
              Director (ADR-0001)   MatchRecord.setup     Lobby: "· N eventi"
```

### Key Interfaces

> **Come è stato costruito (2026-12-12).** Non c'è un tipo `Library` a parte:
> il `Pack` validato porta `modes`, `rulesets`, `defaultRuleset` e
> `file(path)`, e i suoi campi in cima sono quelli del Ruleset predefinito,
> così il codice che legge un `Pack` non cambia. `resolveSetup` dà un `Pack`
> con le regole del Ruleset e gli eventi del tema; la mappa `themes` resta
> intera (la musica e i colori la leggono). `setupCode(pack, mode, choice,
> fingerprint)` prende i pezzi invece del Setup. Codice: `src/game/pack/setup.ts`,
> `validate.ts`; record `format: 2` in `src/game/director/index.ts`.

```ts
/** Il pack validato come libreria: tutte le risorse, i Mode e i Ruleset risolti. */
interface Library {
  readonly manifest: Manifest;
  readonly modes: ReadonlyMap<string, ModeDef>;       // extends già applicato
  readonly rulesets: ReadonlyMap<string, RulesetDef>; // extends già applicato, con il suo mode
  readonly defaultRuleset: string;
  readonly hash: string;                               // packHash di tutti i file (ADR-0001)
  readonly files: ReadonlyMap<string, Uint8Array>;     // per l'impronta
}

/** Che cosa ha scelto la lobby. */
interface SetupChoice { readonly ruleset: string; readonly theme: string; readonly players: number }

/** Una partita pronta: il Pack che il regista gioca, con il suo codice. */
interface Setup {
  readonly choice: SetupChoice;
  readonly mode: string;
  readonly pack: Pack;            // un solo tema, i soli gruppi usati
  readonly code: string;          // openoca@1.0.0:classica:regista:giappone:p4~5e3d07c2
  readonly fingerprint: string;
  readonly eventCount: number;    // GDD 14, F1
}

function resolveSetup(lib: Library, choice: SetupChoice): Setup;          // pura, non fallisce su una libreria valida
function setupCode(setup: Setup): string;
function parseSetupCode(code: string): { pack: PackRef; mode: string; choice: SetupChoice; fingerprint: string } | null;
function eventCount(lib: Library, ruleset: string, theme: string): number; // per la lobby, senza risolvere tutto
```

### Implementation Guidelines
- File nuovi in `src/game/pack/`: `library.ts` (riferimenti cartella/file,
  `extends`, fusione), `setup.ts` (risoluzione, codice, impronta). Schemi in
  `schema.ts`, controlli nel validatore, codici dei problemi in
  `problems.ts` con i messaggi italiani.
- I riferimenti a cartella si ordinano per percorso (stesso ordine di
  `packHash`), mai per ordine di inserimento della mappa.
- Il validatore resta a stadi: chi chiede solo il `Pack` di un pack senza
  `modes/` (strumenti, test vecchi) può usare `resolveSetup` con il Ruleset
  `default`.
- La lobby salva `ruleset` accanto a `theme` nelle impostazioni (GDD 31,
  regola 11); un Ruleset che non c'è più torna al predefinito.
- `config.json` non prende valori nuovi; `max_extends_depth` e
  `setup_fingerprint_hex` sono costanti esportate e provate (GDD 14, Tuning
  Knobs), come `MAX_DERIVED_LEVELS`.

## Alternatives Considered

### Alternative 1: un solo file "partita" con tutto dentro
- **Description**: `games/<id>.json` con tabellone, regole ed eventi in linea.
- **Pros**: un file da leggere; nessun riferimento da risolvere.
- **Cons**: ogni variante ricopia tutto; due regolamenti che differiscono per
  `max_rounds` hanno due copie degli eventi.
- **Rejection Reason**: contro la decisione 2 del GDD 14 (libreria) e il
  pilastro "pack scritti da chiunque".

### Alternative 2: i testi degli eventi restano in `theme.json`
- **Description**: lo stato di oggi (`texts.events`), con gli eventi propri
  di un tema aggiunti lì.
- **Pros**: nessuna migrazione dei temi.
- **Cons**: un file che mescola aspetto e contenuto; un tema non può avere
  eventi propri senza effetti dentro `theme.json`; le traduzioni con lo stesso
  percorso (regola 16) non hanno un file accanto a cui stare.
- **Rejection Reason**: la decisione dell'utente del 2026-12-12 vuole
  `themes/<id>/events.json`.

### Alternative 3: un nuovo tipo `Setup` per il regista
- **Description**: il regista riceve un oggetto nuovo invece di un `Pack`.
- **Pros**: tipi più stretti (niente mappa di temi con un solo tema).
- **Cons**: tocca il regista, l'IA e l'interfaccia insieme; rischia il
  determinismo per un guadagno di forma.
- **Rejection Reason**: il Setup con dentro un `Pack` non cambia nulla a valle;
  un tipo più stretto si può introdurre dopo, con i test di oggi come rete.

### Alternative 4: solo un hash come codice setup
- **Description**: il record salva l'hash della configurazione.
- **Pros**: corto, uguale per tutti.
- **Cons**: non si legge, non si inverte, non dice al Ghost "stesso gioco,
  altro tema".
- **Rejection Reason**: decisione 8 del GDD 14.

## Consequences

### Positive
- Regolamenti nuovi in poche righe; episodi con eventi propri; pack di un solo
  gioco invariati.
- Ogni combinazione offerta dalla lobby è già stata validata.
- Il regista non cambia: i test di determinismo di oggi restano la prova.
- Il codice setup dà a Ghost e rete un nome umano e confrontabile della partita.

### Negative
- Il pack openoca cambia struttura: l'hash del pack fissato nei test
  (`PINNED_SEED7_HASH`) va rifissato, dopo la prova che il log non cambia.
- Più codici di problema e più casi da provare nel validatore.
- `MatchRecord` passa a `format: 2`: un record del formato 1 non si rigioca
  più (oggi nessuno li conserva).

## Risks
- **La risoluzione cambia l'ordine degli eventi e il log cambia**: mitigazione
  — AC-01 del GDD 14 (stesso hash del log con seed 7) prima di rifissare
  l'hash del pack; la migrazione scrive gli `events.json` dei temi nell'ordine
  della radice.
- **La validazione di ogni combinazione supera i 100 ms con molti temi e
  regolamenti**: mitigazione — la validazione dei richiami e dei gruppi è per
  (Mode, tema), non per Ruleset; i Ruleset cambiano solo regole e limiti. Si
  misura con openoca (2 Ruleset × 6 temi) nel test di performance.
- **Un riferimento a cartella dipende dall'ordine dei file nello zip**:
  mitigazione — ordine per percorso, come `packHash`.
- **Le stringhe inline `{ "it", "en" }` e i file `.<lingua>.json` convivono**:
  mitigazione — la domanda resta aperta nel GDD 14 fino al GDD 5; nessun
  campo nuovo di questo ADR accetta testi inline.

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|------------|-------------|--------------------------|
| modes-rulesets.md | TR-modes-rulesets-001: libreria di risorse con riferimenti a file e cartelle | Decisione 1, `library.ts` |
| modes-rulesets.md | TR-modes-rulesets-002: Mode e Ruleset con `extends`, fusione, lista chiusa | Decisioni 1–2 |
| modes-rulesets.md | TR-modes-rulesets-003: il tema dichiara i suoi eventi, nessun evento modificato, gruppi usati non vuoti | Decisioni 1–3 |
| modes-rulesets.md | TR-modes-rulesets-004: Setup risolto, puro, giocato dal regista | Decisione 4 |
| modes-rulesets.md | TR-modes-rulesets-005: codice setup reversibile con impronta, nel record | Decisione 5 |
| modes-rulesets.md | TR-modes-rulesets-006: un pack senza `modes/` resta valido | Decisione 3 |
| director.md | Il record di partita ripete la partita (ADR-0001) | `MatchRecord.setup`, replay che risolve di nuovo |
| themes.md | I testi del tema sopra gli eventi | Eventi del tema risolti nel Setup |

## Performance Implications
- **CPU**: risoluzione di un Setup: lineare nel numero di eventi del tema
  (decine); validazione: (Mode × tema) controlli in più, misurati nel budget
  di 100 ms.
- **Memory**: un `Pack` per il Setup in gioco, che condivide gli oggetti
  congelati della libreria.
- **Load Time**: nessun file in più nel bundle; codice nuovo stimato sotto 5 kB.
- **Network**: nessuno.

## Migration Plan
1. Schemi, migrazione del Mode implicito e risoluzione, con i test unitari
   sui fixture di oggi (devono passare senza cambiarli: GDD 14, AC-11).
2. `resolveSetup` al posto di `themedPack` per gli eventi in `src/main.ts`;
   `MatchRecord` a `format: 2`.
3. openoca nel formato con libreria (Mode `classic`, Ruleset `director` e
   `original`, `events.json` dei sei temi); prova AC-01, poi nuovo
   `PINNED_SEED7_HASH`.
4. Lobby: Regolamento e "· N eventi" (GDD 14, regola 28).

## Validation Criteria
- GDD 14, AC-01: stesso hash del log a seed 7 tra formato vecchio e Ruleset
  `director`.
- GDD 14, AC-04–AC-07, AC-10: un pack sbagliato per ogni codice nuovo dà quel
  problema, con file e percorso.
- GDD 14, AC-08: round trip del codice setup per tutte le combinazioni di openoca.
- GDD 14, AC-09: l'impronta cambia solo con i file usati.
- GDD 14, AC-11: i test di `tests/unit/game/pack/` passano senza modifiche ai fixture.
- Il pack openoca si valida in meno di 100 ms (test di performance).
- `src/game/pack/` resta headless (test d'architettura di ADR-0003).

## Amendment 2026-12-19: contenuto per modalità

Con la modalità quiz (GDD 34) un tema porterebbe contenuti di domini diversi.
Gli eventi e le domande di un tema passano da `themes/<t>/` a
`modes/<mode>/<t>/`; `themes/<t>/` tiene aspetto e musica, comuni a tutte le
modalità. `modes/<mode>/<t>/` può avere anche un `theme.json` parziale e
`music/` che si fondono sopra il tema solo in quella modalità. Il resto
dell'ADR non cambia: Setup risolto, codice setup (il tema e la modalità ci
sono già), id duplicati come errore. Regole: GDD 14, regole 19–22. Migrazione:
gli eventi di openoca in `modes/classic/<t>/events.json`, con i test verdi
prima e dopo.

## Related
- ADR-0001, ADR-0002, ADR-0003 (dipendenze)
- `design/gdd/modes-rulesets.md` (GDD 14), `design/gdd/pack-format.md`,
  `design/gdd/themes.md`, `design/gdd/lobby.md`, `design/gdd/director.md`
