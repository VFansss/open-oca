# ADR-0015: Ghost challenge — idoneità calcolata dal gioco, classifica sul server, un solo tentativo

## Status
Accepted — rivista il 2026-12-26, prima di essere costruita: la sfida e la classifica stanno sul server (prima tutto stava nel link) e il primo regolamento è un quiz fatto apposta

## Date
2026-12-26

## Last Verified
2026-12-26: misure su `master` a 0041dfa, pack openoca, Node su PC. Non ancora misurato su un telefono.

## Decision Makers
Utente (2026-12-26: solo in singolo; parametro `ghost_challenge`; il gioco simula e decide se è idoneo; versione del gioco major.minor e versione del pack nel codice; link che può portare anche il pack; un tentativo per giocatore; ADR accettata lo stesso giorno. Revisione dello stesso giorno: regolamento apposta con domande fisse, codice e classifica sul server, GUID del browser, tre settimane di vita), Claude (misure e stesura)

## Summary
Il sistema 33 diventa una **sfida a distanza in singolo**: le stesse domande per tutti,
un codice da condividere e una classifica. Un regolamento la chiede con
`ghost_challenge: true`, ma è **il gioco a decidere** con partite simulate. Il server
delle stanze tiene sfida e classifica per **21 giorni**; ogni browser la gioca una volta.

## Engine Compatibility

| Field | Value |
|-------|-------|
| **Engine** | Web — Vite 8.3.4, TypeScript 7.0.2 |
| **Domain** | Core / Networking |
| **Layer** | Feature (usa ADR-0001, ADR-0004 e ADR-0013) |
| **Knowledge Risk** | MEDIUM — gli allarmi dei Durable Objects non sono ancora usati nel progetto: firme e limiti del piano Free si verificano sulla documentazione prima di scrivere l'adattatore |
| **References Consulted** | `docs/engine-reference/web/VERSION.md` |
| **Post-Cutoff APIs Used** | None |
| **Verification Required** | Stesso esito di idoneità in Node e nei tre browser; durata della simulazione sul OnePlus Nord 2; cancellazione dopo 21 giorni su Cloudflare e su Bun |

## ADR Dependencies

| Field | Value |
|-------|-------|
| **Depends On** | ADR-0001 (seed e replay), ADR-0002 (validatore), ADR-0003 (confine headless), ADR-0004 (regolamenti, codice setup, impronta), ADR-0005 (caricamento dei pack), ADR-0013 (server), ADR-0014 (attori) — tutte Accepted |
| **Enables** | GDD 33 e la sua costruzione |
| **Blocks** | GDD 33 |
| **Ordering Note** | Il pack scaricato da un link (GDD 3 regola 11) è della Full Vision: qui si fissa solo il suo posto nell'URL |

## Context

### Problem Statement
Un ghost non reagisce, quindi in multiplayer non ha senso. In singolo ha senso solo se i
due giocatori affrontano la **stessa sorte** e se contano le **scelte**. Il regista ha un
solo generatore: se una scelta cambia quante estrazioni si fanno, da lì in poi cambiano
anche i dadi. Quali regolamenti reggono non si vede leggendo il pack, e chi lo scrive non
deve calcolarlo.

### Misure
200 seed, un giocatore, IA difficile contro IA facile, al massimo 60 tiri. "Stessa sorte":
coppie con dadi, eventi e domande uguali fino alla fine della più corta. "Peso delle
scelte": (vinte dalla difficile − vinte dalla facile) / 200.

| Regolamento | Stessa sorte | Peso delle scelte | Tempo (PC) |
|---|---|---|---|
| `den` | 200 | 0,59 | 0,2 s |
| `den-count` | 200 | 0,60 | 0,2 s |
| `quiz-risk` | 200 | 0,99 | 0,5 s |
| `quiz` | 44 | 0,96 | 0,5 s |
| `coop-all` | 2 | 0,60 | 0,3 s |
| `coop-one` | 6 | 0,33 | 0,2 s |
| `director` | 64 | −0,03 | 0,3 s |
| `original` | 70 | 0,05 | 0,3 s |
| `sprint`, `night-run` | 160 | 0,11 | 0,1 s |

`quiz-risk` non ha `max_rounds`: da soli e senza tetto, 120 partite su 400 non finivano
entro 9000 azioni. Con 60 tiri la finisce l'IA normale 53 volte su 200.

**Il quiz della sfida, provato nel motore** (12 domande, una casella a round, `win: first`,
`max_rounds: 12`, un pack di prova con il dado forzato a 1): stesse domande e stesso ordine
delle risposte in 200 coppie su 200, sempre 12 domande. Difficile contro facile 199 vinte,
1 pari, 0 perse; normale contro normale 26 pari su 200.

### Constraints
- Nessun account: chi gioca è un nome e un GUID del browser.
- Il server non conosce le regole del gioco (ADR-0013) e il piano Free ha un tetto al giorno.
- Ciò che arriva dal server o da un link è un dato non fidato, come un pack.
- La composizione dei pack cambierà (subpack): il formato non deve dipenderne.

### Requirements
- Chi scrive un pack scrive una riga e non calcola niente.
- Lo stesso regolamento ha lo stesso esito su ogni dispositivo.
- Chi ha già visto dadi e domande non rigioca la stessa sfida.

## Decision

**Quando una sfida ha senso** (per chi scrive un pack)

1. **`ghost_challenge` nel regolamento** (facoltativo, `false` se manca). Va messo solo se:

   | Condizione | Perché | Esempio che non va |
   |---|---|---|
   | si gioca da soli | un ghost non reagisce | "Tutti contro la volpe": si aiutano i compagni |
   | la sorte è uguale per tutti, qualunque scelta si faccia | altrimenti si confrontano due partite diverse | `quiz`: salta le domande senza niente in palio e sposta i dadi |
   | contano le scelte, non il dado | altrimenti vince il caso | classica, Sprint |
   | finisce sempre (`max_rounds`) | da soli nessun altro la chiude | `quiz-risk`: le piume si perdono e si riprendono |
   | non dipende dall'ora | l'orologio non è nella sfida | regole con `time_of_day` |

2. **Il campo è una richiesta, non un permesso.** Il gioco deve calcolare l'idoneità,
   anche per i pack inclusi: prima `max_rounds` e `time_of_day` (`no_round_limit`,
   `uses_time_of_day`), poi 200 coppie di partite con seed fissi, un giocatore, IA difficile
   contro facile: **stessa sorte** in almeno il 95% delle coppie (`luck_differs`) e **peso
   delle scelte** almeno 0,30 (`luck_decides`). I numeri stanno in `data/config.json`.
3. **Non idoneo = nessuna sfida**, più l'avviso `ghost_challenge_unsuitable` con motivo e
   numeri. Il resto del pack funziona. `npm run pack` usa la stessa funzione.

**Il primo regolamento: il quiz della sfida**

4. **Un giocatore, X domande uguali per tutti.** Una Modalità sua, perché il tabellone è
   della Modalità: solo caselle domanda, niente pozzi né imprevisti, `skip_idle_questions:
   false`, X round. La pedina avanza di una casella a domanda, **senza mostrare il dado**:
   lo schema deve accettare `dice.faces: 1` (oggi il minimo è 2) e il tiro parte da solo.
5. **Punteggio: risposte giuste; a pari merito, meno tempo totale per rispondere.** Le
   giuste si contano dal log. Il tempo lo misura la pagina: il regista non ha orologio.

**La sfida sul server**

6. **A fine partita il gioco pubblica la sfida** e riceve un codice corto, come quello delle
   stanze. Il link è `<pagina>?pack=<id o https://…>#ghost=<codice>`; `pack` si può
   ripetere, dal pack di base in su (posto per derivati e subpack; oggi vale solo l'id di
   un pack incluso).
7. **Il server tiene, per sfida**: versione del gioco `major.minor`, codice setup (id e
   versione del pack, modalità, regolamento, tema, impronta), seed, scadenza e una riga per
   giocatore: GUID, nome, scelte, punteggio, tempo. Non legge le regole. Le scelte degli
   altri le manda **solo a chi ha finito**: contengono le risposte.
8. **Un tentativo per GUID.** È un UUID casuale creato dal gioco e tenuto nel browser, mai
   un'impronta calcolata dal dispositivo. Il tentativo si prenota sul server premendo
   "Gioca"; se la pagina si chiude **riprende** da dov'era, con la domanda aperta persa. Chi
   ha creato la sfida l'ha già giocata.
9. **Vive 21 giorni dalla creazione**, poi il server cancella tutto e il link dice "sfida
   scaduta". Chi ha già premuto "Gioca" alla scadenza finisce la partita, senza classifica.
10. **Quando si può giocare**: stessa **impronta** (ADR-0004, F2) e il replay delle scelte
    di chi l'ha creata dà il punteggio scritto. Altrimenti la classifica si legge ancora,
    ma non si gioca. La versione del gioco serve a spiegarlo.
11. **Una patch corregge solo bug**; funzioni nuove e cambi di regole alzano il `minor`
    (utente, 2026-12-26). Anche la correzione di un bug alza il `minor` se, a parità di
    pack, seed e azioni, cambia il log di una partita.
12. **Il risultato non si perde.** I risultati di una sfida non si chiudono con Invio (oggi
    Invio torna alla lobby); classifica e "Condividi" stanno a destra, o sotto su un telefono
    in verticale. "Le tue sfide" nel menu principale le riapre fino alla scadenza. Se il
    server non risponde, il risultato resta nel browser e si rimanda.
13. **Una partita con `?seed=`** non diventa una sfida.

### Architecture Diagram
```
regolamento (ghost_challenge) ─► suitability() ─► idoneo ─► partita ─► POST /ghosts ─► codice
                                 regista + IA                                            │
                                                                        ?pack=…#ghost=K7Q2MF
                                                                                         │
classifica ◄─ finish ◄─ partita con lo stesso seed ◄─ start (GUID) ◄─ GET /ghosts/:code ◄─┘
                                                      server: 21 giorni, poi cancella tutto
```

### Key Interfaces
```ts
// src/game/ghost — puro, senza DOM (ADR-0003)
type Unsuitable = 'no_round_limit' | 'uses_time_of_day' | 'luck_differs' | 'luck_decides';
interface Suitability { ok: boolean; reason?: Unsuitable; sameLuck: number; skill: number }
function suitability(pack: Pack, ruleset: string, tuning: AiTuning, limits: GhostLimits): Suitability;
function replayGhost(pack: Pack, g: { setup: string; seed: number; moves: string }): Director | null;

// server/src/core/ghost.ts — puro, con i due adattatori di ADR-0013
// POST /ghosts               { guid, name, game, setup, seed, moves, score, ms } → { code, expires }
// GET  /ghosts/:code         → { game, setup, seed, expires, board: { name, score, ms }[] }
// POST /ghosts/:code/start   { guid, name } → ok | already_played | full | expired
// POST /ghosts/:code/finish  { guid, moves, score, ms } → { board, moves di tutti }
```

### Implementation Guidelines
- La simulazione must usare il regista e l'IA veri, mai una copia delle regole.
- La simulazione must never bloccare la pagina: a fette tra un frame e l'altro, solo per i
  regolamenti con `ghost_challenge: true`, con l'esito in memoria per hash del pack e
  versione del gioco.
- Il server must controllare forma e lunghezza di ogni campo e must limitare sfide per IP,
  giocatori per sfida e dimensione, in `server/config.json`; un nome must passare dal tag `html`.
- Il GUID e l'IP must never comparire in una risposta, nel monitor o nei log.
- Il gioco must ricalcolare dalle scelte il punteggio di ogni riga e scartare quelle che non tornano.
- Il ghost must never entrare nel regista della partita in corso: è solo presentazione.

## Alternatives Considered

### Alternative 1: Si fida del campo
- **Description**: `ghost_challenge: true` basta; lo strumento avvisa l'autore.
- **Pros**: nessuna simulazione nel gioco.
- **Cons**: un pack può offrire una sfida decisa dal dado.
- **Rejection Reason**: decisione dell'utente, 2026-12-26.

### Alternative 2: Nessun campo, decide solo la simulazione
- **Description**: il gioco prova tutti i regolamenti e offre la sfida dove regge.
- **Pros**: niente da scrivere nel pack.
- **Cons**: simula anche ciò che non serve; l'autore non può dire di no.
- **Rejection Reason**: decisione dell'utente, 2026-12-26 (il parametro c'è).

### Alternative 3: Generatori separati per dadi, eventi e domande
- **Description**: ogni sorte ha la sua sequenza, così le scelte non la spostano.
- **Pros**: anche `quiz` avrebbe la stessa sorte.
- **Cons**: cambia i log di ogni partita e il cuore di ADR-0001.
- **Rejection Reason**: non serve a `den`, `den-count` e `quiz-risk`. Si può riaprire.

### Alternative 4: Tutto nel link, senza server
- **Description**: seed, scelte e risultato nel link (73–77 caratteri nella tana prima della
  codifica); l'amico li rigioca nel suo browser. Era la prima versione di questa ADR.
- **Pros**: nessun server, nessun dato salvato, funziona anche offline.
- **Cons**: nessuna classifica; chi sfida non sa com'è andata se l'amico non rimanda un
  link; nessuna cancellazione; il tentativo unico lo controlla solo il browser.
- **Rejection Reason**: decisione dell'utente, 2026-12-26 (classifica e scadenza).

### Alternative 5: `quiz-risk` con un tetto di round
- **Description**: "Piume in bilico" così com'è, con `max_rounds`.
- **Pros**: solo dati; con 40 tiri la difficile batte la facile 192 volte su 200.
- **Cons**: chi sbaglia fa meno domande di chi indovina; le piume sono al massimo sei, quindi molti pari.
- **Rejection Reason**: decisione dell'utente, 2026-12-26 (un regolamento apposta).

## Consequences

### Positive
- Tutti rispondono alle stesse domande, nello stesso ordine, qualunque cosa rispondano.
- Il server c'è già, su Cloudflare e su Bun; nessun account.
- Un pack custom ha la sfida con una riga, se il regolamento regge.

### Negative
- **Il server salva nomi e GUID per 21 giorni**: è un'eccezione al vincolo di ADR-0013
  ("nessun dato personale salvato"). Chi ha il link vede i nomi in classifica.
- Senza server non c'è sfida.
- "Un tentativo" vale per browser: una finestra anonima o un altro dispositivo lo aggirano.
  Senza account non si può impedire: rischio accettato dall'utente (2026-12-26). Due persone
  sullo stesso browser hanno invece un tentativo in due.
- Correggere una domanda cambia l'impronta e chiude le sfide aperte, che restano da leggere.

## Risks
- **Simulazione lenta su un telefono**: non misurata. Mitigazione: a fette, in memoria, e
  meno coppie se serve.
- **L'IA non è una persona**: le soglie dicono se le scelte contano, non se la sfida
  diverte. Mitigazione: playtest nel GDD 33.
- **Chi bara**: le risposte giuste stanno nel pack, quindi nel browser, e il tempo lo dice la
  pagina. Tra amici si accetta, come in ADR-0001.
- **Domande già viste**: openoca ne ha 240, 40 per categoria; con 12 a sfida bastano per 20
  sfide senza ripetizioni, e le partite normali usano le stesse. Mitigazione: scriverne altre.
- **Browser che dimenticano**: Safari può cancellare i dati di un sito non usato per 7 giorni,
  GUID e "Le tue sfide" compresi. Da verificare su un iPhone.
- **Due motori con esito diverso**: mitigazione, lo stesso test in Node e nei tre browser.

## GDD Requirements Addressed

| GDD System | Requirement | How This ADR Addresses It |
|------------|-------------|--------------------------|
| systems-index.md, 33 | sfida a distanza in singolo | regolamento apposta, codice e classifica (4–9) |
| modes-rulesets.md, regola 27 | il codice setup dice "stesso gioco" | impronta come condizione per giocare (10) |
| pack-loading.md, regole 5 e 11 | pack derivati e pack da URL | `pack` ripetibile nell'URL (6) |
| director.md, regola 17 | stesso pack, seed e azioni, stesso log | base della sfida e regola della patch (10, 11) |
| quiz-mode.md, regole 17d e 23 | domande saltate; `max_rounds` | domande sempre fatte, X round (4) |
| screens.md, regola 8 | Invio torna alla lobby | non nelle sfide (12) |

## Performance Implications
- **CPU**: 0,2–0,5 s in tutto per regolamento su PC, a fette; telefono da misurare
- **Memory**: trascurabile; una partita simulata alla volta
- **Load Time**: nessuno; la simulazione parte dopo il caricamento
- **Network**: 3–4 richieste a partita di sfida, contate nel tetto giornaliero di ADR-0013

## Migration Plan
Nessun pack cambia: il campo è facoltativo. Si aggiunge la Modalità del quiz della sfida;
numero di domande e testi li decide il GDD 33. `den` e `den-count` sono già idonei e possono
ricevere `ghost_challenge: true` dopo, con il loro punteggio. ADR-0013 riceve le sue rotte
`/ghosts` e l'eccezione sui nomi.

## Validation Criteria
- Unit: ogni regolamento di openoca dà l'esito della tabella; il quiz della sfida è idoneo.
- Unit: stesse domande e stesso ordine delle risposte per lo stesso seed, con qualunque risposta.
- Unit: una partita di prova su un pack fisso con l'hash scritto nel test (regola 11).
- Server, sui due adattatori: secondo `start` dello stesso GUID rifiutato; scelte altrui solo
  dopo `finish`; dopo 21 giorni non resta niente.
- E2E: gioco, condivido, apro il link in un altro browser, ricarico a metà e riprendo, vedo la
  classifica; riapro e non posso rigiocare; Invio sui risultati non li chiude.
- Dispositivo: durata della simulazione sul Nord 2 senza scatti visibili.

## Related
- [ADR-0001](adr-0001-deterministic-director.md): seed, replay, log
- [ADR-0013](adr-0013-relay-server.md): server, adattatori e limiti; questa ADR aggiunge un'eccezione al vincolo sui dati personali
- [ADR-0004](adr-0004-pack-library-modes-rulesets.md), [ADR-0005](adr-0005-pack-loading.md), [ADR-0014](adr-0014-actors.md)
- [systems-index.md](../../design/gdd/systems-index.md), sistema 33
