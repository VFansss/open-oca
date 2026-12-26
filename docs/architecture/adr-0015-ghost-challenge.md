# ADR-0015: Ghost challenge — idoneità calcolata dal gioco, classifica sul server, un solo tentativo

## Status
Accepted — rivista il 2026-12-26, prima di essere costruita: la sfida e la classifica stanno sul server (prima tutto stava nel link) e il primo regolamento è un quiz fatto apposta

## Date
2026-12-26

## Last Verified
2026-12-26: misure su `master` a 0041dfa, pack openoca, Node su PC. Non ancora misurato su un telefono.

## Decision Makers
Utente (2026-12-26: solo in singolo; parametro `ghost_challenge`; il gioco simula e decide se è idoneo; versione del gioco major.minor e versione del pack nel codice; link che può portare anche il pack; un tentativo per giocatore; ADR accettata lo stesso giorno. Revisione dello stesso giorno: regolamento apposta con domande fisse, codice e classifica sul server, GUID del browser, tre settimane di vita; poi: molti sfidanti per sfida, tempi di ogni risposta, fantasmi sul tabellone, numero di domande nel pack, tabellone lungo quanto le domande, tema di chi lancia, etichetta "PvP asincrono"), Claude (misure e stesura)

## Summary
Il sistema 33 diventa una **sfida a distanza in singolo**: le stesse domande per tutti,
un codice da condividere e una classifica. Un regolamento la chiede con
`ghost_challenge`, ma è **il gioco a decidere** con partite simulate. Il server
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

1. **`ghost_challenge` nel regolamento** (facoltativo: se manca, niente sfida). Va messo solo se:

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

4. **Chi scrive il pack dà solo il numero di domande**, in un regolamento della Modalità quiz:

   ```json
   { "id": "quiz-challenge", "name": "…", "mode": "quiz", "ghost_challenge": { "questions": 12 } }
   ```

   Il resto lo costruisce il gioco: un giocatore, un tabellone lungo quanto le domande con
   una casella domanda per ciascuna, le categorie a rotazione nell'ordine del pack, un passo
   a domanda **senza dado**, niente pozzi né imprevisti, la fine all'ultima domanda. Se una
   categoria non ha abbastanza domande è un errore del validatore: una sfida non ne ripete.
   **La partita gioca una lista di domande, non un seed**: chi lancia le estrae una volta, con
   l'ordine delle risposte, e la lista entra in `MatchConfig.questions`. Ripescarle dal seed
   non regge: con una sola domanda aggiunta al pack, 0 sfide su 200 davano ancora le stesse.
   Le altre chiavi di regole sono un errore, tranne `answer_think_seconds`.
   Un regolamento che non è un quiz scrive `"ghost_challenge": true` e tiene il suo tabellone. Per
   ora il gioco ne calcola l'idoneità e basta: la classifica conta risposte giuste, e per un
   regolamento come `den` va ancora decisa. Se è idoneo l'avviso è `ghost_challenge_questions_only`.
5. **Punteggio: risposte giuste; a pari merito, meno tempo totale per rispondere.** Le
   giuste si contano dal log. Il tempo di ogni risposta lo misura la pagina, dalla comparsa
   della domanda alla scelta, con l'ora vera: la pausa e una scheda nascosta **non lo fermano**
   (oggi in locale sì, e basterebbe mettere in pausa per cercare la risposta).
5b. **I fantasmi corrono con te.** Sul tabellone ci sono chi ha lanciato la sfida e i migliori
   della classifica, al massimo 5 (in `data/config.json`): con te fanno 6 pedine, quante ne
   stanno su una casella senza coprirsi (GDD 17). La loro figura, semitrasparente e senza
   colore, bianco pallido e non grigio (riservato al regista, art bible), con nome e
   risposte giuste fino a lì: chi è davanti è il più veloce, non per forza chi vince. Un
   fantasma passa alla casella dopo quando il **tuo** tempo di risposta supera il suo; tra una domanda e l'altra tutto è fermo.
   Sono presentazione: non entrano nel regista.
5c. **Il tema è quello di chi lancia la sfida**, già nel codice setup; chi accetta non lo cambia.
5d. **Etichetta "PvP asincrono"** in lobby, accanto a PvP e Coop: la mette il gioco da
   `ghost_challenge`, senza un secondo campo che possa contraddirlo.

**La sfida sul server**

6. **A fine partita il gioco pubblica la sfida** e riceve un codice corto, come quello delle
   stanze. Il link è `<pagina>?pack=<id o https://…>#ghost=<codice>`; `pack` si può
   ripetere, dal pack di base in su (posto per derivati e subpack; oggi vale solo l'id di
   un pack incluso).
7. **Il server tiene, per sfida**: versione del gioco `major.minor`, codice setup (id e
   versione del pack, modalità, regolamento, tema), domande estratte con la loro impronta,
   scadenza, chi l'ha lanciata e una riga per giocatore: GUID, nome, figura, scelte, giusta o sbagliata e tempo
   di ogni domanda. Non legge le regole. A chi inizia manda tempi e giuste/sbagliate, che
   servono ai fantasmi; **le scelte solo a chi ha finito**, perché contengono le risposte.
8. **Un tentativo per GUID.** È un UUID casuale creato dal gioco e tenuto nel browser, mai
   un'impronta calcolata dal dispositivo. Il tentativo si prenota sul server premendo
   "Gioca"; se la pagina si chiude **è perso**: niente ripresa, e in classifica resta "Non
   finita" (utente, 2026-12-26). Chi ha creato la sfida l'ha già giocata.
9. **Vive 21 giorni dalla creazione**, poi il server cancella tutto e il link dice "sfida
   scaduta". Chi ha già premuto "Gioca" alla scadenza finisce la partita, senza classifica.
10. **Quando si può giocare**: il pack ha tutte le domande della sfida, con lo stesso testo e
    le stesse risposte nella lingua base (l'impronta copre solo quelle). Altrimenti la classifica si legge
    ancora, ma non si gioca. Le versioni di gioco e pack servono a spiegarlo.
11. **Una patch corregge solo bug**; funzioni nuove e cambi di regole alzano il `minor`
    (utente, 2026-12-26). Anche la correzione di un bug alza il `minor` se, a parità di
    pack, seed e azioni, cambia il log di una partita.
12. **Il risultato non si perde.** I risultati di una sfida non si chiudono con Invio (oggi
    Invio torna alla lobby); classifica e "Condividi" stanno a destra, o sotto su un telefono
    in verticale: nome, risposte giuste, tempo, e toccando una riga le risposte date
    domanda per domanda. "Le tue sfide" nel menu principale le riapre fino alla scadenza. Se il
    server non risponde, il risultato resta nel browser e si rimanda.
13. **Una partita con `?seed=`** non diventa una sfida: chi la lancia potrebbe averla già giocata.
14. **Solo in locale e da soli**: niente posti IA, stanze online né playlist.

**Sicurezza e monitor** (utente, 2026-12-26)

15. **Il server non si fida di niente di ciò che riceve.** Vale per tutte le rotte `/ghosts`:

    | Attacco | Difesa |
    |---|---|
    | dati storti o enormi | dimensione letta prima del JSON; ogni campo con forma, lunghezza e valori ammessi; un campo sconosciuto è rifiutato |
    | iniezione SQL | solo parametri, mai testo dentro una query |
    | codice in un nome (XSS) | alla scrittura via caratteri di controllo e invisibili e massimo 20 caratteri; alla lettura il tag `html`, nel gioco **e nella pagina del monitor** |
    | finire al posto di un altro, o due volte | `finish` solo per un GUID che ha fatto `start`, una volta; il GUID vale come una password: sul server c'è solo il suo hash con il codice della sfida, quindi un database copiato non permette di impersonare nessuno |
    | due `start` insieme | prenotazione in una sola scrittura con chiave unica (sfida, giocatore) |
    | vedere le risposte prima di giocare | le scelte altrui solo a un GUID che ha finito; `GET` non le contiene mai |
    | punteggio inventato | nessuno manda un punteggio: il server conta le giuste dalle scelte (l'ordine delle risposte dice qual è la prima del pack, quella giusta) e rifiuta un tempo più lungo di quello passato da `start` a `finish` |
    | indovinare i codici | codice casuale crittografico; tetto di chiamate per rete al minuto; stessa risposta per "mai esistita" e "cancellata" |
    | riempire il disco o la quota | tetti per rete al giorno (sfide create e tentativi iniziati), per sfida e in tutto; oltre la soglia giornaliera di ADR-0013 niente sfide nuove |
    | aggirare i tetti cambiando indirizzo | una rete IPv6 conta per i primi 64 bit, qui e per le stanze; il conto del giorno resta nel database, perché su Cloudflare la memoria si svuota quando l'hub dorme |
    | codice nella pagina del monitor | lo script è un file a parte e la pagina ammette solo quello (`Content-Security-Policy`); niente altri server, niente riquadri in altre pagine |
    | link malevolo | `#ghost=` e `?pack=` controllati prima dell'uso; oggi `pack` vale solo un id incluso, mai un indirizzo |

    Resta fuori, accettato: chi gioca può leggere le risposte giuste nel pack, dichiarare un
    tempo più corto o usare una finestra anonima (Risks).
16. **Il monitor mostra tutto ciò che il server tiene**, con lo stesso token di ADR-0013:
    - **Sfide**: codice, chi l'ha lanciata, versione del gioco, pack, regolamento e tema,
      domande, quando è nata, quando scade, quanti hanno iniziato e finito;
    - **dentro una sfida**, i ghost: nome, figura, finita o non finita e quando è iniziata,
      giuste, tempo, risposta e tempo di ogni domanda, tempo dichiarato accanto a quello reale;
    - **Stanze**: quelle aperte, una per riga, e quelle nella lobby pubblica (oggi solo i conteggi);
    - **conteggi** delle sfide (create, iniziate, finite, scadute, rifiutate e perché) nelle
      schede che ci sono già, e lo spazio occupato dal database.

    Non mostra GUID e IP: il primo è la password di un giocatore, il secondo non si conserva.
    Del secondo resta solo, per il conto del giorno, un'impronta che cambia ogni giorno, fatta
    con una chiave che non è nel database, e cancellata il giorno dopo.
17. **Il monitor cancella** (utente, 2026-12-26), una cosa per volta e con una seconda
    pressione di conferma. Serve soprattutto per i nomi offensivi:
    - **una sfida**, con tutti i suoi ghost: da lì in poi il link dice "sfida scaduta";
    - **un ghost**: spariscono nome, risposte e tempi. Il suo tentativo **resta usato**: il
      server tiene, fino alla scadenza della sfida, solo l'impronta del GUID, altrimenti chi è
      stato cancellato rigiocherebbe conoscendo le domande. Il ghost di chi ha lanciato
      va via solo con la sfida, che porta il suo nome;
    - **una stanza aperta**: si chiude per tutti, che leggono "Chi gestisce il server ha
      chiuso questa stanza" (chiusura `removed`; un gioco più vecchio dice che il collegamento
      si è interrotto). Una stanza che non risponde più viene tolta dagli elenchi.

    Le rotte sono `DELETE /monitor/api/ghosts/<codice>`, `…/ghosts/<codice>/runs/<id>` e
    `…/rooms/<codice>`, con lo stesso token. Gli elenchi interi non si cancellano. Un altro
    sito non può chiamarle: il token viaggia in un'intestazione e il CORS non ammette `DELETE`.
    Negli ultimi eventi resta che cosa è stato cancellato e quando, senza nomi. Contatori ed
    eventi non si cancellano: non contengono nomi.

### Architecture Diagram
```
regolamento (ghost_challenge) ─► suitability() ─► idoneo ─► partita ─► POST /ghosts ─► codice
                                 regista + IA                                            │
                                                                        ?pack=…#ghost=K7Q2MF
                                                                                         │
classifica ◄─ finish ◄─ partita con le stesse domande ◄─ start (GUID) ◄─ GET /ghosts/:code ◄─┘
                                                      server: 21 giorni, poi cancella tutto
```

### Key Interfaces
```ts
// src/game/ghost — puro, senza DOM (ADR-0003)
type Unsuitable = 'needs_other_players' | 'no_round_limit' | 'uses_time_of_day' | 'luck_differs' | 'luck_decides';
interface Suitability { ok: boolean; reason?: Unsuitable; sameLuck: number; skill: number }
function suitability(pack: Pack, ruleset: string, tuning: AiTuning, limits: GhostLimits): Suitability;
function ghostAt(run: { ok: string; ms: number[] }, ms: number): { tile: number; answered: number; right: number; last: boolean | null };

// server/src/core/ghost-protocol.ts, ghosts.ts, ghost-http.ts — puri, con i due adattatori di ADR-0013
type Question = { id: string; order: number[] };
// figure: l'id della figura del pack, o "arch-<n>" per una pedina del gioco
type Run = { name: string; figure: string; ok: string /* "1101…" */; ms: number[]; at: number; by?: true };
type Row = { name; figure; done: boolean; score; ms; at; by?: true; you?: true; answers?: { ok; moves; ms } };
type View = { code; game; setup; questions; check; created; expires; board: Row[] };
// POST /ghosts               { guid, name, figure, game, setup, questions, check, moves, ms } → { code, expires }
// GET  /ghosts/:code         → View, senza `answers`
// POST /ghosts/:code/start   { guid, name, figure } → { runs: Run[] } | already_played | full | not_found
// POST /ghosts/:code/finish  { guid, moves, ms } → View con `answers`; la stessa richiesta due volte dà la stessa risposta
// POST /ghosts/:code/board   { guid } → View, con `answers` solo se quel GUID ha finito
```

### Implementation Guidelines
- La simulazione must usare il regista e l'IA veri, mai una copia delle regole.
- La simulazione must never bloccare la pagina: a fette tra un frame e l'altro, solo per i
  regolamenti con `ghost_challenge: true`, con l'esito in memoria per hash del pack e
  versione del gioco.
- Il server must controllare forma e lunghezza di ogni campo e must limitare sfide per IP,
  giocatori per sfida e dimensione, in `server/config.json`; un nome must passare dal tag `html`.
- Il GUID e l'IP must never comparire in una risposta, nel monitor o nei log; il GUID must never
  essere salvato in chiaro.
- Ogni riga della tabella della decisione 15 must avere un test che prova l'attacco, sui due adattatori.
- Il server must contare le giuste dalle scelte e must never accettare un punteggio.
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
- Correggere una domanda nella lingua base chiude le sfide aperte che la usano: restano da
  leggere. Una traduzione corretta o una domanda aggiunta non ne chiude nessuna.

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
| modes-rulesets.md, regola 27 | il codice setup nomina pack, regolamento e tema | nella sfida (7); l'impronta della sfida copre solo le sue domande (10) |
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
Nessun pack cambia: il campo è facoltativo. Si aggiunge un regolamento alla Modalità quiz;
numero di domande e testi li decide il GDD 33. `den` e `den-count` sono già idonei e possono
ricevere `ghost_challenge: true` dopo, con il loro punteggio. ADR-0013 riceve le sue rotte
`/ghosts` e l'eccezione sui nomi.

## Validation Criteria
- Unit: ogni regolamento di openoca dà l'esito della tabella; il quiz della sfida è idoneo.
- Unit: tabellone lungo quanto le domande per ogni numero ammesso; domande insufficienti rifiutate.
- Unit: stesse domande e stesso ordine con qualunque risposta, e dopo aver aggiunto una domanda al pack.
- Unit: una partita di prova su un pack fisso con l'hash scritto nel test (regola 11).
- Server, sui due adattatori: secondo `start` dello stesso GUID rifiutato; scelte altrui solo
  dopo `finish`; dopo 21 giorni non resta niente.
- E2E: gioco, condivido, apro il link in un altro browser, vedo la classifica; riapro e non
  posso rigiocare; chi ricarica a metà risulta "Non finita"; Invio sui risultati non li chiude.
- Server: un test per ogni attacco della decisione 15; ogni riga salvata si ritrova nel monitor,
  e senza token il monitor non dà niente.
- Dispositivo: durata della simulazione sul Nord 2 senza scatti visibili.

## Related
- [ADR-0001](adr-0001-deterministic-director.md): seed, replay, log
- [ADR-0013](adr-0013-relay-server.md): server, adattatori e limiti; questa ADR aggiunge un'eccezione al vincolo sui dati personali
- [ADR-0004](adr-0004-pack-library-modes-rulesets.md), [ADR-0005](adr-0005-pack-loading.md), [ADR-0014](adr-0014-actors.md)
- [systems-index.md](../../design/gdd/systems-index.md), sistema 33
